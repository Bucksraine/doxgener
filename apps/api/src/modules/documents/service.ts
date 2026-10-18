// Генерация документа (F-11…F-17): значения формы + реквизиты фирмы + вычисляемые → DOCX → реестр → карточка клиента.
import {
  clientDisplayName,
  clientSearchText,
  computeFields,
  counterFor,
  formatDocNumber,
  getVariable,
  mergeSources,
  validateClientData,
  type ClientKind,
} from '@doxgener/core';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { badRequest, HttpError, notFound, uuidParam } from '../../lib/http';
import { loadFile, saveFile } from '../../lib/storage';
import type { FieldSetting } from '../templates/service';
import { renderDocx, type RenderValues } from './render';

export type FormSource = 'manual' | 'dadata' | 'client_db';

export type DocumentInput = {
  templateId: string;
  clientId: string | null;
  clientType: ClientKind;
  values: Record<string, string>;
  sources: Record<string, FormSource>;
  saveToClient: boolean;
};

export function parseDocumentInput(body: unknown): DocumentInput {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.clientType !== 'ooo' && b.clientType !== 'ip') throw badRequest('Тип клиента: ooo или ip', { field: 'clientType' });
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries((b.values ?? {}) as Record<string, unknown>)) {
    if (typeof v === 'string') values[k] = v.trim().slice(0, 5000);
  }
  const sources: Record<string, FormSource> = {};
  for (const [k, v] of Object.entries((b.sources ?? {}) as Record<string, unknown>)) {
    if (v === 'manual' || v === 'dadata' || v === 'client_db') sources[k] = v;
  }
  return {
    templateId: uuidParam(b.templateId),
    clientId: b.clientId ? uuidParam(b.clientId) : null,
    clientType: b.clientType,
    values,
    sources,
    saveToClient: b.saveToClient !== false,
  };
}

export async function loadTemplate(organizationId: string, templateId: string) {
  const template = await prisma.template.findFirst({
    where: { id: templateId, organizationId },
    include: { currentVersion: true },
  });
  if (!template || !template.currentVersion) throw notFound();
  return { template, version: template.currentVersion };
}

type Prepared = {
  settings: Record<string, FieldSetting>;
  formValues: Record<string, string>;
  data: RenderValues;
  warnings: string[];
  errors: Record<string, string>;
  labels: Record<string, string>;
};

// Собирает значения для подстановки и проверяет их. Ошибки блокируют генерацию, предупреждения — нет.
export async function prepare(
  organizationId: string,
  input: DocumentInput,
  template: { fieldSettings: unknown; clientType: string },
  number: string | null,
): Promise<Prepared> {
  if (template.clientType !== 'any' && template.clientType !== input.clientType) {
    throw badRequest(template.clientType === 'ooo' ? 'Этот шаблон только для ООО' : 'Этот шаблон только для ИП');
  }
  const settings = template.fieldSettings as Record<string, FieldSetting>;
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { execDetails: true } });

  // В документ идут только поля этого шаблона — лишнее из запроса игнорируем.
  const formValues: Record<string, string> = {};
  for (const key of Object.keys(settings)) if (input.values[key]) formValues[key] = input.values[key]!;
  if (number && 'doc_number' in settings) formValues.doc_number = number;

  const exec = org.execDetails as Record<string, string>;
  const computed = computeFields({ ...exec, ...formValues }, input.clientType);
  const data: RenderValues = { ...exec, ...formValues, ...computed.values };

  const errors: Record<string, string> = {};
  for (const [key, s] of Object.entries(settings)) {
    if (s.required && !formValues[key]) errors[key] = `Заполните: ${s.label}`;
  }
  // Формат реквизитов проверяем только у заполненных полей.
  for (const [key, msg] of Object.entries(validateClientData(input.clientType, formValues))) {
    if (formValues[key]) errors[key] = msg;
  }

  const labels = Object.fromEntries(Object.entries(settings).map(([k, s]) => [k, s.label]));
  return { settings, formValues, data, warnings: computed.warnings, errors, labels };
}

export async function duplicateNumberWarning(organizationId: string, number: string | undefined) {
  if (!number) return null;
  const existing = await prisma.document.count({ where: { organizationId, number } });
  return existing ? `Номер ${number} уже есть в реестре` : null;
}

export async function suggestNumber(organizationId: string, date = new Date()) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
  return formatDocNumber(org.numberingMask, counterFor(org.nextNumber, org.numberingYear, date), date);
}

