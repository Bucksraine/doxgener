import { formFieldsFor, getVariable, GROUP_LABELS } from '@doxgener/core';
import type { CustomFieldType, Prisma, TemplateClientType } from '@prisma/client';
import { Router, type Request } from 'express';
import multer from 'multer';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, HttpError, notFound, uuidParam } from '../../lib/http';
import { assertTemplateSlotAvailable } from '../../lib/limits';
import { loadFile, saveFile } from '../../lib/storage';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';
import { inspectDocx, type InspectResult } from './inspect';

// F-8/F-9/F-10: шаблоны фирмы. Пользуются все сотрудники, меняет только владелец.
export const templatesRouter = Router();
templatesRouter.use('/templates', orgScope);
const ownerOnly = requireRole('owner', 'superadmin');

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

// Принимает один файл .docx из поля file; multer-ошибки (размер) превращает в понятные 400.
function docxUpload(req: Request, res: Parameters<ReturnType<typeof upload.single>>[1]) {
  return new Promise<Buffer>((resolve, reject) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        return reject(badRequest(err.code === 'LIMIT_FILE_SIZE' ? 'Файл больше 10 МБ' : 'Ошибка загрузки файла'));
      }
      if (err) return reject(err);
      const file = req.file;
      if (!file) return reject(badRequest('Прикрепите файл .docx', { field: 'file' }));
      if (!/\.docx$/i.test(file.originalname)) return reject(badRequest('Нужен файл .docx', { field: 'file' }));
      resolve(file.buffer);
    });
  });
}

const CLIENT_TYPES: TemplateClientType[] = ['ooo', 'ip', 'any'];
const CUSTOM_TYPES: CustomFieldType[] = ['text', 'number', 'date', 'money'];

type FieldSetting = { label: string; required: boolean; group: string };
type NewFieldInput = { label: string; type: CustomFieldType };

// Метаданные приходят в multipart-поле meta (JSON) или в JSON-теле PATCH.
function parseMeta(req: Request): Record<string, unknown> {
  const raw = req.body?.meta;
  if (raw === undefined) return {};
  try {
    const meta = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!meta || typeof meta !== 'object') throw new Error();
    return meta;
  } catch {
    throw badRequest('meta — JSON-объект');
  }
}

function parseNewFields(raw: unknown): Map<string, NewFieldInput> {
  const result = new Map<string, NewFieldInput>();
  if (raw === undefined) return result;
  if (!raw || typeof raw !== 'object') throw badRequest('newFields — объект');
  for (const [key, value] of Object.entries(raw as Record<string, { label?: unknown; type?: unknown }>)) {
    const label = typeof value?.label === 'string' ? value.label.trim() : '';
    const type = (value?.type ?? 'text') as CustomFieldType;
    if (!label) throw badRequest(`Укажите подпись для поля ${key}`, { field: key });
    if (!CUSTOM_TYPES.includes(type)) throw badRequest(`Тип поля ${key}: text, number, date или money`, { field: key });
    result.set(key, { label: label.slice(0, 200), type });
  }
  return result;
}

async function orgCustomFields(organizationId: string) {
  const fields = await prisma.customField.findMany({ where: { organizationId }, select: { key: true, label: true } });
  return new Map(fields.map((f) => [f.key, f.label]));
}

// Ошибки разметки и новые поля без подписи — шаблон не сохраняется (422).
function assertSavable(result: InspectResult, newFields: Map<string, NewFieldInput>) {
  if (result.errors.length) {
    throw new HttpError(422, 'template_errors', 'В шаблоне ошибки разметки', { errors: result.errors });
  }
  const missing = result.new.map((t) => t.key).filter((k) => !newFields.has(k));
  if (missing.length) {
    throw new HttpError(422, 'new_fields_unlabeled', 'Задайте подписи новым полям', { missing });
  }
}

// Поля формы: переменные шаблона плюс исходные поля вычисляемых ({client_signer_name_gen} → ФИО подписанта).
// Вычисляемые и реквизиты исполнителя в форму не попадают.
function defaultSettings(result: InspectResult, newFields: Map<string, NewFieldInput>): Record<string, FieldSetting> {
  const customLabels = new Map(result.known.filter((t) => t.source === 'custom').map((t) => [t.key, t.label]));
  for (const [key, f] of newFields) customLabels.set(key, f.label);
  const tags = [...result.known.map((t) => t.key), ...result.new.map((t) => t.key)];

  const settings: Record<string, FieldSetting> = {};
  for (const key of formFieldsFor(tags)) {
    const system = getVariable(key);
    settings[key] = system
      ? { label: system.label, required: true, group: GROUP_LABELS[system.group] }
      : { label: customLabels.get(key) ?? key, required: true, group: 'Поля фирмы' };
  }
  return settings;
}

