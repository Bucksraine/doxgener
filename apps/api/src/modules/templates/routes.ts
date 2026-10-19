import type { Prisma, TemplateClientType } from '@prisma/client';
import { Router, type Request } from 'express';
import multer from 'multer';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, notFound, uuidParam } from '../../lib/http';
import { assertTemplateSlotAvailable } from '../../lib/limits';
import { loadFile, saveFile } from '../../lib/storage';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';
import {
  assertSavable,
  CLIENT_TYPES,
  createCustomFields,
  createTemplate,
  defaultSettings,
  inspectForOrg,
  mergeSettings,
  parseNewFields,
  tagsJson,
  type FieldSetting,
} from './service';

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

// Метаданные приходят в multipart-поле meta (JSON).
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
  res.json(await inspectForOrg(orgIdOf(req), buffer));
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
      fieldSettings: true,
      currentVersion: { select: { id: true, uploadedAt: true } },
      versions: { select: { _count: { select: { documents: true } } } },
      _count: { select: { versions: true } },
    },
    orderBy: { name: 'asc' },
  });
  // Для карточек: сколько полей в форме и сколько документов выпущено по всем версиям.
  res.json({
    templates: templates.map(({ fieldSettings, versions, ...t }) => ({
      ...t,
      fieldCount: Object.keys((fieldSettings ?? {}) as object).length,
      documentCount: versions.reduce((n, v) => n + v._count.documents, 0),
    })),
  });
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

  const created = await createTemplate({
    organizationId,
    userId: req.auth!.user.id,
    buffer,
    name,
    docKind,
    clientType,
    newFields: parseNewFields(meta.newFields),
    fieldSettings: meta.fieldSettings,
  });
  res.status(201).json(created);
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
  const result = await inspectForOrg(organizationId, buffer);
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
  res.setHeader('Content-Type', DOCX_MIME);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="template.docx"; filename*=UTF-8''${encodeURIComponent(`${template.name}.docx`)}`,
  );
  res.send(file);
});
