// Склонение подписанта: ФИО — через petrovich, должность — по своему словарю.
/// <reference path="./petrovich.d.ts" />
import petrovich from 'petrovich';

const splitWords = (s: string) => s.trim().split(/\s+/).filter(Boolean);

// «Иванов Иван Иванович» → «Иванова Ивана Ивановича». Без отчества пол не определить — вернём как есть.
export function nameGenitive(fullName: string): string {
  const [last, first, middle, ...rest] = splitWords(fullName);
  if (!last || !first || !middle || rest.length) return fullName;
  const gender = petrovich.detect_gender(middle);
  if (gender === 'androgynous') return fullName;
  const r = petrovich({ last, first, middle, gender }, 'genitive');
  return `${r.last} ${r.first} ${r.middle}`;
}

// Существительные — главные слова должности. Незнакомое главное слово → должность не склоняем.
const NOUNS: Record<string, string> = {
  директор: 'директора',
  предприниматель: 'предпринимателя',
  председатель: 'председателя',
  президент: 'президента',
  руководитель: 'руководителя',
  управляющий: 'управляющего',
  заведующий: 'заведующего',
  начальник: 'начальника',
  глава: 'главы',
  ректор: 'ректора',
  партнёр: 'партнёра',
  партнер: 'партнера',
  бухгалтер: 'бухгалтера',
  представитель: 'представителя',
  менеджер: 'менеджера',
};

// Прилагательные перед главным словом: генеральный → генерального, исполняющий → исполняющего.
function adjectiveGenitive(word: string): string | null {
  const m = /^(.+?)(ый|ий|ой)$/.exec(word);
  if (!m) return null;
  const stem = m[1]!;
  // -ий: после г/к/х → -ого (высокий → высокого), иначе → -его (исполняющий → исполняющего).
  const ending = m[2] === 'ий' && !/[гкх]$/.test(stem) ? 'его' : 'ого';
  return stem + ending;
}

const keepCase = (src: string, out: string) =>
  src.charAt(0) === src.charAt(0).toUpperCase() ? out.charAt(0).toUpperCase() + out.slice(1) : out;

// «Генеральный директор по развитию» → «Генерального директора по развитию».
export function positionGenitive(position: string): string {
  const words = position.trim().split(/\s+/);
  if (!position.trim()) return position;
  const headIdx = words.findIndex((w) => NOUNS[w.toLowerCase()]);
  if (headIdx < 0) return position;

  const out = [...words];
  for (let i = 0; i < headIdx; i++) {
    const g = adjectiveGenitive(words[i]!.toLowerCase());
    if (!g) return position;
    out[i] = keepCase(words[i]!, g);
  }
  const head = words[headIdx]!;
  out[headIdx] = keepCase(head, NOUNS[head.toLowerCase()]!);
  return out.join(' ');
}

const POSITION_HEADS = Object.keys(NOUNS);

// «Генеральный директор Иванов Иван Иванович» → «Генерального директора Иванова Ивана Ивановича».
export function signerGenitive(positionAndName: string): string {
  const words = splitWords(positionAndName);
  const headIdx = words.findIndex((w) => POSITION_HEADS.includes(w.toLowerCase()));
  if (headIdx < 0) return nameGenitive(positionAndName);
  const position = words.slice(0, headIdx + 1).join(' ');
  const name = words.slice(headIdx + 1).join(' ');
  return [positionGenitive(position), nameGenitive(name)].filter(Boolean).join(' ');
}

// «Иванов Иван Иванович» → «И.И. Иванов».
export function initials(fullName: string): string {
  const [last, ...names] = splitWords(fullName);
  if (!last) return '';
  const letters = names.map((n) => `${n.charAt(0).toUpperCase()}.`).join('');
  return letters ? `${letters} ${last}` : last;
}
