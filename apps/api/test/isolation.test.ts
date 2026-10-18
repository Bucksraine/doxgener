// Изоляция фирм (раздел 12, критерий приёмки): пользователь фирмы А получает 404 на любую запись фирмы Б.
// Каждый новый эндпоинт с данными фирмы добавляется в CASES.
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createInviteLink } from '../src/modules/auth/invites';
import { makeDocx } from './helpers/docx';
import { freshDb, loginAs, twoFirms } from './helpers/fixtures';

type Ids = {
  clientB: string;
  userB: string;
  inviteB: string;
  templateB: string;
  versionB: string;
  templateA: string;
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
];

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
    ids = {
      clientB: client.id,
      userB: ownerB.id,
      inviteB: invite.id,
      templateB: tb.t.id,
      versionB: tb.v.id,
      templateA: ta.t.id,
    };
    ownerA = await loginAs('owner@a.test');
  });

  it.each(CASES)('$name', async ({ method, path, body }) => {
    const res = await ownerA[method](path(ids)).send(body);
    expect(res.status).toBe(404);
  });

  it('данные фирмы Б не изменились', async () => {
    expect(await prisma.client.findUnique({ where: { id: ids.clientB } })).toMatchObject({ name: 'Клиент Б' });
    expect(await prisma.user.findUnique({ where: { id: ids.userB } })).toMatchObject({ status: 'active' });
    expect(await prisma.invite.findUnique({ where: { id: ids.inviteB } })).not.toBeNull();
    expect(await prisma.template.findUnique({ where: { id: ids.templateB } })).toMatchObject({ name: 'Шаблон Б' });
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
    expect((await ownerA.get('/api/custom-fields')).body.fields).toEqual([]);
    const templates = (await ownerA.get('/api/templates')).body.templates;
    expect(templates.map((t: { name: string }) => t.name)).toEqual(['Шаблон А']);
  });
});
