import type { Role } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, HttpError, notFound, requireString, uuidParam } from '../../lib/http';
import { assertUserSeatAvailable, getLimits, usedUserSeats } from '../../lib/limits';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';
import { createInviteLink } from '../auth/invites';

// F-3: сотрудники своей фирмы. Управляет владелец (и суперадмин во «входе от имени»).
export const usersRouter = Router();
usersRouter.use('/org/users', requireRole('owner', 'superadmin'), orgScope);
usersRouter.use('/org/invites', requireRole('owner', 'superadmin'), orgScope);

const ORG_ROLES: Role[] = ['owner', 'staff'];

function parseRole(value: unknown): Role {
  if (typeof value !== 'string' || !ORG_ROLES.includes(value as Role)) {
    throw badRequest('Роль: owner или staff', { field: 'role' });
  }
  return value as Role;
}

const userSelect = { id: true, email: true, name: true, role: true, status: true, lastLoginAt: true, createdAt: true };

usersRouter.get('/org/users', async (req, res) => {
  const organizationId = orgIdOf(req);
  const [users, invites, limits, used] = await Promise.all([
    prisma.user.findMany({ where: { organizationId }, select: userSelect, orderBy: { createdAt: 'asc' } }),
    prisma.invite.findMany({
      where: { organizationId, kind: 'invite', usedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    getLimits(organizationId),
    usedUserSeats(organizationId),
  ]);
  res.json({ users, invites, limit: limits.users, used });
});

usersRouter.post('/org/users', async (req, res) => {
  const organizationId = orgIdOf(req);
  const email = requireString(req.body, 'email', 'email').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Неверный формат email', { field: 'email' });
  const role = parseRole(req.body?.role ?? 'staff');

  if (await prisma.user.findUnique({ where: { email } })) {
    throw new HttpError(409, 'email_taken', 'Пользователь с таким email уже есть');
  }
  await assertUserSeatAvailable(organizationId);

  const { invite, url } = await createInviteLink({
    organizationId,
    email,
    role,
    kind: 'invite',
    createdById: req.auth!.user.id,
  });
  await audit({
    organizationId,
    userId: req.auth!.user.id,
    action: 'invite_created',
    entity: 'invite',
    entityId: invite.id,
    meta: { email, role },
  });
  res.status(201).json({ invite: { id: invite.id, email, role, expiresAt: invite.expiresAt }, url });
});

usersRouter.delete('/org/invites/:id', async (req, res) => {
  const organizationId = orgIdOf(req);
  const { count } = await prisma.invite.deleteMany({
    where: { id: uuidParam(req.params.id), organizationId, usedAt: null },
  });
  if (!count) throw notFound();
  await audit({ organizationId, userId: req.auth!.user.id, action: 'invite_revoked', entity: 'invite', entityId: req.params.id });
  res.json({ ok: true });
});

async function findOrgUser(organizationId: string, id: string) {
  const user = await prisma.user.findFirst({ where: { id: uuidParam(id), organizationId } });
  if (!user) throw notFound();
  return user;
}

usersRouter.patch('/org/users/:id', async (req, res) => {
  const organizationId = orgIdOf(req);
  const user = await findOrgUser(organizationId, req.params.id);
  const data: { role?: Role; status?: 'active' | 'disabled'; name?: string } = {};

  if (req.body?.role !== undefined) data.role = parseRole(req.body.role);
  if (req.body?.status !== undefined) {
    if (!['active', 'disabled'].includes(req.body.status)) throw badRequest('Статус: active или disabled', { field: 'status' });
    data.status = req.body.status;
  }
  if (req.body?.name !== undefined) data.name = requireString(req.body, 'name', 'имя');

  // Себя отключить или понизить нельзя — иначе фирма может остаться без владельца.
  if (user.id === req.auth!.user.id && (data.status === 'disabled' || data.role === 'staff')) {
    throw badRequest('Нельзя отключить себя или снять с себя роль владельца');
  }
  if (data.status === 'active' && user.status === 'disabled') await assertUserSeatAvailable(organizationId);

  const updated = await prisma.user.update({ where: { id: user.id }, data, select: userSelect });
  if (data.status === 'disabled') await prisma.session.deleteMany({ where: { userId: user.id } });

  await audit({
    organizationId,
    userId: req.auth!.user.id,
    action: 'user_updated',
    entity: 'user',
    entityId: user.id,
    meta: data,
  });
  res.json({ user: updated });
});

// Ссылка сброса пароля: владелец пересылает её сотруднику сам.
usersRouter.post('/org/users/:id/password-reset', async (req, res) => {
  const organizationId = orgIdOf(req);
  const user = await findOrgUser(organizationId, req.params.id);
  const { invite, url } = await createInviteLink({
    organizationId,
    email: user.email,
    role: user.role,
    kind: 'password_reset',
    createdById: req.auth!.user.id,
  });
  await audit({
    organizationId,
    userId: req.auth!.user.id,
    action: 'password_reset_link_created',
    entity: 'user',
    entityId: user.id,
  });
  res.status(201).json({ url, expiresAt: invite.expiresAt });
});
