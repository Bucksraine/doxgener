// Логика шаблонов, общая для API и seed: разбор, настройки полей, создание шаблона.
import { formFieldsFor, getVariable, GROUP_LABELS } from '@doxgener/core';
import type { CustomFieldType, Prisma, TemplateClientType } from '@prisma/client';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, HttpError } from '../../lib/http';
import { assertTemplateSlotAvailable } from '../../lib/limits';
import { saveFile } from '../../lib/storage';
import { inspectDocx, type InspectResult } from './inspect';

export type FieldSetting = { label: string; required: boolean; group: string };
export type NewFieldInput = { label: string; type: CustomFieldType };

export const CLIENT_TYPES: TemplateClientType[] = ['ooo', 'ip', 'any'];
const CUSTOM_TYPES: CustomFieldType[] = ['text', 'number', 'date', 'money'];

export function parseNewFields(raw: unknown): Map<string, NewFieldInput> {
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

export async function orgCustomFields(organizationId: string) {
  const fields = await prisma.customField.findMany({ where: { organizationId }, select: { key: true, label: true } });
  return new Map(fields.map((f) => [f.key, f.label]));
}

export async function inspectForOrg(organizationId: string, buffer: Buffer) {
  return inspectDocx(buffer, await orgCustomFields(organizationId));
}

// Ошибки разметки и новые поля без подписи — шаблон не сохраняется (422).
export function assertSavable(result: InspectResult, newFields: Map<string, NewFieldInput>) {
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
export function defaultSettings(result: InspectResult, newFields: Map<string, NewFieldInput>): Record<string, FieldSetting> {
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

export function mergeSettings(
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

export function tagsJson(result: InspectResult): Prisma.InputJsonObject {
  return { known: result.known, new: result.new.map((t) => t.key) } as Prisma.InputJsonObject;
}

export async function createCustomFields(
  tx: Prisma.TransactionClient,
  organizationId: string,
  fields: Map<string, NewFieldInput>,
) {
  for (const [key, f] of fields) {
    await tx.customField.upsert({
      where: { organizationId_key: { organizationId, key } },
      create: { organizationId, key, label: f.label, type: f.type },
      update: {},
    });
  }
}

export type CreateTemplateInput = {
  organizationId: string;
  userId: string | null;
  buffer: Buffer;
  name: string;
  docKind: string;
  clientType: TemplateClientType;
  newFields: Map<string, NewFieldInput>;
  fieldSettings?: unknown;
  // Поля, которые по умолчанию не обязательны (если они есть в шаблоне).
  optional?: string[];
};

// Разбор → проверки → файл в хранилище → шаблон, первая версия и поля фирмы одной транзакцией.
export async function createTemplate(input: CreateTemplateInput) {
  const { organizationId, userId, buffer, name, docKind, clientType, newFields } = input;
  const result = await inspectForOrg(organizationId, buffer);
  assertSavable(result, newFields);
  await assertTemplateSlotAvailable(organizationId);

  const base = defaultSettings(result, newFields);
  for (const key of input.optional ?? []) if (base[key]) base[key] = { ...base[key], required: false };
  const fieldSettings = mergeSettings(base, input.fieldSettings, new Set(Object.keys(base)));
  const filePath = await saveFile(organizationId, 'templates', buffer, 'docx');

  const template = await prisma.$transaction(async (tx) => {
    await createCustomFields(tx, organizationId, newFields);
    const t = await tx.template.create({ data: { organizationId, name, docKind, clientType, fieldSettings } });
    const v = await tx.templateVersion.create({
      data: { templateId: t.id, organizationId, filePath, tags: tagsJson(result), uploadedById: userId },
    });
    return tx.template.update({ where: { id: t.id }, data: { currentVersionId: v.id } });
  });

  await audit({ organizationId, userId, action: 'template_created', entity: 'template', entityId: template.id });
  return { template, inspect: result };
}