// Номер выдаётся под блокировкой строки организации: два одновременных документа не получат один номер.
// Если пользователь ввёл свой номер — счётчик не трогаем.
async function takeNumber(tx: Prisma.TransactionClient, organizationId: string, requested: string | undefined) {
  const [org] = await tx.$queryRaw<{ next_number: number; numbering_year: number | null; numbering_mask: string }[]>`
    SELECT next_number, numbering_year, numbering_mask FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
  const now = new Date();
  const counter = counterFor(org!.next_number, org!.numbering_year, now);
  const suggested = formatDocNumber(org!.numbering_mask, counter, now);
  if (requested && requested !== suggested) return requested;
  await tx.organization.update({
    where: { id: organizationId },
    data: { nextNumber: counter + 1, numberingYear: now.getFullYear() },
  });
  return suggested;
}

// F-16: новые и изменённые данные клиента — в карточку. Поля документа туда не пишутся.
async function saveClient(
  tx: Prisma.TransactionClient,
  organizationId: string,
  input: DocumentInput,
  formValues: Record<string, string>,
): Promise<{ clientId: string | null; warning: string | null }> {
  const clientValues: Record<string, string> = {};
  for (const [k, v] of Object.entries(formValues)) if (getVariable(k)?.source === 'client') clientValues[k] = v;

  const existing = input.clientId
    ? await tx.client.findFirst({ where: { id: input.clientId, organizationId } })
    : clientValues.client_inn
      ? await tx.client.findFirst({ where: { organizationId, inn: clientValues.client_inn } })
      : null;
  if (input.clientId && !existing) throw notFound();
  if (!input.saveToClient) return { clientId: existing?.id ?? null, warning: null };

  const stored = (existing?.data ?? {}) as Record<string, string>;
  const storedSources = (existing?.sources ?? {}) as Record<string, 'manual' | 'dadata'>;
  const manual: Record<string, string> = {};
  const dadata: Record<string, string> = {};
  for (const [k, v] of Object.entries(clientValues)) {
    const src = input.sources[k] ?? 'manual';
    if (src === 'client_db') continue;
    if (src === 'dadata') dadata[k] = v;
    else manual[k] = v;
  }
  // Значение из DaData, которое пользователь видел в форме и оставил, заменяет сохранённое.
  for (const k of Object.keys(dadata)) delete stored[k];
  const merged = mergeSources({ manual, client_db: stored, dadata });
  const sources = Object.fromEntries(
    Object.entries(merged.sources).map(([k, s]) => [k, s === 'client_db' ? (storedSources[k] ?? 'manual') : s]),
  );

  if (Object.keys(validateClientData(input.clientType, merged.values)).length) {
    return { clientId: existing?.id ?? null, warning: 'Данные клиента не сохранены в карточку: не хватает ИНН или наименования' };
  }
  const row = {
    type: input.clientType,
    inn: merged.values.client_inn!,
    name: clientDisplayName(merged.values),
    search: clientSearchText(merged.values),
    data: merged.values,
    sources,
  };
  if (existing) {
    if (row.inn !== existing.inn && (await tx.client.findFirst({ where: { organizationId, inn: row.inn, NOT: { id: existing.id } } }))) {
      return { clientId: existing.id, warning: `ИНН ${row.inn} уже у другого клиента — карточка не обновлена` };
    }
    await tx.client.update({ where: { id: existing.id }, data: row });
    return { clientId: existing.id, warning: null };
  }
  const created = await tx.client.create({ data: { organizationId, ...row } });
  return { clientId: created.id, warning: null };
}

export async function createDocument(organizationId: string, userId: string, input: DocumentInput) {
  const { template, version } = await loadTemplate(organizationId, input.templateId);
  if (template.archived) throw badRequest('Шаблон в архиве');
  const templateFile = await loadFile(version.filePath);

  // Проверяем до выдачи номера, чтобы ошибки формы не съедали номера.
  const precheck = await prepare(organizationId, input, template, input.values.doc_number || 'precheck');
  if (Object.keys(precheck.errors).length) {
    throw new HttpError(422, 'validation', 'Заполните обязательные поля и проверьте реквизиты', { fields: precheck.errors });
  }

  const result = await prisma.$transaction(async (tx) => {
    const usesNumber = 'doc_number' in precheck.settings;
    const number = usesNumber ? await takeNumber(tx, organizationId, input.values.doc_number || undefined) : '';
    const p = await prepare(organizationId, input, template, number || null);
    const duplicate = await duplicateNumberWarning(organizationId, number || undefined);

    const file = renderDocx(templateFile, p.data, { labels: p.labels });
    const filePath = await saveFile(organizationId, 'documents', file, 'docx');
    const client = await saveClient(tx, organizationId, input, p.formValues);
    const docDate = /^\d{4}-\d{2}-\d{2}$/.test(p.formValues.doc_date ?? '') ? new Date(p.formValues.doc_date!) : new Date();

    const document = await tx.document.create({
      data: {
        organizationId,
        templateVersionId: version.id,
        clientId: client.clientId,
        number: number || '—',
        docDate,
        filePath,
        createdById: userId,
        data: { values: p.data, formValues: p.formValues, clientType: input.clientType, sources: input.sources } as Prisma.InputJsonObject,
      },
    });
    const warnings = [...p.warnings, ...(duplicate ? [duplicate] : []), ...(client.warning ? [client.warning] : [])];
    return { document, warnings };
  });
  return result;
}

// Перевыпуск без изменений: тот же снимок значений и та же версия шаблона → тот же документ.
export async function rerender(document: { data: unknown; templateVersionId: string }) {
  const version = await prisma.templateVersion.findUniqueOrThrow({ where: { id: document.templateVersionId } });
  const snapshot = document.data as { values: RenderValues };
  return renderDocx(await loadFile(version.filePath), snapshot.values);
}
