import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { app, createUser, freshDb, loginAs, twoFirms } from './helpers/fixtures';

const tokenOf = (url: string) => url.split('/').pop()!;

describe('сотрудники F-3', () => {
  beforeEach(freshDb);

  it('владелец видит сотрудников своей фирмы и лимит', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.get('/api/org/users');
    expect(res.status).toBe(200);
    expect(res.body.users.map((u: { email: string }) => u.email).sort()).toEqual(['owner@a.test', 'staff@a.test']);
    expect(res.body).toMatchObject({ limit: 3, used: 2 });
    expect(res.body.users[0].passwordHash).toBeUndefined();
  });

  it('приглашение возвращает ссылку, по ней сотрудник попадает в фирму', async () => {
    const { a } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.post('/api/org/users').send({ email: 'New@A.test', role: 'staff' });
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/\/invite\//);

    const accept = await request(app)
      .post('/api/auth/invite/accept')
      .send({ token: tokenOf(res.body.url), name: 'Новый', password: 'new-pass-123' });
    expect(accept.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'new@a.test' } });
    expect(user.organizationId).toBe(a.id);
    expect(await prisma.auditLog.count({ where: { action: 'invite_created' } })).toBe(1);
  });

  it('organizationId в теле приглашения игнорируется', async () => {
    const { a, b } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    await owner.post('/api/org/users').send({ email: 'x@a.test', organizationId: b.id, organization_id: b.id });
    const invite = await prisma.invite.findFirstOrThrow({ where: { email: 'x@a.test' } });
    expect(invite.organizationId).toBe(a.id);
  });

  it('занятый email — 409', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.post('/api/org/users').send({ email: 'owner@b.test' });
    expect(res.status).toBe(409);
  });

  it('лимит тарифа: на «Старте» не больше 3 пользователей, приглашения тоже занимают место', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    expect((await owner.post('/api/org/users').send({ email: 'third@a.test' })).status).toBe(201);
    const fourth = await owner.post('/api/org/users').send({ email: 'fourth@a.test' });
    expect(fourth.status).toBe(409);
    expect(fourth.body.error).toBe('plan_limit');
  });

  it('отзыв приглашения освобождает место', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const inv = await owner.post('/api/org/users').send({ email: 'third@a.test' });
    expect((await owner.delete(`/api/org/invites/${inv.body.invite.id}`)).status).toBe(200);
    expect((await owner.post('/api/org/users').send({ email: 'other@a.test' })).status).toBe(201);
  });

  it('отключение гасит сессии сотрудника; включение обратно проверяет лимит', async () => {
    const { staffA, a } = await twoFirms();
    const staff = await loginAs('staff@a.test');
    const owner = await loginAs('owner@a.test');

    const off = await owner.patch(`/api/org/users/${staffA.id}`).send({ status: 'disabled' });
    expect(off.status).toBe(200);
    expect((await staff.get('/api/me')).status).toBe(401);

    await createUser(a.id, 'staff', 'filler1@a.test');
    await createUser(a.id, 'staff', 'filler2@a.test');
    const on = await owner.patch(`/api/org/users/${staffA.id}`).send({ status: 'active' });
    expect(on.status).toBe(409);
  });

  it('смена роли', async () => {
    const { staffA } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.patch(`/api/org/users/${staffA.id}`).send({ role: 'owner' });
    expect(res.body.user.role).toBe('owner');
    expect((await owner.patch(`/api/org/users/${staffA.id}`).send({ role: 'superadmin' })).status).toBe(400);
  });

  it('нельзя отключить себя или снять с себя владельца', async () => {
    const { ownerA } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    expect((await owner.patch(`/api/org/users/${ownerA.id}`).send({ status: 'disabled' })).status).toBe(400);
    expect((await owner.patch(`/api/org/users/${ownerA.id}`).send({ role: 'staff' })).status).toBe(400);
  });

  it('ссылка сброса пароля для сотрудника', async () => {
    const { staffA } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.post(`/api/org/users/${staffA.id}/password-reset`);
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/\/reset\//);
    const accept = await request(app)
      .post('/api/auth/password-reset/accept')
      .send({ token: tokenOf(res.body.url), password: 'reset-pass-123' });
    expect(accept.status).toBe(200);
  });

  it('сотрудник не управляет сотрудниками — 403', async () => {
    const { ownerA } = await twoFirms();
    const staff = await loginAs('staff@a.test');
    expect((await staff.get('/api/org/users')).status).toBe(403);
    expect((await staff.post('/api/org/users').send({ email: 'x@a.test' })).status).toBe(403);
    expect((await staff.patch(`/api/org/users/${ownerA.id}`).send({ status: 'disabled' })).status).toBe(403);
  });

  it('без входа — 401', async () => {
    expect((await request(app).get('/api/org/users')).status).toBe(401);
  });
});
