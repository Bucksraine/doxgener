// Разбор .docx при загрузке (F-8): знакомые переменные, новые переменные фирмы, ошибки разметки с фрагментом текста.
import { GROUP_LABELS, getVariable, type VariableGroup } from '@doxgener/core';
import Docxtemplater from 'docxtemplater';
import InspectModule from 'docxtemplater/js/inspect-module.js';
import PizZip from 'pizzip';

export type KnownTag = { key: string; label: string; group: string; source: 'system' | 'custom' };
export type TemplateError = { code: string; message: string; fragment: string; tag?: string };
export type InspectResult = {
  known: KnownTag[];
  new: { key: string }[];
  errors: TemplateError[];
};

// Блоки {#...}/{^...} разрешены только для is_ip (раздел 8 ТЗ).
const ALLOWED_SECTIONS = new Set(['is_ip']);
const NAME_RE = /^[a-z][a-z0-9_]*$/;

type StructuredTag = { type: string; value: string; module?: string; subparsed?: StructuredTag[] };
type DocxError = { properties?: { id?: string; xtag?: string; offset?: number; explanation?: string; file?: string } };

const decode = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// Текст части документа так, как его видит docxtemplater: все <w:t> подряд — по нему считаются offset.
function fullText(zip: PizZip, file: string): string {
  const xml = zip.file(file)?.asText() ?? '';
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decode(m[1]!)).join('');
}

function fragmentAt(text: string, offset: number, tag?: string): string {
  let pos = offset;
  if (tag && (pos < 0 || pos >= text.length)) pos = Math.max(0, text.indexOf(`{${tag}`));
  const start = Math.max(0, pos - 40);
  const end = Math.min(text.length, pos + 40);
  return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
}

function explain(id: string | undefined, tag: string, fallback: string): string {
  switch (id) {
    case 'unclosed_tag':
      return tag ? `Не закрыта фигурная скобка у переменной {${tag}` : 'Не закрыта фигурная скобка {';
    case 'unopened_tag':
      return 'Закрывающая скобка } без открывающей';
    case 'duplicate_close_tag':
      return 'Лишняя закрывающая скобка }';
    case 'duplicate_open_tag':
      return 'Лишняя открывающая скобка {';
    case 'unclosed_loop':
      return `Блок {#${tag}} не закрыт — добавьте {/${tag}}`;
    case 'unopened_loop':
      return `Закрытие блока {/${tag}} без открытия`;
    case 'closing_tag_does_not_match_opening_tag':
      return `Блок закрыт не тем тегом: {/${tag}}`;
    default:
      return fallback || 'Ошибка разметки шаблона';
  }
}

function syntaxErrors(e: unknown, zip: PizZip): TemplateError[] {
  const list = ((e as { properties?: { errors?: DocxError[] } }).properties?.errors ?? [e]) as DocxError[];
  return list.map((err) => {
    const p = err.properties ?? {};
    const tag = (p.xtag ?? '').replace(/[{}]/g, '').trim();
    return {
      code: p.id ?? 'template_error',
      message: explain(p.id, tag, p.explanation ?? ''),
      fragment: fragmentAt(fullText(zip, p.file ?? 'word/document.xml'), p.offset ?? -1, tag),
      ...(tag ? { tag } : {}),
    };
  });
}

function walk(tags: StructuredTag[], visit: (t: StructuredTag) => void) {
  for (const t of tags) {
    if (t.type !== 'placeholder') continue;
    visit(t);
    if (t.subparsed) walk(t.subparsed, visit);
  }
}

export function inspectDocx(buffer: Buffer, customFields: Map<string, string>): InspectResult {
  let zip: PizZip;
  try {
    zip = new PizZip(buffer);
    if (!zip.file('word/document.xml')) throw new Error('no document.xml');
  } catch {
    return { known: [], new: [], errors: [{ code: 'not_docx', message: 'Файл не похож на документ Word (.docx)', fragment: '' }] };
  }

  const iModule = new InspectModule();
  try {
    new Docxtemplater(zip, { modules: [iModule], paragraphLoop: true, linebreaks: true, errorLogging: false });
  } catch (e) {
    return { known: [], new: [], errors: syntaxErrors(e, zip) };
  }

  const text = fullText(zip, 'word/document.xml');
  const errors: TemplateError[] = [];
  const seen = new Set<string>();
  const known: KnownTag[] = [];
  const fresh: { key: string }[] = [];

  walk(iModule.getAllStructuredTags() as StructuredTag[], (t) => {
    const key = t.value.trim();
    if (t.module === 'rawxml') {
      errors.push({ code: 'unsupported_tag', message: `Тег {@${key}} не поддерживается`, fragment: fragmentAt(text, -1, `@${key}`), tag: key });
      return;
    }
    if (t.module === 'loop' && !ALLOWED_SECTIONS.has(key)) {
      errors.push({
        code: 'unsupported_section',
        message: `Блоки {#…} поддерживаются только для is_ip, а не для «${key}»`,
        fragment: fragmentAt(text, -1, `#${key}`),
        tag: key,
      });
      return;
    }
    if (!NAME_RE.test(key)) {
      errors.push({
        code: 'invalid_name',
        message: `Недопустимое имя переменной «${key}»: только латинские строчные буквы, цифры и _`,
        fragment: fragmentAt(text, -1, key),
        tag: key,
      });
      return;
    }
    if (seen.has(key)) return;
    seen.add(key);

    const system = getVariable(key);
    if (system) known.push({ key, label: system.label, group: GROUP_LABELS[system.group as VariableGroup], source: 'system' });
    else if (customFields.has(key)) known.push({ key, label: customFields.get(key)!, group: 'Поля фирмы', source: 'custom' });
    else fresh.push({ key });
  });

  return { known, new: fresh, errors };
}
