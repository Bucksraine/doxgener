import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createInviteLink } from '../src/modules/auth/invites';
import { app, createOrg, createUser, freshDb, loginAs, PASSWORD } from './helpers/fixtures';

describe('вход и выход', () => {
  beforeEach(freshDb);

  it('вход ставит httpOnly-cookie, /api/me отдаёт пользователя и организацию', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');

    const res = await request(app).post('/api/auth/login').send({ email: 'Owner@A.test', password: PASSWORD });
    expect(res.status).toBe(200);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/dx_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);

    const agent = await loginAs('owner@a.test');
    const me = await agent.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email: 'owner@a.test', role: 'owner' });
    expect(me.body.user.passwordHash).toBeUndefined();
    expect(me.body.organization).toMatchObject({ id: org.id, name: 'Фирма А' });

    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'owner@a.test' } });
    expect(user.lastLoginAt).not.toBeNull();
  });

  it('в базе хранится хэш токена, а не сам токен', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    const res = await request(app).post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD });
    const token = /dx_session=([^;]+)/.exec(String(res.headers['set-cookie']))![1]!;
    expect(await prisma.session.findUnique({ where: { id: token } })).toBeNull();
    expect(await prisma.session.count()).toBe(1);
  });

  it('неверный пароль и неизвестный email — одинаковый 401', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    const wrong = await request(app).post('/api/auth/login').send({ email: 'owner@a.test', password: 'nope-nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ghost@a.test', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('пустые поля — 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: '' });
    expect(res.status).toBe(400);
  });

  it('5 неудачных попыток за 15 минут — пауза, даже с верным паролем', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    for (let i = 0; i < 5; i++) {
      const r = await request(app).post('/api/auth/login').send({ email: 'owner@a.test', password: 'wrong-pass' });
      expect(r.status).toBe(401);
    }
    const blocked = await request(app).post('/api/auth/login').send({ email: 'owner@a.test', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('отключённый пользователь не входит, его сессии не работают', async () => {
    const org = await createOrg('Фирма А');
    const u = await createUser(org.id, 'staff', 'staff@a.test');
    const agent = await loginAs('staff@a.test');
    await prisma.user.update({ where: { id: u.id }, data: { status: 'disabled' } });

    expect((await agent.get('/api/me')).status).toBe(401);
    const res = await request(app).post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('выход закрывает сессию', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    const agent = await loginAs('owner@a.test');
    expect((await agent.post('/api/auth/logout')).status).toBe(200);
    expect((await agent.get('/api/me')).status).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it('истёкшая сессия — 401', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    const agent = await loginAs('owner@a.test');
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('без сессии /api/me — 401', async () => {
    expect((await request(app).get('/api/me')).status).toBe(401);
  });

  it('суперадмин входит, организации у него нет', async () => {
    await createUser(null, 'superadmin', 'root@doxgener.test');
    const agent = await loginAs('root@doxgener.test');
    const me = await agent.get('/api/me');
    expect(me.body.user.role).toBe('superadmin');
    expect(me.body.organization).toBeNull();
  });

  it('мутирующий запрос с чужого Origin — 403', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@a.test', password: 'x' });
    expect(res.status).toBe(403);
  });

  it('вход и неудачный вход пишутся в журнал', async () => {
    const org = await createOrg('Фирма А');
    await createUser(org.id, 'owner', 'owner@a.test');
    await request(app).post('/api/auth/login').send({ email: 'owner@a.test', password: 'wrong-pass' });
    await loginAs('owner@a.test');
    const actions = (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map((r) => r.action);
    expect(actions).toEqual(['login_failed', 'login']);
  });
});

describe('приглашения', () => {
  beforeEach(freshDb);

  async function invite(kind: 'invite' | 'password_reset' = 'invite', email = 'new@a.test') {
    const org = await createOrg('Фирма А');
    const owner = await createUser(org.id, 'owner', 'owner@a.test');
    const link = await createInviteLink({ organizationId: org.id, email, role: 'staff', kind, createdById: owner.id });
    return { org, owner, ...link };
  }

  it('по ссылке видно email и фирму', async () => {
    const { token } = await invite();
    const res = await request(app).get(`/api/auth/invite/${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: 'new@a.test', organization: 'Фирма А', kind: 'invite' });
  });

  it('принятие создаёт сотрудника в фирме приглашения и сразу логинит', async () => {
    const { token, org } = await invite();
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/invite/accept').send({ token, name: 'Новенький', password: 'new-pass-123' });
    expect(res.status).toBe(201);
    const me = await agent.get('/api/me');
    expect(me.body.user).toMatchObject({ email: 'new@a.test', role: 'staff', organizationId: org.id });
  });

  it('ссылка одноразовая', async () => {
    const { token } = await invite();
    await request(app).post('/api/auth/invite/accept').send({ token, name: 'Н', password: 'new-pass-123' });
    const again = await request(app).post('/api/auth/invite/accept').send({ token, name: 'Н', password: 'new-pass-123' });
    expect(again.status).toBe(410);
  });

  it('просроченная ссылка — 410', async () => {
    const { token, invite: inv } = await invite();
    await prisma.invite.update({ where: { id: inv.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app).post('/api/auth/invite/accept').send({ token, name: 'Н', password: 'new-pass-123' });
    expect(res.status).toBe(410);
  });

  it('несуществующий токен — 410', async () => {
    const res = await request(app).post('/api/auth/invite/accept').send({ token: 'nope', name: 'Н', password: 'new-pass-123' });
    expect(res.status).toBe(410);
  });

  it('короткий пароль — 400', async () => {
    const { token } = await invite();
    const res = await request(app).post('/api/auth/invite/accept').send({ token, name: 'Н', password: '123' });
    expect(res.status).toBe(400);
  });

  it('ссылку сброса пароля нельзя использовать как приглашение', async () => {
    const { token } = await invite('password_reset', 'owner@a.test');
    const res = await request(app).post('/api/auth/invite/accept').send({ token, name: 'Н', password: 'new-pass-123' });
    expect(res.status).toBe(410);
  });
});

describe('сброс пароля', () => {
  beforeEach(freshDb);

  it('новый пароль работает, старый — нет, старые сессии закрыты', async () => {
    const org = await createOrg('Фирма А');
    const owner = await createUser(org.id, 'owner', 'owner@a.test');
    await createUser(org.id, 'staff', 'staff@a.test');
    const oldAgent = await loginAs('staff@a.test');
    const { token } = await createInviteLink({
      organizationId: org.id,
      email: 'staff@a.test',
      role: 'staff',
      kind: 'password_reset',
      createdById: owner.id,
    });

    const res = await request(app).post('/api/auth/password-reset/accept').send({ token, password: 'brand-new-pass' });
    expect(res.status).toBe(200);
    expect((await oldAgent.get('/api/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'staff@a.test', password: PASSWORD })).status).toBe(401);
    await expect(loginAs('staff@a.test', 'brand-new-pass')).resolves.toBeTruthy();
  });
});
