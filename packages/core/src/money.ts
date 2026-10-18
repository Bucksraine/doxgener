// Сумма прописью: «150 000 (Сто пятьдесят тысяч) рублей 50 копеек».

const ONES_M = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const TEENS = [
  'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать',
  'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать',
];
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

type Forms = [one: string, few: string, many: string];

// Форма слова для числа: 1 рубль, 2 рубля, 5 рублей.
export function plural(n: number, [one, few, many]: Forms): string {
  const n100 = n % 100;
  const n10 = n % 10;
  if (n100 >= 11 && n100 <= 14) return many;
  if (n10 === 1) return one;
  if (n10 >= 2 && n10 <= 4) return few;
  return many;
}

function triadWords(n: number, feminine: boolean): string[] {
  const words = [HUNDREDS[Math.floor(n / 100)]!];
  const rest = n % 100;
  if (rest >= 10 && rest < 20) words.push(TEENS[rest - 10]!);
  else {
    words.push(TENS[Math.floor(rest / 10)]!);
    words.push((feminine ? ONES_F : ONES_M)[rest % 10]!);
  }
  return words.filter(Boolean);
}

const SCALES: { forms: Forms; feminine: boolean }[] = [
  { forms: ['', '', ''], feminine: false },
  { forms: ['тысяча', 'тысячи', 'тысяч'], feminine: true },
  { forms: ['миллион', 'миллиона', 'миллионов'], feminine: false },
  { forms: ['миллиард', 'миллиарда', 'миллиардов'], feminine: false },
];

// Целое число прописью в мужском роде, без единицы измерения, со строчной буквы.
function integerWords(n: number): string {
  if (n === 0) return 'ноль';
  const parts: string[] = [];
  let scale = 0;
  while (n > 0) {
    const triad = n % 1000;
    if (triad > 0) {
      const s = SCALES[scale];
      if (!s) throw new Error('Слишком большая сумма');
      const words = triadWords(triad, s.feminine);
      if (scale > 0) words.push(plural(triad, s.forms));
      parts.unshift(words.join(' '));
    }
    n = Math.floor(n / 1000);
    scale++;
  }
  return parts.join(' ');
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const RUBLES: Forms = ['рубль', 'рубля', 'рублей'];
const KOPECKS: Forms = ['копейка', 'копейки', 'копеек'];

export function rublesInWords(rubles: number): string {
  return capitalize(`${integerWords(rubles)} ${plural(rubles, RUBLES)}`);
}

// Разбирает 150000.5, "150 000,50", "150000.50" в копейки без ошибок плавающей точки.
export function parseAmount(amount: number | string): number {
  const s = typeof amount === 'number' ? amount.toFixed(2) : amount.replace(/[\s ]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Некорректная сумма: ${amount}`);
  const [int, frac = ''] = s.split('.');
  return Number(int) * 100 + Number(frac.padEnd(2, '0'));
}

const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Формат договоров на абонентскую плату: «15 000 (пятнадцать тысяч) рублей»; копейки — только если они есть.
export function amountRubles(amount: number | string): string {
  const total = parseAmount(amount);
  const rubles = Math.floor(total / 100);
  const kopecks = total % 100;
  const base = `${groupThousands(rubles)} (${integerWords(rubles)}) ${plural(rubles, RUBLES)}`;
  return kopecks ? `${base} ${String(kopecks).padStart(2, '0')} ${plural(kopecks, KOPECKS)}` : base;
}

export function amountInWords(amount: number | string): string {
  const total = parseAmount(amount);
  const rubles = Math.floor(total / 100);
  const kopecks = total % 100;
  return (
    `${groupThousands(rubles)} (${capitalize(integerWords(rubles))}) ${plural(rubles, RUBLES)} ` +
    `${String(kopecks).padStart(2, '0')} ${plural(kopecks, KOPECKS)}`
  );
}
