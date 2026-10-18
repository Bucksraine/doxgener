import {
  clientDisplayName,
  clientSearchText,
  getVariable,
  mergeSources,
  normalizeSearch,
  validateClientData,
  type ClientKind,
  type FieldSource,
} from '@doxgener/core';
import { Prisma } from '@prisma/client';
import { Router, type Request } from 'express';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, HttpError, notFound, uuidParam } from '../../lib/http';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';

// F-4/F-5/F-6: база клиентов фирмы.
export const clientsRouter = Router();
clientsRouter.use('/clients', orgScope);

type StoredSource = Exclude<FieldSource, 'client_db'>;
type Body = {
  type?: unknown;
  data?: unknown;
  sources?: unknown;
  acceptDadata?: unknown;
};

const listSelect = { id: true, type: true, inn: true, name: true, createdAt: true, updatedAt: true };

function parseType(value: unknown): ClientKind {
  if (value !== 'ooo' && value !== 'ip') throw badRequest('Тип клиента: ooo или ip', { field: 'type' });
  return value;
}

// В карточке — только поля клиента из словаря и переменные фирмы (custom_fields).
async function parseData(organizationId: string, raw: unknown, allowNull: boolean) {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw badRequest('data — объект с полями клиента');
  const entries = Object.entries(raw as Record<string, unknown>);
  const custom = new Set(
    (await prisma.customField.findMany({ where: { organizationId }, select: { key: true } })).map((f) => f.key),
  );
  const data: Record<string, string | null> = {};
  for (const [key, value] of entries) {
    const known = getVariable(key)?.source === 'client' || custom.has(key);
    if (!known) throw badRequest(`Неизвестное поле клиента: ${key}`, { field: key });
    if (value === null && allowNull) data[key] = null;
    else if (typeof value === 'string') data[key] = value.trim().slice(0, 2000);
    else throw badRequest(`Поле ${key} должно быть строкой`, { field: key });
  }
  return data;
}

function parseSources(raw: unknown): Record<string, StoredSource> {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== 'object') throw badRequest('sources — объект');
  for (const v of Object.values(raw)) {
    if (v !== 'manual' && v !== 'dadata') throw badRequest('Источник поля: manual или dadata');
  }
  return raw as Record<string, StoredSource>;
}

function assertValid(type: ClientKind, data: Record<string, string>) {
  const errors = validateClientData(type, data);
  if (Object.keys(errors).length) {
    throw new HttpError(422, 'validation', 'Проверьте реквизиты клиента', { fields: errors });
  }
}

async function duplicateConflict(organizationId: string, inn: string, exceptId?: string) {
  const existing = await prisma.client.findFirst({
    where: { organizationId, inn, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true, name: true },
  });
  if (existing) {
    return new HttpError(409, 'duplicate_inn', `Клиент с ИНН ${inn} уже есть: ${existing.name}`, {
      existingClientId: existing.id,
    });
  }
  return null;
}

// Гонка двух одновременных созданий отсекается unique(organization_id, inn).
async function onUniqueViolation<T>(organizationId: string, inn: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw (await duplicateConflict(organizationId, inn)) ?? e;
    }
    throw e;
  }
}

async function findClient(req: Request) {
  const client = await prisma.client.findFirst({
    where: { id: uuidParam(req.params.id), organizationId: orgIdOf(req) },
  });
  if (!client) throw notFound();
  return client;
}

clientsRouter.get('/clients', async (req, res) => {
  const organizationId = orgIdOf(req);
  const q = typeof req.query.q === 'string' ? normalizeSearch(req.query.q) : '';
  const inn = typeof req.query.inn === 'string' ? req.query.inn.trim() : '';
  const type = req.query.type === 'ooo' || req.query.type === 'ip' ? req.query.type : undefined;

  const where: Prisma.ClientWhereInput = {
    organizationId,
    ...(type ? { type } : {}),
    ...(inn ? { inn } : {}),
    ...(q ? { search: { contains: q } } : {}),
  };
  const [clients, total] = await Promise.all([
    prisma.client.findMany({ where, select: listSelect, orderBy: { name: 'asc' }, take: 200 }),
    prisma.client.count({ where }),
  ]);
  res.json({ clients, total });
});