function mergeSettings(
  base: Record<string, FieldSetting>,
  overrides: unknown,
  allowed: Set<string>,
): Record<string, FieldSetting> {
  if (overrides === undefined) return base;
  if (!overrides || typeof overrides !== 'object') throw badRequest('fieldSettings — объект');
  const result = { ...base };
  for (const [key, value] of Object.entries(overrides as Record<string, Partial<FieldSetting>>)) {
    if (!allowed.has(key)) throw badRequest(`Поля ${key} нет в шаблоне`, { field: key });
    const current = result[key]!;
    result[key] = {
      label: typeof value?.label === 'string' && value.label.trim() ? value.label.trim().slice(0, 200) : current.label,
      required: typeof value?.required === 'boolean' ? value.required : current.required,
      group: current.group,
    };
  }
  return result;
}

function tagsJson(result: InspectResult): Prisma.InputJsonObject {
  return { known: result.known, new: result.new.map((t) => t.key) } as Prisma.InputJsonObject;
}

const versionSelect = {
  id: true,
  tags: true,
  uploadedAt: true,
  uploadedBy: { select: { id: true, name: true } },
} satisfies Prisma.TemplateVersionSelect;

async function findTemplate(req: Request) {
  const template = await prisma.template.findFirst({
    where: { id: uuidParam(req.params.id), organizationId: orgIdOf(req) },
  });
  if (!template) throw notFound();
  return template;
}

async function createCustomFields(tx: Prisma.TransactionClient, organizationId: string, fields: Map<string, NewFieldInput>) {
  for (const [key, f] of fields) {
    await tx.customField.upsert({
      where: { organizationId_key: { organizationId, key } },
      create: { organizationId, key, label: f.label, type: f.type },
      update: {},
    });
  }
}

// Переменные фирмы — для справочника при разметке шаблонов.
templatesRouter.get('/custom-fields', orgScope, async (req, res) => {
  const fields = await prisma.customField.findMany({
    where: { organizationId: orgIdOf(req) },
    select: { key: true, label: true, type: true },
    orderBy: { key: 'asc' },
  });
  res.json({ fields });
});

templatesRouter.post('/templates/inspect', ownerOnly, async (req, res) => {
  const buffer = await docxUpload(req, res);
  res.json(inspectDocx(buffer, await orgCustomFields(orgIdOf(req))));
});

templatesRouter.get('/templates', async (req, res) => {
  const organizationId = orgIdOf(req);
  const archived = req.query.archived === 'true';
  const templates = await prisma.template.findMany({
    where: { organizationId, archived },
    select: {
      id: true,
      name: true,
      docKind: true,
      clientType: true,
      archived: true,
      createdAt: true,
      currentVersion: { select: { id: true, uploadedAt: true } },
      _count: { select: { versions: true } },
    },
    orderBy: { name: 'asc' },
  });
  res.json({ templates });
});

templatesRouter.get('/templates/:id', async (req, res) => {
  const template = await findTemplate(req);
  const versions = await prisma.templateVersion.findMany({
    where: { templateId: template.id, organizationId: template.organizationId },
    select: versionSelect,
    orderBy: { uploadedAt: 'desc' },
  });
  res.json({ template, versions });
});

templatesRouter.post('/templates', ownerOnly, async (req, res) => {
  const organizationId = orgIdOf(req);
  const buffer = await docxUpload(req, res);
  const meta = parseMeta(req);
  const name = typeof meta.name === 'string' ? meta.name.trim() : '';
  const docKind = typeof meta.docKind === 'string' ? meta.docKind.trim() : '';
  const clientType = (meta.clientType ?? 'any') as TemplateClientType;
  if (!name) throw badRequest('Укажите название шаблона', { field: 'name' });
  if (!docKind) throw badRequest('Укажите вид документа', { field: 'docKind' });
  if (!CLIENT_TYPES.includes(clientType)) throw badRequest('Тип клиента: ooo, ip или any', { field: 'clientType' });

  const newFields = parseNewFields(meta.newFields);
  const result = inspectDocx(buffer, await orgCustomFields(organizationId));
  assertSavable(result, newFields);
  await assertTemplateSlotAvailable(organizationId);

  const base = defaultSettings(result, newFields);
  const fieldSettings = mergeSettings(base, meta.fieldSettings, new Set(Object.keys(base)));
  const filePath = await saveFile(organizationId, 'templates', buffer, 'docx');
  const userId = req.auth!.user.id;

  const template = await prisma.$transaction(async (tx) => {
    await createCustomFields(tx, organizationId, newFields);
    const t = await tx.template.create({ data: { organizationId, name, docKind, clientType, fieldSettings } });
    const v = await tx.templateVersion.create({
      data: { templateId: t.id, organizationId, filePath, tags: tagsJson(result), uploadedById: userId },
    });
    return tx.template.update({ where: { id: t.id }, data: { currentVersionId: v.id } });
  });

  await audit({ organizationId, userId, action: 'template_created', entity: 'template', entityId: template.id });
  res.status(201).json({ template, inspect: result });
});

