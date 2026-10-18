// Склонение подписанта: ФИО — через petrovich, должность — по своему словарю, род — по отчеству.
/// <reference path="./petrovich.d.ts" />
import petrovich from 'petrovich';

export type GCase = 'genitive' | 'dative' | 'instrumental' | 'accusative';
export type Gender = 'male' | 'female';

const splitWords = (s: string) => s.trim().split(/\s+/).filter(Boolean);

// Пол по отчеству: -ич / -на, тюркские «оглы» / «кызы». Не определить — null.
export function genderOf(fullName: string): Gender | null {
  const words = splitWords(fullName).map((w) => w.toLowerCase());
  const last = words.at(-1) ?? '';
  if (words.length >= 4 && ['оглы', 'улы', 'уулу'].includes(last)) return 'male';
  if (words.length >= 4 && ['кызы', 'гызы'].includes(last)) return 'female';
  const middle = words[2];
  if (!middle || words.length !== 3) return null;
  if (middle.endsWith('ич')) return 'male';
  if (middle.endsWith('на')) return 'female';
  const g = petrovich.detect_gender(middle);
  return g === 'androgynous' ? null : g;
}

// «Иванов Иван Иванович» в нужном падеже. Без отчества пол не определить — вернём как есть.
export function declineName(fullName: string, gcase: GCase): string {
  const [last, first, middle, ...rest] = splitWords(fullName);
  const gender = genderOf(fullName);
  if (!last || !first || !middle || rest.length || !gender) return fullName;
  const r = petrovich({ last, first, middle, gender }, gcase);
  return `${r.last} ${r.first} ${r.middle}`;
}

export const nameGenitive = (fullName: string) => declineName(fullName, 'genitive');

// Типы склонения существительных-должностей.
type NounType = 'hard' | 'soft' | 'adj' | 'fem_a';
const NOUNS: Record<string, NounType> = {
  директор: 'hard',
  президент: 'hard',
  начальник: 'hard',
  ректор: 'hard',
  партнёр: 'hard',
  партнер: 'hard',
  бухгалтер: 'hard',
  менеджер: 'hard',
  администратор: 'hard',
  представитель: 'soft',
  предприниматель: 'soft',
  председатель: 'soft',
  руководитель: 'soft',
  управляющий: 'adj',
  заведующий: 'adj',
  исполняющий: 'adj',
  глава: 'fem_a',
};

const NOUN_ENDINGS: Record<Exclude<NounType, 'adj'>, Record<GCase, string>> = {
  hard: { genitive: 'а', dative: 'у', instrumental: 'ом', accusative: 'а' },
  soft: { genitive: 'я', dative: 'ю', instrumental: 'ем', accusative: 'я' },
  fem_a: { genitive: 'ы', dative: 'е', instrumental: 'ой', accusative: 'у' },
};

function nounCase(word: string, type: Exclude<NounType, 'adj'>, gcase: GCase): string {
  const stem = type === 'hard' ? word : word.slice(0, -1);
  return stem + NOUN_ENDINGS[type][gcase];
}

// Прилагательное мужского рода (и субстантивированное: «управляющий») в нужном падеже.
// Одушевлённое, поэтому винительный = родительный.
function adjectiveCase(word: string, gcase: GCase): string | null {
  const m = /^(.+?)(ый|ий|ой)$/.exec(word);
  if (!m) return null;
  const stem = m[1]!;
  const soft = m[2] === 'ий' && !/[гкх]$/.test(stem);
  const ending = {
    genitive: soft ? 'его' : 'ого',
    accusative: soft ? 'его' : 'ого',
    dative: soft ? 'ему' : 'ому',
    instrumental: m[2] === 'ий' ? 'им' : 'ым',
  }[gcase];
  return stem + ending;
}

const isAdjective = (w: string) => /(ый|ий|ой)$/.test(w);
// Наречия и тире внутри должности не склоняются и не обрывают её:
// «Временно исполняющий обязанности», «Управляющий — индивидуальный предприниматель».
const ADVERBS = new Set(['временно', '-', '–', '—']);
const keepCase = (src: string, out: string) =>
  src.charAt(0) === src.charAt(0).toUpperCase() ? out.charAt(0).toUpperCase() + out.slice(1) : out;

// Склоняемая часть должности — первые слова до предлога или зависимого слова («по развитию», «правления»).
// Главное слово — последнее известное существительное в этой части.
function parsePosition(position: string) {
  const words = position.trim().split(/\s+/).filter(Boolean);
  let end = 0;
  while (end < words.length) {
    const w = words[end]!.toLowerCase();
    if (!(w in NOUNS) && !isAdjective(w) && !ADVERBS.has(w)) break;
    end++;
  }
  let head = -1;
  for (let i = 0; i < end; i++) if (words[i]!.toLowerCase() in NOUNS) head = i;
  return { words, end, head };
}

export const isKnownPosition = (position: string) => parsePosition(position).head >= 0;

// «Генеральный директор по развитию» → «Генеральному директору по развитию». Незнакомая — без изменений.
export function declinePosition(position: string, gcase: GCase): string {
  const { words, end, head } = parsePosition(position);
  if (head < 0) return position;
  const out = [...words];
  for (let i = 0; i < end; i++) {
    const w = words[i]!.toLowerCase();
    if (ADVERBS.has(w)) continue;
    const type = NOUNS[w];
    const declined = i === head && type && type !== 'adj' ? nounCase(w, type, gcase) : adjectiveCase(w, gcase);
    if (!declined) return position;
    out[i] = keepCase(words[i]!, declined);
  }
  return out.join(' ');
}

export const positionGenitive = (position: string) => declinePosition(position, 'genitive');

// «Генеральный директор Иванов Иван Иванович» → «Генерального директора Иванова Ивана Ивановича».
export function signerGenitive(positionAndName: string): string {
  const words = splitWords(positionAndName);
  const { head } = parsePosition(positionAndName);
  if (head < 0) return nameGenitive(positionAndName);
  const position = words.slice(0, head + 1).join(' ');
  const name = words.slice(head + 1).join(' ');
  return [positionGenitive(position), nameGenitive(name)].filter(Boolean).join(' ');
}

// «в лице …, действующего на основании Устава» / «ИП Петрова А.С., действующая на основании…».
// Пол не определить — мужской род, как принято в договорах.
export function actingWord(signerName: string, form: 'genitive' | 'nominative'): string {
  const female = genderOf(signerName) === 'female';
  if (form === 'genitive') return female ? 'действующей' : 'действующего';
  return female ? 'действующая' : 'действующий';
}

// «ООО «Ромашка», именуемое в дальнейшем…» / «ИП Петрова А.С., именуемая в дальнейшем…».
export function namedWord(clientType: 'ooo' | 'ip', signerName: string): string {
  if (clientType === 'ooo') return 'именуемое';
  return genderOf(signerName) === 'female' ? 'именуемая' : 'именуемый';
}

// «Иванов Иван Иванович» → «И.И. Иванов».
export function initials(fullName: string): string {
  const [last, ...names] = splitWords(fullName);
  if (!last) return '';
  const letters = names.map((n) => `${n.charAt(0).toUpperCase()}.`).join('');
  return letters ? `${letters} ${last}` : last;
}

// «Иванов Иван Иванович» → «Иванов И.И.» — для подписи под договором.
export function surnameInitials(fullName: string): string {
  const [last, ...names] = splitWords(fullName);
  if (!last) return '';
  const letters = names.map((n) => `${n.charAt(0).toUpperCase()}.`).join('');
  return letters ? `${last} ${letters}` : last;
}
