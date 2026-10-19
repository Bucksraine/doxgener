// Подстановка значений в шаблон (docxtemplater). Незаполненные поля в предпросмотре видны как [Подпись поля].
import { getVariable } from '@doxgener/core';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';

export type RenderValues = Record<string, string | boolean>;

// Невидимые метки поля в предпросмотре: ключзначение (символы из частной зоны Юникода).
// Интерфейс превращает их в подсвечиваемые фрагменты; в скачиваемом файле меток нет.
export const MARK = { start: '', mid: '', end: '' };

// Даты из формы приходят как YYYY-MM-DD — в документ идут как ДД.ММ.ГГГГ:
// и даты словаря, и поля фирмы типа «дата».
function displayValue(value: string | boolean): string | boolean {
  if (typeof value !== 'string') return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : value;
}

// К какому полю формы относится переменная шаблона: вычисляемые — к исходному полю,
// реквизиты исполнителя (настройки фирмы) — ни к какому.
export function formKeyOf(tag: string): string | null {
  const variable = getVariable(tag);
  if (!variable) return tag;
  if (variable.source === 'exec') return null;
  if (variable.source === 'computed') {
    const dep = variable.dependsOn?.[0];
    return dep && getVariable(dep)?.source !== 'exec' ? dep : null;
  }
  return tag;
}

const marked = (key: string | null, text: string) => (key ? `${MARK.start}${key}${MARK.mid}${text}${MARK.end}` : text);

export function renderDocx(
  template: Buffer,
  values: RenderValues,
  options: { labels?: Record<string, string>; markMissing?: boolean; markFields?: boolean } = {},
): Buffer {
  const data = Object.fromEntries(
    Object.entries(values).map(([k, v]) => {
      const shown = displayValue(v);
      return [k, options.markFields && typeof shown === 'string' ? marked(formKeyOf(k), shown) : shown];
    }),
  );

  const doc = new Docxtemplater(new PizZip(template), {
    paragraphLoop: true,
    linebreaks: true,
    errorLogging: false,
    nullGetter(part) {
      if (part.module) return '';
      if (!options.markMissing) return '';
      // Для вычисляемой переменной показываем поле формы, которое нужно заполнить: «[ФИО подписанта]».
      const key = formKeyOf(part.value) ?? part.value;
      const label = `[${options.labels?.[key] ?? getVariable(key)?.label ?? key}]`;
      return options.markFields ? marked(formKeyOf(part.value), label) : label;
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
