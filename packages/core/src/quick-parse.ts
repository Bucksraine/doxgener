// Быстрый ввод «вставьте что угодно»: раскладывает свободный текст (карточку предприятия, подпись письма,
// реквизиты из старого договора) по полям словаря. Без нейросетей: подписи полей, форматы и контрольные цифры.
// Что не удаётся определить уверенно — возвращается в ambiguous, интерфейс спрашивает «это …?».
import { initials, isKnownPosition } from './decline';
import { validateInn, validateOgrn, type ClientKind } from './validate';

export type QuickParseResult = {
  values: Record<string, string>;
  ambiguous: { value: string; options: string[] }[];
  clientType: ClientKind | null;
};

const ORG_FORMS: Record<string, string> = {
  ООО: 'Общество с ограниченной ответственностью',
  АО: 'Акционерное общество',
  ПАО: 'Публичное акционерное общество',
  ЗАО: 'Закрытое акционерное общество',
  НАО: 'Непубличное акционерное общество',
};

const digitsOf = (s: string) => s.replace(/\D/g, '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Поля с подписью: подпись важнее формата, значение берём как есть (ошибку покажет форма).
const LABELED: { key: string; re: RegExp; clean?: (s: string) => string }[] = [
  { key: 'client_inn', re: /ИНН\s*[:№]?\s*(\d{12}|\d{10})(?!\d)/i },
  { key: 'client_kpp', re: /КПП\s*[:№]?\s*(\d{4}[\dA-Z]{2}\d{3})(?![\dA-Z])/i },
  { key: 'client_ogrn', re: /(?:ОГРНИП|ОГРН|ЕГРИП)\s*[:№]?\s*(\d{15}|\d{13})(?!\d)/i },
  { key: 'client_bik', re: /БИК\s*[:№]?\s*(\d{9})(?!\d)/i },
  {
    key: 'client_account',
    re: /(?:р\/с|р\/сч\.?|р\.\s?с\.|расч[её]тный\s+сч[её]т)\s*[:№]?\s*((?:\d ?){19}\d)(?!\d)/i,
    clean: digitsOf,
  },
  {
    key: 'client_corr_account',
    re: /(?:к\/с|к\/сч\.?|корр?\.?\s*сч[её]т|кор\.?\s*сч\.?)\s*[:№]?\s*((?:\d ?){19}\d)(?!\d)/i,
    clean: digitsOf,
  },
  { key: 'client_okpo', re: /ОКПО\s*[:№]?\s*(\d{8,10})(?!\d)/i },
  { key: 'client_okved', re: /ОКВЭД\s*[:№]?\s*(\d{2}(?:\.\d{1,2}){0,3})/i },
];

export function parseFreeText(input: string): QuickParseResult {
  const values: Record<string, string> = {};
  const ambiguous: QuickParseResult['ambiguous'] = [];
  let rest = input.replace(/ /g, ' ');
  if (!rest.trim()) return { values, ambiguous, clientType: null };

  // Найденное вырезаем из текста, чтобы одно число не попало в два поля.
  const take = (match: RegExpExecArray | null, group = 0) => {
    if (!match) return null;
    rest = rest.replace(match[0], ' '.repeat(match[0].length));
    return match[group]!;
  };
  const put = (key: string, value: string | null | undefined) => {
    if (value && !values[key]) values[key] = value.trim();
  };

  put('client_email', take(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(rest)));

  const phone = take(/(?<!\d)(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)/.exec(rest));
  if (phone) {
    const d = digitsOf(phone).slice(-10);
    put('client_phone', `+7 ${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8)}`);
  }

  for (const { key, re, clean } of LABELED) {
    const value = take(re.exec(rest), 1);
    if (value) put(key, clean ? clean(value) : value);
  }

  // Адрес: после подписи «адрес» или строка, начинающаяся с почтового индекса.
  const address = take(/(?:юр(?:идический)?\.?\s*адрес|адрес)\s*[:—-]?\s*([^\n;]+)/i.exec(rest), 1) ?? take(/(?<!\d)(\d{6},\s*[^\n;]+)/.exec(rest), 1);
  put('client_legal_address', address?.replace(/[\s,.;]+$/, ''));

  // Банк: «в ПАО Сбербанк», «Банк АО «Альфа-Банк»».
  const bank = /(?:(?<![А-Яа-яЁё])в\s+|(?<![А-Яа-яЁё])банк\s*[:—-]?\s*)((?:ПАО|АО|ООО|АКБ|КБ|ФИЛИАЛ)\s+[^\n;,]*?)(?=\s+БИК|\s+к\/с|[,;\n]|$)/i.exec(rest);
  if (bank && /банк/i.test(bank[1]!)) put('client_bank_name', take(bank, 1));

  // ИП с ФИО.
  const ip = take(/(?:(?<![А-Яа-яЁё])ИП|[Ии]ндивидуальный\s+предприниматель)\s+([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+)/.exec(rest), 1);
  if (ip) {
    put('client_signer_name', ip);
    put('client_signer_position', 'Индивидуальный предприниматель');
    put('client_short_name', `ИП ${ip.split(/\s+/)[0]} ${initials(ip).split(' ')[0]}`);
    put('client_full_name', `Индивидуальный предприниматель ${ip}`);
  }

  // Организация: ООО «Ромашка», АО "Вектор", ООО Ромашка.
  const org = /(?<![А-ЯЁA-Z])(ООО|ПАО|ЗАО|НАО|АО)\s*[«"']?\s*([А-ЯЁA-Z0-9][^»"'\n,;]*?)\s*[»"']?(?=[,;\n]|\s+(?:ген|дир|ИНН|КПП|в\s+лице)|$)/.exec(rest);
  if (org) {
    take(org);
    const name = org[2]!.trim();
    put('client_short_name', `${org[1]} «${name}»`);
    put('client_full_name', `${ORG_FORMS[org[1]!]} «${name}»`);
  }

  // Подписант: ФИО с отчеством и должность перед ним («ген. директор Иванов Иван Иванович»).
  const fio = /([А-ЯЁ][а-яё-]+)\s+([А-ЯЁ][а-яё]+)\s+([А-ЯЁ][а-яё]+(?:вич|вна|ична|чна|ич))(?![а-яё])/.exec(rest);
  if (fio && !values.client_signer_name) {
    const before = rest.slice(0, fio.index).split('\n').pop() ?? '';
    const words = before
      .replace(/(?<![А-Яа-яЁё])ген\.\s*/gi, 'генеральный ')
      .replace(/(?<![А-Яа-яЁё])дир\.\s*/gi, 'директор ')
      .replace(/(?<![А-Яа-яЁё])исп\.\s*/gi, 'исполнительный ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    for (let n = Math.min(5, words.length); n >= 1; n--) {
      const phrase = words.slice(-n).join(' ');
      if (isKnownPosition(phrase) && !/[«»",.;:]/.test(phrase)) {
        put('client_signer_position', cap(phrase.toLowerCase()));
        break;
      }
    }
    put('client_signer_name', take(fio));
  }

  // Сумма: «сумма 15000», «абонентская плата 12 500,50», «15 000 ₽».
  const amount =
    take(/(?:сумм[аы]|стоимост[ьи]|абонентская\s+плата|оплата)\s*[:—-]?\s*(\d[\d ]*(?:[.,]\d{1,2})?)/i.exec(rest), 1) ??
    take(/(\d[\d ]*(?:[.,]\d{1,2})?)\s*(?:руб|р\.|₽)/i.exec(rest), 1);
  if (amount) put('doc_amount', amount.replace(/\s/g, '').replace(',', '.'));

  // Числа без подписи: группы до 7 цифр через пробел складываем в 20-значный счёт.
  const tokens = [...rest.matchAll(/\d+/g)].map((m) => ({ s: m[0], at: m.index! }));
  const numbers: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    let acc = tokens[i]!.s;
    let j = i;
    while (acc.length < 20 && tokens[j]!.s.length <= 7 && tokens[j + 1] && tokens[j + 1]!.s.length <= 7) {
      const gap = rest.slice(tokens[j]!.at + tokens[j]!.s.length, tokens[j + 1]!.at);
      if (gap !== ' ') break;
      acc += tokens[j + 1]!.s;
      j++;
    }
    if (acc.length === 20 && j > i) {
      numbers.push(acc);
      i = j;
    } else numbers.push(tokens[i]!.s);
  }
  const kppLike = [...rest.matchAll(/(?<![\dA-Z])\d{4}[\dA-Z]{2}\d{3}(?![\dA-Z])/g)].map((m) => m[0]);

  for (const n of numbers) {
    if (n.length === 20) put(n.startsWith('301') ? 'client_corr_account' : 'client_account', n);
    else if (n.length === 9 && n.startsWith('04')) put('client_bik', n);
    else if ((n.length === 10 || n.length === 12) && !validateInn(n)) put('client_inn', n);
    else if (n.length === 13 && !validateOgrn(n, 'ooo') && !values.client_ogrn) ambiguous.push({ value: n, options: ['client_ogrn'] });
    else if (n.length === 15 && !validateOgrn(n, 'ip') && !values.client_ogrn) ambiguous.push({ value: n, options: ['client_ogrn'] });
  }
  for (const k of kppLike) {
    if (values.client_kpp || k.startsWith('04') || k === values.client_bik) continue;
    if (values.client_inn) put('client_kpp', k);
    else ambiguous.push({ value: k, options: ['client_kpp'] });
  }

  const clientType: ClientKind | null =
    ip || values.client_inn?.length === 12 || values.client_ogrn?.length === 15
      ? 'ip'
      : org || values.client_inn?.length === 10
        ? 'ooo'
        : null;
  return { values, ambiguous, clientType };
}