clientsRouter.get('/clients/:id', async (req, res) => {
  const client = await findClient(req);
  const documents = await prisma.document.findMany({
    where: { clientId: client.id, organizationId: client.organizationId },
    select: {
      id: true,
      number: true,
      docDate: true,
      createdAt: true,
      templateVersion: { select: { template: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ client, documents });
});

clientsRouter.post('/clients', async (req, res) => {
  const organizationId = orgIdOf(req);
  const body = (req.body ?? {}) as Body;
  const type = parseType(body.type);
  const data = (await parseData(organizationId, body.data, false)) as Record<string, string>;
  const merged = mergeSources({ manual: data });
  assertValid(type, merged.values);

  const inn = merged.values.client_inn!;
  const conflict = await duplicateConflict(organizationId, inn);
  if (conflict) throw conflict;

  const given = parseSources(body.sources);
  const sources = Object.fromEntries(Object.keys(merged.values).map((k) => [k, given[k] ?? 'manual']));
  const client = await onUniqueViolation(organizationId, inn, () =>
    prisma.client.create({
      data: {
        organizationId,
        type,
        inn,
        name: clientDisplayName(merged.values),
        search: clientSearchText(merged.values),
        data: merged.values,
        sources,
      },
    }),
  );
  await audit({ organizationId, userId: req.auth!.user.id, action: 'client_created', entity: 'client', entityId: client.id });
  res.status(201).json({ client });
});

// Правка карточки. Приоритет: ручной ввод > сохранённое в карточке > DaData.
// Значения DaData заменяют сохранённые только для полей из acceptDadata (выбор в «Обновить из DaData»).
clientsRouter.patch('/clients/:id', async (req, res) => {
  const existing = await findClient(req);
  const organizationId = existing.organizationId;
  const body = (req.body ?? {}) as Body;
  const type = body.type === undefined ? existing.type : parseType(body.type);
  const incoming = await parseData(organizationId, body.data, true);
  const givenSources = parseSources(body.sources);
  const accept = new Set(Array.isArray(body.acceptDadata) ? body.acceptDadata.map(String) : []);

  const stored = { ...(existing.data as Record<string, string>) };
  const storedSources = { ...(existing.sources as Record<string, StoredSource>) };
  const manual: Record<string, string> = {};
  const dadata: Record<string, string> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null) {
      delete stored[key];
      delete storedSources[key];
    } else if (givenSources[key] === 'dadata') {
      if (accept.has(key)) delete stored[key];
      dadata[key] = value;
    } else {
      manual[key] = value;
    }
  }

  const merged = mergeSources({ manual, client_db: stored, dadata });
  assertValid(type, merged.values);
  const sources = Object.fromEntries(
    Object.entries(merged.sources).map(([k, s]) => [k, s === 'client_db' ? (storedSources[k] ?? 'manual') : s]),
  );

  const inn = merged.values.client_inn!;
  if (inn !== existing.inn) {
    const conflict = await duplicateConflict(organizationId, inn, existing.id);
    if (conflict) throw conflict;
  }

  const client = await onUniqueViolation(organizationId, inn, () =>
    prisma.client.update({
      where: { id: existing.id },
      data: {
        type,
        inn,
        name: clientDisplayName(merged.values),
        search: clientSearchText(merged.values),
        data: merged.values,
        sources,
      },
    }),
  );
  await audit({
    organizationId,
    userId: req.auth!.user.id,
    action: 'client_updated',
    entity: 'client',
    entityId: client.id,
    meta: { fields: Object.keys(incoming) },
  });
  res.json({ client });
});

clientsRouter.delete('/clients/:id', requireRole('owner', 'superadmin'), async (req, res) => {
  const client = await findClient(req);
  await prisma.client.delete({ where: { id: client.id } });
  await audit({
    organizationId: client.organizationId,
    userId: req.auth!.user.id,
    action: 'client_deleted',
    entity: 'client',
    entityId: client.id,
    meta: { inn: client.inn, name: client.name },
  });
  res.json({ ok: true });
});
