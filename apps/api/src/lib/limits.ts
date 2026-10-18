import { prisma } from '../db';
import { HttpError } from './http';

export type PlanLimits = { users: number; templates: number };

export async function getLimits(organizationId: string): Promise<PlanLimits> {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { limits: true } });
  const raw = (org.limits ?? {}) as Partial<PlanLimits>;
  return { users: Number(raw.users ?? 0), templates: Number(raw.templates ?? 0) };
}

// Места заняты активными пользователями и ещё не принятыми приглашениями.
export async function usedUserSeats(organizationId: string) {
  const [users, invites] = await Promise.all([
    prisma.user.count({ where: { organizationId, status: 'active' } }),
    prisma.invite.count({ where: { organizationId, kind: 'invite', usedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  return users + invites;
}

export async function assertUserSeatAvailable(organizationId: string) {
  const [limits, used] = await Promise.all([getLimits(organizationId), usedUserSeats(organizationId)]);
  if (used >= limits.users) {
    throw new HttpError(409, 'plan_limit', `Лимит тарифа: не больше ${limits.users} пользователей`, { limit: limits.users });
  }
}

export async function assertTemplateSlotAvailable(organizationId: string) {
  const [limits, used] = await Promise.all([
    getLimits(organizationId),
    prisma.template.count({ where: { organizationId, archived: false } }),
  ]);
  if (used >= limits.templates) {
    throw new HttpError(409, 'plan_limit', `Лимит тарифа: не больше ${limits.templates} шаблонов`, {
      limit: limits.templates,
    });
  }
}
