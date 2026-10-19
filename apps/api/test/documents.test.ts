import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { docxText } from '../src/modules/documents/render';
import { OOO_VALUES, demoTemplateFor } from './helpers/documents';
import { freshDb, loginAs, twoFirms } from './helpers/fixtures';

type Agent = Awaited<ReturnType<typeof loginAs>>;
const YEAR = new Date().getFullYear();

const binary = (req: ReturnType<Agent['get']>) =>
  req.buffer(true).parse((r, cb) => {
    const chunks: Buffer[] = [];
    r.on('data', (c: Buffer) => chunks.push(c));
    r.on('end', () => cb(null, Buffer.concat(chunks)));
  });

async function setup() {
  const firms = await twoFirms();
  const template = await demoTemplateFor(firms.a.id, 'dogovor-ooo.docx', firms.ownerA.id);
  const staff = await loginAs('staff@a.test');
  const owner = await loginAs('owner@a.test');
  return { ...firms, template, staff, owner };
}

const body = (templateId: string, extra: object = {}) => ({
  templateId,
  clientId: null,
  clientType: 'ooo',
  values: OOO_VALUES,
  sources: {},
  saveToClient: true,
  ...extra,
});

describe('генерация документов F-11…F-16', () => {
  beforeEach(freshDb);

  it('договор ООО: номер по маске, правильное склонение и сумма прописью (критерии приёмки)', async () => {
    const { template, staff } = await setup();
    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/1`);

    const res = await staff.post('/api/documents').send(body(template.id));
    expect(res.status).toBe(201);
    expect(res.body.document.number).toBe(`${YEAR}/1`);
    expect(res.body.warnings).toEqual([]);

    const file = await binary(staff.get(`/api/documents/${res.body.document.id}/file`));
    expect(file.headers['content-type']).toMatch(/wordprocessingml/);
    const text = docxText(file.body as Buffer);
    expect(text).toContain(`ДОГОВОР № ${YEAR}/1`);
    expect(text).toContain('в лице Генерального директора Иванова Ивана Ивановича, действующего на основании Устава');
    expect(text).toContain('в лице Генерального директора Орловой Елены Николаевны, действующей на основании Устава');
    expect(text).toContain('150 000 (сто пятьдесят тысяч) рублей 50 копеек');
    expect(text).toContain('«18» октября 2026 г.');
    expect(text).not.toMatch(/[{}]/);
    // В скачиваемом файле невидимых меток предпросмотра нет
    expect(text).not.toMatch(/[-]/);

    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/2`);
  });

  it('не заполнены обязательные поля — 422 по полям, номер не расходуется', async () => {
    const { template, staff } = await setup();
    const { client_inn: _, client_signer_name: __, ...partial } = OOO_VALUES;
    const res = await staff.post('/api/documents').send(body(template.id, { values: partial }));
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.fields).sort()).toEqual(['client_inn', 'client_signer_name']);
    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/1`);
    expect(await prisma.document.count()).toBe(0);
  });

  it('неверный реквизит — 422', async () => {
    const { template, staff } = await setup();
    const res = await staff.post('/api/documents').send(body(template.id, { values: { ...OOO_VALUES, client_account: '40702810300000012345' } }));
    expect(res.status).toBe(422);
    expect(res.body.fields.client_account).toMatch(/ключ/);
  });

  it('свой номер: счётчик не трогается; повтор номера — только предупреждение', async () => {
    const { template, staff } = await setup();
    const first = await staff.post('/api/documents').send(body(template.id, { values: { ...OOO_VALUES, doc_number: 'Б-77' } }));
    expect(first.body.document.number).toBe('Б-77');
    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/1`);

    const dup = await staff.post('/api/documents').send(body(template.id, { values: { ...OOO_VALUES, doc_number: 'Б-77' } }));
    expect(dup.status).toBe(201);
    expect(dup.body.warnings).toContain('Номер Б-77 уже есть в реестре');
  });

  it('счётчик сбрасывается в новом году', async () => {
    const { a, template, staff } = await setup();
    await prisma.organization.update({ where: { id: a.id }, data: { nextNumber: 57, numberingYear: YEAR - 1 } });
    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/1`);
    const res = await staff.post('/api/documents').send(body(template.id));
    expect(res.body.document.number).toBe(`${YEAR}/1`);
  });

  it('предпросмотр: файл без записи в реестр, номер не расходуется, пустое видно как [Подпись]', async () => {
    const { template, staff } = await setup();
    const { client_signer_name: _, ...partial } = OOO_VALUES;
    const res = await staff
      .post('/api/documents/preview')
      .send(body(template.id, { values: partial }))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    const text = docxText(res.body as Buffer);
    expect(text).toContain('[ФИО подписанта]');
    // Метки полей для подсветки: ФИО подписанта в родительном падеже относится к полю client_signer_name
    expect(text).toContain('client_signer_name');
    expect(text).toContain('client_inn7701234560');
    expect(JSON.parse(decodeURIComponent(String(res.headers['x-doxgener-errors'])))).toHaveProperty('client_signer_name');
    expect(await prisma.document.count()).toBe(0);
    expect((await staff.get('/api/documents/next-number')).body.number).toBe(`${YEAR}/1`);
  });

  it('проверка без файла: ошибки и предупреждения для формы', async () => {
    const { template, staff } = await setup();
    const res = await staff.post('/api/documents/check').send(body(template.id, { values: { ...OOO_VALUES, client_signer_position: 'Шаман' } }));
    expect(res.body.errors).toEqual({});
    expect(res.body.warnings[0]).toMatch(/Шаман/);
    expect(res.body.number).toBe(`${YEAR}/1`);
  });

  it('новый клиент сохраняется в базу; поля документа в карточку не попадают (F-16)', async () => {
    const { a, template, staff } = await setup();
    const res = await staff.post('/api/documents').send(body(template.id, { sources: { client_kpp: 'dadata' } }));
    const client = await prisma.client.findFirstOrThrow({ where: { organizationId: a.id, inn: '7701234560' } });
    expect(res.body.document.clientId).toBe(client.id);
    const data = client.data as Record<string, string>;
    expect(data.client_signer_name).toBe('Иванов Иван Иванович');
    expect(data.doc_amount).toBeUndefined();
    expect(data.custom_tax_system).toBeUndefined();
    expect((client.sources as Record<string, string>).client_kpp).toBe('dadata');
  });

  it('существующий клиент: ручная правка в форме обновляет карточку', async () => {
    const { a, template, staff } = await setup();
    const c = await prisma.client.create({
      data: { organizationId: a.id, type: 'ooo', inn: '7701234560', name: 'ООО «Ромашка»', data: { client_inn: '7701234560', client_short_name: 'ООО «Ромашка»', client_phone: '+7 000' }, sources: {} },
    });
    await staff.post('/api/documents').send(
      body(template.id, { clientId: c.id, values: { ...OOO_VALUES, client_signer_name: 'Петрова Анна Сергеевна' } }),
    );
    const after = await prisma.client.findUniqueOrThrow({ where: { id: c.id } });
    const data = after.data as Record<string, string>;
    expect(data.client_signer_name).toBe('Петрова Анна Сергеевна');
    expect(data.client_phone).toBe('+7 000');
  });

  it('галочка снята — карточка не меняется, документ привязан к клиенту', async () => {
    const { a, template, staff } = await setup();
    const c = await prisma.client.create({
      data: { organizationId: a.id, type: 'ooo', inn: '7701234560', name: 'ООО «Ромашка»', data: { client_inn: '7701234560', client_short_name: 'ООО «Ромашка»' }, sources: {} },
    });
    const res = await staff.post('/api/documents').send(body(template.id, { clientId: c.id, saveToClient: false }));
    expect(res.body.document.clientId).toBe(c.id);
    const data = (await prisma.client.findUniqueOrThrow({ where: { id: c.id } })).data as Record<string, string>;
    expect(data.client_signer_name).toBeUndefined();
  });

  it('шаблон только для ИП не собирается для ООО', async () => {
    const { a, ownerA, staff } = await setup();
    const ipTemplate = await demoTemplateFor(a.id, 'dogovor-ip.docx', ownerA.id);
    const res = await staff.post('/api/documents').send(body(ipTemplate.id));
    expect(res.status).toBe(400);
  });
});

describe('реестр F-17 и перевыпуск', () => {
  beforeEach(freshDb);

  it('перевыпуск даёт тот же документ после изменения карточки клиента (критерий приёмки)', async () => {
    const { template, staff } = await setup();
    const created = await staff.post('/api/documents').send(body(template.id));
    const id = created.body.document.id;
    const original = docxText((await binary(staff.get(`/api/documents/${id}/file`))).body as Buffer);

    await prisma.client.updateMany({ data: { name: 'ООО «Другое»', data: { client_short_name: 'ООО «Другое»' } } });
    const reissued = docxText((await binary(staff.get(`/api/documents/${id}/reissue`))).body as Buffer);
    expect(reissued).toBe(original);

    const card = await staff.get(`/api/documents/${id}`);
    expect(card.body.document.data.formValues.client_short_name).toBe('ООО «Ромашка»');
  });

  it('список с поиском по номеру и клиенту, фильтр по шаблону', async () => {
    const { template, staff } = await setup();
    await staff.post('/api/documents').send(body(template.id));
    await staff.post('/api/documents').send(body(template.id, { values: { ...OOO_VALUES, doc_number: 'X-1' } }));

    const all = await staff.get('/api/documents');
    expect(all.body.total).toBe(2);
    expect(all.body.documents[0]).toMatchObject({ client: { name: 'ООО «Ромашка»' }, createdBy: { name: 'staff' } });
    expect((await staff.get('/api/documents?q=X-1')).body.total).toBe(1);
    expect((await staff.get('/api/documents?q=ромашка')).body.total).toBe(2);
    expect((await staff.get(`/api/documents?templateId=${template.id}`)).body.total).toBe(2);
  });

  it('удаляет только владелец', async () => {
    const { template, staff, owner } = await setup();
    const { body: created } = await staff.post('/api/documents').send(body(template.id));
    expect((await staff.delete(`/api/documents/${created.document.id}`)).status).toBe(403);
    expect((await owner.delete(`/api/documents/${created.document.id}`)).status).toBe(200);
  });

  it('скачивание и создание пишутся в журнал', async () => {
    const { template, staff } = await setup();
    const { body: created } = await staff.post('/api/documents').send(body(template.id));
    await binary(staff.get(`/api/documents/${created.document.id}/file`));
    const actions = (await prisma.auditLog.findMany()).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['document_created', 'document_downloaded']));
  });
});