templatesRouter.patch('/templates/:id', ownerOnly, async (req, res) => {
  const template = await findTemplate(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const data: Prisma.TemplateUpdateInput = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw badRequest('Укажите название шаблона', { field: 'name' });
    data.name = body.name.trim();
  }
  if (body.docKind !== undefined) {
    if (typeof body.docKind !== 'string' || !body.docKind.trim()) throw badRequest('Укажите вид документа', { field: 'docKind' });
    data.docKind = body.docKind.trim();
  }
  if (body.clientType !== undefined) {
    if (!CLIENT_TYPES.includes(body.clientType as TemplateClientType)) throw badRequest('Тип клиента: ooo, ip или any');
    data.clientType = body.clientType as TemplateClientType;
  }
  if (body.fieldSettings !== undefined) {
    const current = template.fieldSettings as Record<string, FieldSetting>;
    data.fieldSettings = mergeSettings(current, body.fieldSettings, new Set(Object.keys(current)));
  }
  if (body.archived !== undefined) {
    if (typeof body.archived !== 'boolean') throw badRequest('archived — true или false');
    // «Удалить» = в архив: документы в реестре ссылаются на версии шаблона.
    if (!body.archived && template.archived) await assertTemplateSlotAvailable(template.organizationId);
    data.archived = body.archived;
  }

  const updated = await prisma.template.update({ where: { id: template.id }, data });
  await audit({
    organizationId: template.organizationId,
    userId: req.auth!.user.id,
    action: body.archived === true ? 'template_archived' : 'template_updated',
    entity: 'template',
    entityId: template.id,
    meta: { fields: Object.keys(body) },
  });
  res.json({ template: updated });
});

// F-10: новый файл шаблона. Настройки полей сохраняются, старые версии остаются для реестра.
templatesRouter.post('/templates/:id/versions', ownerOnly, async (req, res) => {
  const template = await findTemplate(req);
  const organizationId = template.organizationId;
  const buffer = await docxUpload(req, res);
  const meta = parseMeta(req);
  const newFields = parseNewFields(meta.newFields);
  const result = inspectDocx(buffer, await orgCustomFields(organizationId));
  assertSavable(result, newFields);

  const current = template.fieldSettings as Record<string, FieldSetting>;
  const defaults = defaultSettings(result, newFields);
  // Для полей, которые были и раньше, — старые настройки; новые — по умолчанию; исчезнувшие — убираем.
  const fieldSettings = Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, current[k] ?? d]));
  const filePath = await saveFile(organizationId, 'templates', buffer, 'docx');
  const userId = req.auth!.user.id;

  const version = await prisma.$transaction(async (tx) => {
    await createCustomFields(tx, organizationId, newFields);
    const v = await tx.templateVersion.create({
      data: { templateId: template.id, organizationId, filePath, tags: tagsJson(result), uploadedById: userId },
    });
    await tx.template.update({ where: { id: template.id }, data: { currentVersionId: v.id, fieldSettings } });
    return v;
  });

  await audit({
    organizationId,
    userId,
    action: 'template_version_uploaded',
    entity: 'template',
    entityId: template.id,
    meta: { versionId: version.id },
  });
  res.status(201).json({ version: { id: version.id, uploadedAt: version.uploadedAt }, inspect: result });
});

templatesRouter.get('/templates/:id/versions/:versionId/file', async (req, res) => {
  const template = await findTemplate(req);
  const version = await prisma.templateVersion.findFirst({
    where: { id: uuidParam(req.params.versionId), templateId: template.id, organizationId: template.organizationId },
  });
  if (!version) throw notFound();
  const file = await loadFile(version.filePath);
  const filename = `${template.name}.docx`;
  res.setHeader('Content-Type', DOCX_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="template.docx"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.send(file);
});
