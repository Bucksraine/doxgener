import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { CONTRACT, makeDocx } from './helpers/docx';
import { app, freshDb, loginAs, twoFirms } from './helpers/fixtures';

type Agent = Awaited<ReturnType<typeof loginAs>>;

const meta = (extra: object = {}) =>
  JSON.stringify({
    name: 'Договор ООО',
    docKind: 'Договор',
    clientType: 'ooo',
    newFields: { custom_tariff: { label: 'Тариф', type: 'text' } },
    ...extra,
  });

const upload = (agent: Agent, url: string, file: Buffer, metaJson?: string, filename = 'contract.docx') => {
  const req = agent.post(url).attach('file', file, filename);
  return metaJson ? req.field('meta', metaJson) : req;
};

describe('разбор шаблона F-8', () => {
  beforeEach(freshDb);

  it('знакомые, новые и вычисляемые переменные; блоки is_ip разрешены', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates/inspect', makeDocx(CONTRACT));
    expect(res.status).toBe(200);
    const known = res.body.known.map((t: { key: string }) => t.key);
    expect(known).toEqual(
      expect.arrayContaining(['doc_number', 'client_inn', 'client_kpp', 'is_ip', 'client_signer_name_gen', 'exec_short_name']),
    );
    expect(res.body.known.find((t: { key: string }) => t.key === 'client_inn')).toMatchObject({
      label: 'ИНН',
      source: 'system',
    });
    expect(res.body.new).toEqual([{ key: 'custom_tariff' }]);
    expect(res.body.errors).toEqual([]);
  });

  it('тег, разрезанный Word на несколько кусков, разбирается', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates/inspect', makeDocx([['ИНН {client_', 'inn}']]));
    expect(res.body.known.map((t: { key: string }) => t.key)).toEqual(['client_inn']);
  });

  it('переменная фирмы из custom_fields — знакомая', async () => {
    const { a } = await twoFirms();
    await prisma.customField.create({ data: { organizationId: a.id, key: 'custom_tariff', label: 'Тариф' } });
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates/inspect', makeDocx(CONTRACT));
    expect(res.body.new).toEqual([]);
    expect(res.body.known.find((t: { key: string }) => t.key === 'custom_tariff')).toMatchObject({ source: 'custom' });
  });

  it('незакрытый тег — ошибка с фрагментом текста', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates/inspect', makeDocx(['Заказчик {client_full_name, ИНН {client_inn}']));
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect(res.body.errors[0].message).toMatch(/скобк/);
    expect(res.body.errors[0].fragment).toContain('{client_full_name');
  });

  it('блок не для is_ip, raw-тег и кириллица в имени — ошибки', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(
      owner,
      '/api/templates/inspect',
      makeDocx(['{#items}{name}{/items}', '{@raw}', 'Клиент: {Имя клиента}']),
    );
    const codes = res.body.errors.map((e: { code: string }) => e.code).sort();
    expect(codes).toEqual(['invalid_name', 'unsupported_section', 'unsupported_tag']);
    expect(res.body.errors.find((e: { code: string }) => e.code === 'invalid_name').fragment).toContain('{Имя клиента}');
  });

  it('не .docx — 400; повреждённый .docx — ошибка разбора', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    expect((await upload(owner, '/api/templates/inspect', Buffer.from('x'), undefined, 'a.pdf')).status).toBe(400);
    const broken = await upload(owner, '/api/templates/inspect', Buffer.from('not a zip'));
    expect(broken.body.errors[0].code).toBe('not_docx');
    expect((await owner.post('/api/templates/inspect')).status).toBe(400);
  });
});

