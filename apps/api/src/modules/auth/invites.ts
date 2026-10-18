import type { InviteKind, Role } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../db';
import { HttpError } from '../../lib/http';
import { randomToken, sha256 } from '../../lib/tokens';

// Создаёт приглашение или ссылку сброса пароля. Почты в MVP нет — ссылку пересылают сами.
export async function createInviteLink(params: {
  organizationId: string;
  email: string;
  role: Role;
  kind: InviteKind;
  createdById: string;
}) {
  const token = randomToken();
  const ttl = params.kind === 'invite' ? config.inviteTtlMs : config.passwordResetTtlMs;
  const invite = await prisma.invite.create({
    data: { ...params, email: params.email.toLowerCase(), tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttl) },
  });
  const path = params.kind === 'invite' ? 'invite' : 'reset';
  return { invite, token, url: `${config.appUrl}/${path}/${token}` };
}

// Действующее приглашение по токену из ссылки, иначе 410.
export async function findActiveInvite(token: string, kind: InviteKind) {
  const invite = await prisma.invite.findUnique({
    where: { tokenHash: sha256(token) },
    include: { organization: { select: { id: true, name: true } } },
  });
  if (!invite || invite.kind !== kind || invite.usedAt || invite.expiresAt < new Date()) {
    throw new HttpError(410, 'invite_invalid', 'Ссылка недействительна или устарела');
  }
  return invite;
}
