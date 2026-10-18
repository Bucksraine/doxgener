// Подстановка значений в шаблон (docxtemplater). Незаполненные поля в предпросмотре видны как [Подпись поля].
import { getVariable } from '@doxgener/core';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';

export type RenderValues = Record<string, string | boolean>;

// Даты из формы приходят как YYYY-MM-DD — в документ идут как ДД.ММ.ГГГГ.
function displayValue(key: string, value: string | boolean, dateKeys: Set<string>): string | boolean {
  if (typeof value !== 'string' || !dateKeys.has(key)) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : value;
}

export function renderDocx(
  template: Buffer,
  values: RenderValues,
  options: { labels?: Record<string, string>; dateKeys?: string[]; markMissing?: boolean } = {},
): Buffer {
  const dateKeys = new Set([
    ...(options.dateKeys ?? []),
    ...['doc_date', 'base_contract_date', 'client_passport_date'],
  ]);
  const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, displayValue(k, v, dateKeys)]));

  const doc = new Docxtemplater(new PizZip(template), {
    paragraphLoop: true,
    linebreaks: true,
    errorLogging: false,
    nullGetter(part) {
      if (part.module) return '';
      if (!options.markMissing) return '';
      // Для вычисляемой переменной показываем поле формы, которое нужно заполнить: «[ФИО подписанта]».
      const variable = getVariable(part.value);
      const key = variable?.dependsOn?.[0] ?? part.value;
      return `[${options.labels?.[key] ?? getVariable(key)?.label ?? key}]`;
    },
  });
  doc.render(data);
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
}

// Текст документа без разметки — для тестов и сравнения перевыпуска.
export function docxText(buffer: Buffer): string {
  const xml = new PizZip(buffer).file('word/document.xml')?.asText() ?? '';
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
}
