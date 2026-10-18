// Изоляция фирм (раздел 12, критерий приёмки): пользователь фирмы А получает 404 на любую запись фирмы Б.
// Каждый новый эндпоинт с данными фирмы добавляется в CASES.
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createInviteLink } from '../src/modules/auth/invites';
import { makeDocx } from './helpers/docx';
import { demoTemplateFor, OOO_VALUES } from './helpers/documents';
import { freshDb, loginAs, twoFirms } from './helpers/fixtures';

type Ids = {
  clientB: string;
  userB: string;
  inviteB: string;
  templateB: string;
  versionB: string;
  templateA: string;
  documentB: string;
};
type Case = { name: string; method: 'get' | 'patch' | 'delete' | 'post'; path: (ids: Ids) => string; body?: object };

const CASES: Case[] = [
  { name: 'карточка клиента', method: 'get', path: (i) => `/api/clients/${i.clientB}` },
  {
    name: 'правка клиента',
    method: 'patch',
    path: (i) => `/api/clients/${i.clientB}`,
    body: { data: { client_short_name: 'взлом' } },
  },
  { name: 'удаление клиента', method: 'delete', path: (i) => `/api/clients/${i.clientB}` },
  { name: 'правка сотрудника', method: 'patch', path: (i) => `/api/org/users/${i.userB}`, body: { status: 'disabled' } },
  { name: 'сброс пароля сотрудника', method: 'post', path: (i) => `/api/org/users/${i.userB}/password-reset` },
  { name: 'отзыв приглашения', method: 'delete', path: (i) => `/api/org/invites/${i.inviteB}` },
  { name: 'карточка шаблона', method: 'get', path: (i) => `/api/templates/${i.templateB}` },
  { name: 'правка шаблона', method: 'patch', path: (i) => `/api/templates/${i.templateB}`, body: { name: 'взлом' } },
  {
    name: 'файл версии шаблона',
    method: 'get',
    path: (i) => `/api/templates/${i.templateB}/versions/${i.versionB}/file`,
  },
  {
    name: 'чужая версия через свой шаблон',
    method: 'get',
    path: (i) => `/api/templates/${i.templateA}/versions/${i.versionB}/file`,
  },
  { name: 'карточка документа', method: 'get', path: (i) => `/api/documents/${i.documentB}` },
  { name: 'файл документа', method: 'get', path: (i) => `/api/documents/${i.documentB}/file` },
  { name: 'перевыпуск документа', method: 'get', path: (i) => `/api/documents/${i.documentB}/reissue` },
  { name: 'удаление документа', method: 'delete', path: (i) => `/api/documents/${i.documentB}` },
  {
    name: 'генерация по чужому шаблону',
    method: 'post',
    path: () => '/api/documents',
    body: { clientType: 'ooo', values: {} },
  },
  {
    name: 'предпросмотр по чужому шаблону',
    method: 'post',
    path: () => '/api/documents/preview',
    body: { clientType: 'ooo', values: {} },
  },
];

// templateId подставляется в тело для кейсов генерации.
const withTemplate = (c: Case, ids: Ids) => (c.body && c.path(ids).startsWith('/api/documents') ? { ...c.body, templateId: ids.templateB } : c.body);

