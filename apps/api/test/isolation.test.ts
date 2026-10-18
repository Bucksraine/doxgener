// Изоляция фирм (раздел 12, критерий приёмки): пользователь фирмы А получает 404 на любую запись фирмы Б.
// Каждый новый эндпоинт с данными фирмы добавляется в CASES.
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createInviteLink } from '../src/modules/auth/invites';
import { freshDb, loginAs, twoFirms } from './helpers/fixtures';

type Ids = { clientB: string; userB: string; inviteB: string };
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
];

describe('изоляция фирм: фирма А → записи фирмы Б = 404', () => {
  let ids: Ids;
  let ownerA: Awaited<ReturnType<typeof loginAs>>;

  beforeAll(async () => {
    await freshDb();
    const { b, ownerB } = await twoFirms();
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
    ids = { clientB: client.id, userB: ownerB.id, inviteB: invite.id };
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
  });

  it('списки фирмы А не содержат записей фирмы Б', async () => {
    expect((await ownerA.get('/api/clients')).body.total).toBe(0);
    const users = (await ownerA.get('/api/org/users')).body;
    expect(users.users.map((u: { email: string }) => u.email)).not.toContain('owner@b.test');
    expect(users.invites).toEqual([]);
  });
});
