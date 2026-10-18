import { Router } from 'express';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { HttpError, requireString } from '../../lib/http';
import { loginLimiter } from '../../lib/rate-limit';
import { endSession, requireAuth, startSession } from '../../middleware/session';
import { findActiveInvite } from './invites';
import { checkPasswordPolicy, hashPassword, verifyPassword } from './passwords';

export const authRouter = Router();

authRouter.post('/auth/login', async (req, res) => {
  const email = requireString(req.body, 'email', 'email').toLowerCase();
  const password = requireString(req.body, 'password', 'пароль');
  const limitKey = `${email}|${req.ip}`;

  const retryMs = loginLimiter.retryAfterMs(limitKey);
  if (retryMs > 0) {
    res.set('Retry-After', String(Math.ceil(retryMs / 1000)));
    throw new HttpError(429, 'too_many_attempts', 'Слишком много попыток входа. Попробуйте через 15 минут');
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await verifyPassword(user?.passwordHash ?? null, password);
  if (!user || !ok) {
    loginLimiter.fail(limitKey);
    await audit({ organizationId: user?.organizationId, userId: user?.id, action: 'login_failed', meta: { email } });
    throw new HttpError(401, 'invalid_credentials', 'Неверный email или пароль');
  }
  if (user.status !== 'active') throw new HttpError(403, 'user_disabled', 'Пользователь отключён');

  loginLimiter.reset(limitKey);
  await startSession(req, res, user.id);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ organizationId: user.organizationId, userId: user.id, action: 'login' });
  res.json({ ok: true });
});

authRouter.post('/auth/logout', requireAuth, async (req, res) => {
  const { user, orgId } = req.auth!;
  await endSession(req, res);
  await audit({ organizationId: orgId, userId: user.id, action: 'logout' });
  res.json({ ok: true });
});

// Информация для страницы «задать пароль» по ссылке.
authRouter.get('/auth/invite/:token', async (req, res) => {
  const kind = req.query.kind === 'password_reset' ? 'password_reset' : 'invite';
  const invite = await findActiveInvite(req.params.token, kind);
  res.json({ email: invite.email, organization: invite.organization.name, kind: invite.kind });
});

authRouter.post('/auth/invite/accept', async (req, res) => {
  const token = requireString(req.body, 'token');
  const name = requireString(req.body, 'name', 'имя');
  const password = requireString(req.body, 'password', 'пароль');
  checkPasswordPolicy(password);

  const invite = await findActiveInvite(token, 'invite');
  if (await prisma.user.findUnique({ where: { email: invite.email } })) {
    throw new HttpError(409, 'email_taken', 'Пользователь с таким email уже есть');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.$transaction(async (tx) => {
    // Повторное использование одной ссылки двумя запросами отсекает условие usedAt: null.
    const { count } = await tx.invite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) throw new HttpError(410, 'invite_invalid', 'Ссылка недействительна или устарела');
    return tx.user.create({
      data: { organizationId: invite.organizationId, email: invite.email, name, role: invite.role, passwordHash },
    });
  });

  await startSession(req, res, user.id);
  await audit({ organizationId: user.organizationId, userId: user.id, action: 'invite_accepted', entity: 'user', entityId: user.id });
  res.status(201).json({ ok: true });
});

authRouter.post('/auth/password-reset/accept', async (req, res) => {
  const token = requireString(req.body, 'token');
  const password = requireString(req.body, 'password', 'пароль');
  checkPasswordPolicy(password);

  const invite = await findActiveInvite(token, 'password_reset');
  const user = await prisma.user.findUnique({ where: { email: invite.email } });
  if (!user || user.organizationId !== invite.organizationId) {
    throw new HttpError(410, 'invite_invalid', 'Ссылка недействительна или устарела');
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.invite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) throw new HttpError(410, 'invite_invalid', 'Ссылка недействительна или устарела');
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    // Новый пароль — все старые сессии закрываются.
    await tx.session.deleteMany({ where: { userId: user.id } });
  });

  await audit({ organizationId: user.organizationId, userId: user.id, action: 'password_reset', entity: 'user', entityId: user.id });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { user, orgId } = req.auth!;
  const organization = orgId
    ? await prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, name: true, plan: true, limits: true },
      })
    : null;
  res.json({ user, organization });
});
