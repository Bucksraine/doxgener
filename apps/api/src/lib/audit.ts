import type { Prisma } from '@prisma/client';
import { prisma } from '../db';

export type AuditEntry = {
  organizationId?: string | null;
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Prisma.InputJsonObject;
};

// Журнал действий (раздел 12): вход, приглашения, изменения клиентов и шаблонов.
export async function audit(entry: AuditEntry) {
  await prisma.auditLog.create({
    data: {
      organizationId: entry.organizationId ?? null,
      userId: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      meta: entry.meta ?? {},
    },
  });
}