describe('шаблоны F-9/F-10', () => {
  beforeEach(freshDb);

  it('сохранение: шаблон, версия, поля фирмы, настройки полей по умолчанию', async () => {
    const { a } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    expect(res.status).toBe(201);
    const t = res.body.template;
    expect(t).toMatchObject({ organizationId: a.id, name: 'Договор ООО', docKind: 'Договор', clientType: 'ooo' });
    expect(t.currentVersionId).toBeTruthy();
    // В форме — поля документа и клиента плюс исходные поля вычисляемых; вычисляемые и исполнитель — нет
    expect(Object.keys(t.fieldSettings).sort()).toEqual(
      [
        'client_full_name',
        'client_inn',
        'client_kpp',
        'client_ogrn',
        'client_signer_name',
        'client_signer_position',
        'custom_tariff',
        'doc_amount',
        'doc_city',
        'doc_date',
        'doc_number',
      ].sort(),
    );
    expect(t.fieldSettings.client_signer_name).toMatchObject({ label: 'ФИО подписанта', group: 'Подписант' });
    expect(t.fieldSettings.client_inn).toEqual({ label: 'ИНН', required: true, group: 'Клиент' });
    expect(t.fieldSettings.custom_tariff).toMatchObject({ label: 'Тариф', group: 'Поля фирмы' });
    expect(await prisma.customField.findMany({ where: { organizationId: a.id } })).toMatchObject([
      { key: 'custom_tariff', label: 'Тариф', type: 'text' },
    ]);
    expect(await prisma.auditLog.count({ where: { action: 'template_created' } })).toBe(1);
  });

  it('шаблон с незакрытым тегом не сохраняется — 422 с фрагментом (критерий приёмки)', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates', makeDocx(['Договор № {doc_number', 'ИНН {client_inn}']), meta());
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('template_errors');
    expect(res.body.errors[0].fragment).toContain('{doc_number');
    expect(await prisma.template.count()).toBe(0);
  });

  it('новое поле без подписи — 422 со списком', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta({ newFields: {} }));
    expect(res.status).toBe(422);
    expect(res.body.missing).toEqual(['custom_tariff']);
  });

  it('настройки полей из meta: подпись и обязательность', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await upload(
      owner,
      '/api/templates',
      makeDocx(CONTRACT),
      meta({ fieldSettings: { doc_city: { required: false, label: 'Город подписания' } } }),
    );
    expect(res.body.template.fieldSettings.doc_city).toMatchObject({ required: false, label: 'Город подписания' });
  });

  it('список и карточка шаблона с версиями видны сотруднику', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const created = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    const staff = await loginAs('staff@a.test');
    const list = await staff.get('/api/templates');
    expect(list.body.templates).toHaveLength(1);
    expect(list.body.templates[0]).toMatchObject({
      fieldCount: Object.keys(created.body.template.fieldSettings).length,
      documentCount: 0,
    });
    expect(list.body.templates[0].fieldSettings).toBeUndefined();
    const card = await staff.get(`/api/templates/${created.body.template.id}`);
    expect(card.body.versions).toHaveLength(1);
    expect(card.body.versions[0].uploadedBy.name).toBe('owner');
  });

  it('PATCH: название, настройки полей; поле не из шаблона — 400', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const { body } = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    const id = body.template.id;
    const res = await owner.patch(`/api/templates/${id}`).send({
      name: 'Договор ООО (новый)',
      fieldSettings: { client_kpp: { required: false } },
    });
    expect(res.body.template.name).toBe('Договор ООО (новый)');
    expect(res.body.template.fieldSettings.client_kpp.required).toBe(false);
    expect((await owner.patch(`/api/templates/${id}`).send({ fieldSettings: { hack: {} } })).status).toBe(400);
  });

  it('новая версия: настройки сохраняются, старая версия остаётся, документы привязаны к старой (F-10)', async () => {
    const { a } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const { body } = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    const id = body.template.id;
    const oldVersionId = body.template.currentVersionId;
    await owner.patch(`/api/templates/${id}`).send({ fieldSettings: { client_kpp: { required: false, label: 'КПП заказчика' } } });
    const doc = await prisma.document.create({
      data: {
        organizationId: a.id,
        templateVersionId: oldVersionId,
        number: '2026/1',
        docDate: new Date('2026-10-18'),
        data: {},
        filePath: 'x.docx',
      },
    });

    const v2 = await upload(owner, `/api/templates/${id}/versions`, makeDocx([...CONTRACT, 'Срок: {doc_term}']));
    expect(v2.status).toBe(201);

    const card = await owner.get(`/api/templates/${id}`);
    expect(card.body.versions).toHaveLength(2);
    expect(card.body.template.currentVersionId).toBe(v2.body.version.id);
    expect(card.body.template.fieldSettings.client_kpp).toMatchObject({ required: false, label: 'КПП заказчика' });
    expect(card.body.template.fieldSettings.doc_term).toMatchObject({ required: true, label: 'Срок' });
    expect((await prisma.document.findUniqueOrThrow({ where: { id: doc.id } })).templateVersionId).toBe(oldVersionId);
  });

  it('новая версия с ошибкой разметки — 422, текущая версия не меняется', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const { body } = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    const res = await upload(owner, `/api/templates/${body.template.id}/versions`, makeDocx(['{doc_number']));
    expect(res.status).toBe(422);
    const t = await prisma.template.findUniqueOrThrow({ where: { id: body.template.id } });
    expect(t.currentVersionId).toBe(body.template.currentVersionId);
  });

  it('скачивание файла версии', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const file = makeDocx(CONTRACT);
    const { body } = await upload(owner, '/api/templates', file, meta());
    const res = await owner
      .get(`/api/templates/${body.template.id}/versions/${body.template.currentVersionId}/file`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/wordprocessingml/);
    expect(Buffer.compare(res.body as Buffer, file)).toBe(0);
  });

  it('лимит тарифа: на «Старте» не больше 5 шаблонов; архив освобождает место', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta({ name: `Шаблон ${i}` }));
      expect(r.status).toBe(201);
      ids.push(r.body.template.id);
    }
    const sixth = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta({ name: 'Шестой' }));
    expect(sixth.status).toBe(409);
    expect(sixth.body.error).toBe('plan_limit');

    await owner.patch(`/api/templates/${ids[0]}`).send({ archived: true });
    expect((await upload(owner, '/api/templates', makeDocx(CONTRACT), meta({ name: 'Шестой' }))).status).toBe(201);
    expect((await owner.get('/api/templates?archived=true')).body.templates).toHaveLength(1);
    // Вернуть из архива нельзя — лимит снова занят
    expect((await owner.patch(`/api/templates/${ids[0]}`).send({ archived: false })).status).toBe(409);
  });

  it('сотрудник только пользуется: загрузка, разбор и правка — 403', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const { body } = await upload(owner, '/api/templates', makeDocx(CONTRACT), meta());
    const staff = await loginAs('staff@a.test');
    expect((await upload(staff, '/api/templates', makeDocx(CONTRACT), meta())).status).toBe(403);
    expect((await upload(staff, '/api/templates/inspect', makeDocx(CONTRACT))).status).toBe(403);
    expect((await upload(staff, `/api/templates/${body.template.id}/versions`, makeDocx(CONTRACT))).status).toBe(403);
    expect((await staff.patch(`/api/templates/${body.template.id}`).send({ name: 'x' })).status).toBe(403);
  });

  it('без входа — 401', async () => {
    expect((await request(app).get('/api/templates')).status).toBe(401);
  });
});