describe('изоляция фирм: фирма А → записи фирмы Б = 404', () => {
  let ids: Ids;
  let ownerA: Awaited<ReturnType<typeof loginAs>>;

  beforeAll(async () => {
    await freshDb();
    const { a, b, ownerB } = await twoFirms();
    const templateFor = async (organizationId: string, name: string) => {
      const t = await prisma.template.create({ data: { organizationId, name, docKind: 'Договор' } });
      const v = await prisma.templateVersion.create({ data: { templateId: t.id, organizationId, filePath: 'x.docx' } });
      await prisma.template.update({ where: { id: t.id }, data: { currentVersionId: v.id } });
      return { t, v };
    };
    const tb = await templateFor(b.id, 'Шаблон Б');
    const ta = await templateFor(a.id, 'Шаблон А');
    const client = await prisma.client.create({
      data: { organizationId: b.id, type: 'ooo', inn: '7701234560', name: 'Клиент Б', data: { client_short_name: 'Клиент Б' } },
    });
    const { invite } = await createInviteLink({
      organizationId: b.id,
      email: 'invited@b.test',
      role: 'staff',
      kind: 'invite',
      createdById: ownerB.id,
    });
    const document = await prisma.document.create({
      data: {
        organizationId: b.id,
        templateVersionId: tb.v.id,
        clientId: client.id,
        number: 'Б-1',
        docDate: new Date('2026-10-18'),
        data: { values: {} },
        filePath: 'x.docx',
      },
    });
    ids = {
      clientB: client.id,
      userB: ownerB.id,
      inviteB: invite.id,
      templateB: tb.t.id,
      versionB: tb.v.id,
      templateA: ta.t.id,
      documentB: document.id,
    };
    ownerA = await loginAs('owner@a.test');
  });

  it.each(CASES)('$name', async (c) => {
    const res = await ownerA[c.method](c.path(ids)).send(withTemplate(c, ids));
    expect(res.status).toBe(404);
  });

  it('генерация по своему шаблону с клиентом фирмы Б — 404', async () => {
    const a = await prisma.organization.findFirstOrThrow({ where: { name: 'Фирма А' } });
    const own = await demoTemplateFor(a.id, 'dogovor-ooo.docx');
    const res = await ownerA
      .post('/api/documents')
      .send({ templateId: own.id, clientId: ids.clientB, clientType: 'ooo', values: OOO_VALUES, saveToClient: true });
    expect(res.status).toBe(404);
    expect(await prisma.document.count({ where: { organizationId: a.id } })).toBe(0);
    expect(await prisma.client.findUnique({ where: { id: ids.clientB } })).toMatchObject({ name: 'Клиент Б' });
  });

  it('данные фирмы Б не изменились', async () => {
    expect(await prisma.client.findUnique({ where: { id: ids.clientB } })).toMatchObject({ name: 'Клиент Б' });
    expect(await prisma.user.findUnique({ where: { id: ids.userB } })).toMatchObject({ status: 'active' });
    expect(await prisma.invite.findUnique({ where: { id: ids.inviteB } })).not.toBeNull();
    expect(await prisma.template.findUnique({ where: { id: ids.templateB } })).toMatchObject({ name: 'Шаблон Б' });
    expect(await prisma.document.findUnique({ where: { id: ids.documentB } })).not.toBeNull();
  });

  it('загрузка версии в чужой шаблон — 404', async () => {
    const res = await ownerA
      .post(`/api/templates/${ids.templateB}/versions`)
      .attach('file', makeDocx(['{doc_number}']), 'x.docx');
    expect(res.status).toBe(404);
    expect(await prisma.templateVersion.count({ where: { templateId: ids.templateB } })).toBe(1);
  });

  it('списки фирмы А не содержат записей фирмы Б', async () => {
    expect((await ownerA.get('/api/clients')).body.total).toBe(0);
    const users = (await ownerA.get('/api/org/users')).body;
    expect(users.users.map((u: { email: string }) => u.email)).not.toContain('owner@b.test');
    expect(users.invites).toEqual([]);
    await prisma.customField.create({
      data: { organizationId: (await prisma.organization.findFirstOrThrow({ where: { name: 'Фирма Б' } })).id, key: 'custom_b', label: 'Б' },
    });
    const fields = (await ownerA.get('/api/custom-fields')).body.fields.map((f: { key: string }) => f.key);
    expect(fields).not.toContain('custom_b');
    const templates = (await ownerA.get('/api/templates')).body.templates;
    expect(templates.map((t: { name: string }) => t.name)).not.toContain('Шаблон Б');
    expect((await ownerA.get('/api/documents')).body.documents.map((d: { number: string }) => d.number)).not.toContain('Б-1');
  });
});
