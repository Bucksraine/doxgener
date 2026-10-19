// Быстрый ввод «вставьте что угодно»: раскладывает свободный текст (карточку предприятия, подпись письма,
// реквизиты из старого договора) по полям словаря. Без нейросетей: подписи полей, форматы и контрольные цифры.
// Что не удаётся определить уверенно — возвращается в ambiguous, интерфейс спрашивает «это …?».
import { isKnownPosition } from './decline';
import { validateInn, validateOgrn, type ClientKind } from './validate';

export type QuickParseResult = {
  values: Record<string, string>;
  ambiguous: { value: string; options: string[] }[];
  clientType: ClientKind | null;
  /** Строки, в которых ничего не узнали, — интерфейс показывает их, чтобы было ясно, что пропущено. */
  unparsed?: string[];
};

// Сокращения, которые капслоком пишутся всегда, — их не превращаем в «Ооо».
const ABBR = new Set(['ООО', 'ОАО', 'ЗАО', 'ПАО', 'НАО', 'АО', 'ИП', 'ИНН', 'КПП', 'ОГРН', 'ОГРНИП', 'ЕГРИП', 'БИК', 'ОКПО', 'ОКВЭД', 'ВТБ', 'РФ', 'КБ', 'АКБ']);

// «ШАРИПОВ ХУСЕЙН» → «Шарипов Хусейн». Длина строки не меняется — позиции совпадают с исходной.
const titleCase = (s: string) => s.replace(/[А-ЯЁ]{2,}/g, (w) => (ABBR.has(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()));

const CITIES = [
  'Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань', 'Нижний Новгород', 'Челябинск', 'Самара', 'Омск',
  'Ростов-на-Дону', 'Уфа', 'Красноярск', 'Воронеж', 'Пермь', 'Волгоград', 'Краснодар', 'Саратов', 'Тюмень', 'Тольятти',
  'Ижевск', 'Барнаул', 'Ульяновск', 'Иркутск', 'Хабаровск', 'Ярославль', 'Владивосток', 'Махачкала', 'Томск', 'Оренбург',
  'Кемерово', 'Новокузнецк', 'Рязань', 'Астрахань', 'Набережные Челны', 'Пенза', 'Липецк', 'Киров', 'Чебоксары', 'Тула',
  'Калининград', 'Курск', 'Сочи', 'Ставрополь', 'Балашиха', 'Химки', 'Подольск', 'Мытищи', 'Королёв', 'Люберцы',
  'Красногорск', 'Одинцово', 'Зеленоград', 'Грозный', 'Нальчик', 'Владикавказ', 'Севастополь', 'Симферополь', 'Тверь',
  'Белгород', 'Брянск', 'Иваново', 'Владимир', 'Смоленск', 'Калуга', 'Архангельск', 'Мурманск', 'Сургут', 'Якутск',
];
const cityKey = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[\s-]+/g, ' ').trim();
const CITY_BY_KEY = new Map(CITIES.map((c) => [cityKey(c), c]));

