import type { Prisma } from '@prisma/client';
import { Router, type Request, type Response } from 'express';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { notFound, uuidParam } from '../../lib/http';
import { loadFile } from '../../lib/storage';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';
import { renderDocx } from './render';
import {
  createDocument,
  duplicateNumberWarning,
  loadTemplate,
  parseDocumentInput,
  prepare,
  rerender,
  suggestNumber,
} from './service';

// F-11…F-17: генерация документов и реестр.
export const documentsRouter = Router();
documentsRouter.use('/documents', orgScope);

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function sendDocx(res: Response, file: Buffer, filename: string) {
  res.setHeader('Content-Type', DOCX_MIME);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="document.docx"; filename*=UTF-8''${encodeURIComponent(filename.replace(/[\\/:*?"<>|]/g, '_'))}`,
  );
  res.send(file);
}

const listSelect = {
  id: true,
  number: true,
  docDate: true,
  createdAt: true,
  client: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  templateVersion: { select: { id: true, template: { select: { id: true, name: true } } } },
} satisfies Prisma.DocumentSelect;

async function findDocument(req: Request) {
  const document = await prisma.document.findFirst({
    where: { id: uuidParam(req.params.id), organizationId: orgIdOf(req) },
    include: { templateVersion: { include: { template: { select: { id: true, name: true } } } } },
  });
  if (!document) throw notFound();
  return document;
}

documentsRouter.get('/documents/next-number', async (req, res) => {
  res.json({ number: await suggestNumber(orgIdOf(req)) });
});

// Предпросмотр: без записи в реестр и без расхода номера; незаполненное видно как [Подпись поля].
documentsRouter.post('/documents/preview', async (req, res) => {
  const organizationId = orgIdOf(req);
  const input = parseDocumentInput(req.body);
  const { template, version } = await loadTemplate(organizationId, input.templateId);
  const number = input.values.doc_number || (await suggestNumber(organizationId));
  const p = await prepare(organizationId, input, template, number);
  const file = renderDocx(await loadFile(version.filePath), p.data, { labels: p.labels, markMissing: true, markFields: true });

  const duplicate = await duplicateNumberWarning(organizationId, number);
  const warnings = [...p.warnings, ...(duplicate ? [duplicate] : [])];
  res.setHeader('X-Doxgener-Warnings', encodeURIComponent(JSON.stringify(warnings)));
  res.setHeader('X-Doxgener-Errors', encodeURIComponent(JSON.stringify(p.errors)));
  sendDocx(res, file, 'preview.docx');
});

// Проверка без файла — для подсказок в форме.
documentsRouter.post('/documents/check', async (req, res) => {
  const organizationId = orgIdOf(req);
  const input = parseDocumentInput(req.body);
  const { template } = await loadTemplate(organizationId, input.templateId);
  const number = input.values.doc_number || (await suggestNumber(organizationId));
  const p = await prepare(organizationId, input, template, number);
  const duplicate = await duplicateNumberWarning(organizationId, number);
  res.json({ errors: p.errors, warnings: [...p.warnings, ...(duplicate ? [duplicate] : [])], number });
});

documentsRouter.post('/documents', async (req, res) => {
  const organizationId = orgIdOf(req);
  const input = parseDocumentInput(req.body);
  const { document, warnings } = await createDocument(organizationId, req.auth!.user.id, input);
  await audit({
    organizationId,
    userId: req.auth!.user.id,
    action: 'document_created',
    entity: 'document',
    entityId: document.id,
    meta: { number: document.number },
  });
  res.status(201).json({ document: { id: document.id, number: document.number, clientId: document.clientId }, warnings });
});

documentsRouter.get('/documents', async (req, res) => {
  const organizationId = orgIdOf(req);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const clientId = str(req.query.clientId);
  const templateId = str(req.query.templateId);
  const authorId = str(req.query.authorId);
  const from = str(req.query.from);
  const to = str(req.query.to);

  const where: Prisma.DocumentWhereInput = {
    organizationId,
    ...(clientId ? { clientId: uuidParam(clientId) } : {}),
    ...(authorId ? { createdById: uuidParam(authorId) } : {}),
    ...(templateId ? { templateVersion: { templateId: uuidParam(templateId) } } : {}),
    ...(from || to
      ? { docDate: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } }
      : {}),
    ...(q ? { OR: [{ number: { contains: q } }, { client: { search: { contains: q.toLowerCase().replace(/ё/g, 'е') } } }] } : {}),
  };
  const [documents, total] = await Promise.all([
    prisma.document.findMany({ where, select: listSelect, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.document.count({ where }),
  ]);
  res.json({ documents, total });
});

// Карточка документа со снимком значений — для перевыпуска с изменениями.
documentsRouter.get('/documents/:id', async (req, res) => {
  const d = await findDocument(req);
  res.json({
    document: {
      id: d.id,
      number: d.number,
      docDate: d.docDate,
      clientId: d.clientId,
      createdAt: d.createdAt,
      template: d.templateVersion.template,
      templateVersionId: d.templateVersionId,
      data: d.data,
    },
  });
});

documentsRouter.get('/documents/:id/file', async (req, res) => {
  const d = await findDocument(req);
  await audit({ organizationId: d.organizationId, userId: req.auth!.user.id, action: 'document_downloaded', entity: 'document', entityId: d.id });
  sendDocx(res, await loadFile(d.filePath), `${d.templateVersion.template.name} № ${d.number}.docx`);
});

// Перевыпуск без изменений: из снимка и исходной версии шаблона, даже если карточка клиента изменилась.
documentsRouter.get('/documents/:id/reissue', async (req, res) => {
  const d = await findDocument(req);
  sendDocx(res, await rerender(d), `${d.templateVersion.template.name} № ${d.number}.docx`);
});

documentsRouter.delete('/documents/:id', requireRole('owner', 'superadmin'), async (req, res) => {
  const d = await findDocument(req);
  await prisma.document.delete({ where: { id: d.id } });
  await audit({
    organizationId: d.organizationId,
    userId: req.auth!.user.id,
    action: 'document_deleted',
    entity: 'document',
    entityId: d.id,
    meta: { number: d.number },
  });
  res.json({ ok: true });
});