// Банки пишут как попало: «Т БАНК», «тинькофф», «сбер». Приводим к тому, как банк называется в договорах.
const BANKS: [RegExp, string][] = [
  [/^(т|тинькофф|тинькоф)(банк)?$/, 'АО «ТБанк»'],
  [/^сбер(банк)?(россии)?$/, 'ПАО Сбербанк'],
  [/^альфа(банк)?$/, 'АО «Альфа-Банк»'],
  [/^(банк)?втб$/, 'Банк ВТБ (ПАО)'],
  [/^(банк)?точка$/, 'ООО «Банк Точка»'],
  [/^модуль(банк)?$/, 'АО КБ «Модульбанк»'],
  [/^райффайзен(банк)?$/, 'АО «Райффайзенбанк»'],
  [/^газпромбанк$/, 'АО «Газпромбанк»'],
  [/^(фк)?открытие$/, 'ПАО Банк «ФК Открытие»'],
  [/^совкомбанк$/, 'ПАО «Совкомбанк»'],
  [/^(озон|ozon)банк$/, 'ООО «Озон Банк»'],
];
const bankKey = (s: string) =>
  s.toLowerCase().replace(/ё/g, 'е').replace(/(^|\s)(пао|ао|ооо|акб|кб)(?=\s|$)/g, ' ').replace(/[\s«»"'()-]+/g, '');

// Подписи в начале строки без цифр: что за ними — ФИО, банк, должность или основание полномочий.
const LINE_LABELS: [RegExp, 'name' | 'bank' | 'position' | 'basis'][] = [
  [/^(?:ф\.?\s*и\.?\s*о\.?|фио|подписант|руководитель|представитель)(?![А-Яа-яЁё])\s*[:—-]?\s*/i, 'name'],
  [/^(?:наименование\s+банка|банк)(?![А-Яа-яЁё])\s*[:—-]?\s*/i, 'bank'],
  [/^должность(?![А-Яа-яЁё])\s*[:—-]?\s*/i, 'position'],
  [/^(?:действует\s+на\s+основании|на\s+основании|основание)(?![А-Яа-яЁё])\s*[:—-]?\s*/i, 'basis'],
];

// Фамилия по окончанию — чтобы строку из двух слов без отчества уверенно считать ФИО.
const SURNAME = /(ов|ев|ёв|ин|ын|ский|цкий|ской|ова|ева|ина|ына|ская|цкая|енко|ко|ук|юк|ян|янц|дзе|швили|ых|их|ец|ман|сон)$/i;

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

  // Имена ищем по копии с нормальным регистром: «ШАРИПОВ ХУСЕЙН» тоже ФИО. Вырезаем то же место из исходника.
  const takeTitled = (match: RegExpExecArray | null, group = 0) => {
    if (!match) return null;
    rest = rest.slice(0, match.index) + ' '.repeat(match[0].length) + rest.slice(match.index + match[0].length);
    return match[group]!;
  };

  // ИП с ФИО (отчества может не быть).
  const ip = takeTitled(
    /(?:(?<![А-Яа-яЁё])ИП|[Ии]ндивидуальный\s+[Пп]редприниматель)\s+([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+(?:\s+[А-ЯЁ][а-яё-]+)?)(?![А-Яа-яЁё])/.exec(titleCase(rest)),
    1,
  );
  if (ip) {
    const [last, ...names] = ip.split(/\s+/);
    put('client_signer_name', ip);
    put('client_signer_position', 'Индивидуальный предприниматель');
    put('client_short_name', `ИП ${last} ${names.map((n) => `${n[0]}.`).join('')}`);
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
  const fio = /([А-ЯЁ][а-яё-]+)\s+([А-ЯЁ][а-яё]+)\s+([А-ЯЁ][а-яё]+(?:вич|вна|ична|чна|ич))(?![а-яё])/.exec(titleCase(rest));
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
    put('client_signer_name', takeTitled(fio));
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

  // Строки без подписей: город, банк, должность, ФИО. Порядок и регистр любые («МОСКВА», «Т БАНК»).
  const unparsed: string[] = [];
  for (const raw of rest.split('\n')) {
    const line = raw.replace(/^[\s,.;:—-]+|[\s,.;:—-]+$/g, '').replace(/\s+/g, ' ');
    if (!/[А-Яа-яЁё]{2}/.test(line)) continue;
    if (/\d/.test(line)) {
      unparsed.push(line);
      continue;
    }
    // Подпись в начале строки («фио Шарипов Хусейн», «банк: Т Банк») говорит, что за ней, — верим ей.
    let label: (typeof LINE_LABELS)[number][1] | null = null;
    let body = line;
    for (const [re, kind] of LINE_LABELS) {
      const m = re.exec(line);
      if (m && m[0].length < line.length) {
        label = kind;
        body = line.slice(m[0].length).trim();
        break;
      }
    }
    if (label === 'basis' || /^(?:на основании\s+)?устав[а-яё]*$/i.test(line)) {
      put('client_signer_basis', /^устав/i.test(body) ? 'Устава' : cap(body));
      continue;
    }
    if (label === 'position') {
      put('client_signer_position', cap(body.toLowerCase()));
      continue;
    }
    if (label === 'bank') {
      put('client_bank_name', BANKS.find(([re]) => re.test(bankKey(body)))?.[1] ?? titleCase(body));
      continue;
    }

    // Строчные слова — с заглавной: «шарипов хусейн» → «Шарипов Хусейн».
    const titled = titleCase(body)
      .split(' ')
      .map((w) => (/^[а-яё]/.test(w) ? cap(w) : w))
      .join(' ');
    if (label === 'name') {
      put('client_signer_name', titled);
      continue;
    }

    const cityMatch = /^(?:г\.?|город)\s*([А-ЯЁа-яё][А-Яа-яЁё -]+)$/i.exec(titled);
    const city = CITY_BY_KEY.get(cityKey(cityMatch ? cityMatch[1]! : line)) ?? (cityMatch ? cap(cityMatch[1]!.trim()) : null);
    if (city && !values.doc_city) {
      put('doc_city', city);
      continue;
    }

    const bk = bankKey(line);
    const bank = BANKS.find(([re]) => re.test(bk))?.[1] ?? (/банк/i.test(line) ? titled : null);
    if (bank && !values.client_bank_name) {
      put('client_bank_name', bank);
      continue;
    }

    // «Генеральный директор Шарипов Хусейн» / «Директор» / «Шарипов Хусейн».
    const words = titled.split(' ');
    let position = '';
    for (let n = Math.min(4, words.length); n >= 1; n--) {
      const phrase = words.slice(0, n).join(' ');
      if (isKnownPosition(phrase)) {
        position = cap(phrase.toLowerCase());
        words.splice(0, n);
        break;
      }
    }
    const isName =
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => /^[А-ЯЁ][а-яё]+(?:-[А-ЯЁ]?[а-яё]+)?$/.test(w) || /^(оглы|кызы|улы|уулу|гызы)$/i.test(w)) &&
      (position !== '' || words.length === 3 || SURNAME.test(words[0]!) || SURNAME.test(words[1]!));
    if (position && !values.client_signer_position) put('client_signer_position', position);
    if (isName && !values.client_signer_name) {
      // «Хусейн Шарипов» → фамилия вперёд, как в договорах.
      const ordered = words.length === 2 && !SURNAME.test(words[0]!) && SURNAME.test(words[1]!) ? [words[1]!, words[0]!] : words;
      put('client_signer_name', ordered.join(' '));
      continue;
    }
    if (position && !words.length) continue;
    unparsed.push(line);
  }

  const clientType: ClientKind | null =
    ip || values.client_inn?.length === 12 || values.client_ogrn?.length === 15
      ? 'ip'
      : org || values.client_inn?.length === 10
        ? 'ooo'
        : null;
  return unparsed.length ? { values, ambiguous, clientType, unparsed } : { values, ambiguous, clientType };
}
