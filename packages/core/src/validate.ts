// Проверки реквизитов (раздел 7 ТЗ). Каждая функция возвращает текст ошибки или null.
export type ClientKind = 'ooo' | 'ip';

const digits = (s: string) => [...s].map(Number);
const onlyDigits = (s: string, len: number) => new RegExp(`^\\d{${len}}$`).test(s);

function innCheckDigit(value: string, weights: number[]): number {
  const sum = digits(value).reduce((acc, d, i) => acc + d * (weights[i] ?? 0), 0);
  return (sum % 11) % 10;
}

const W10 = [2, 4, 10, 3, 5, 9, 4, 6, 8];
const W11 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
const W12 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];

export function validateInn(value: string, kind?: ClientKind): string | null {
  const v = value.trim();
  if (kind === 'ooo' && !onlyDigits(v, 10)) return 'ИНН организации — 10 цифр';
  if (kind === 'ip' && !onlyDigits(v, 12)) return 'ИНН ИП — 12 цифр';
  if (!kind && !onlyDigits(v, 10) && !onlyDigits(v, 12)) return 'ИНН — 10 или 12 цифр';

  const d = digits(v);
  if (v.length === 10) {
    if (innCheckDigit(v, W10) !== d[9]) return 'Неверный контрольный разряд ИНН';
  } else if (innCheckDigit(v, W11) !== d[10] || innCheckDigit(v, W12) !== d[11]) {
    return 'Неверный контрольный разряд ИНН';
  }
  return null;
}

export function validateKpp(value: string): string | null {
  // ТЗ: 9 символов. Формат ФНС: 4 цифры, 2 цифры или заглавные латинские буквы, 3 цифры.
  return /^\d{4}[\dA-Z]{2}\d{3}$/.test(value.trim()) ? null : 'КПП — 9 символов';
}

export function validateOgrn(value: string, kind: ClientKind): string | null {
  const v = value.trim();
  const len = kind === 'ooo' ? 13 : 15;
  if (!onlyDigits(v, len)) return kind === 'ooo' ? 'ОГРН — 13 цифр' : 'ОГРНИП — 15 цифр';
  const body = BigInt(v.slice(0, -1));
  const check = Number(body % BigInt(len === 13 ? 11 : 13)) % 10;
  return check === Number(v.at(-1)) ? null : 'Неверный контрольный разряд ОГРН';
}

export function validateBik(value: string): string | null {
  return onlyDigits(value.trim(), 9) ? null : 'БИК — 9 цифр';
}

// Контрольный ключ счёта по методике ЦБ: 3 цифры от БИК + 20 цифр счёта, веса 7-1-3.
function accountKeyOk(prefix3: string, account: string): boolean {
  const w = [7, 1, 3];
  const sum = digits(prefix3 + account).reduce((acc, d, i) => acc + ((d * w[i % 3]!) % 10), 0);
  return sum % 10 === 0;
}

export function validateAccount(account: string, bik: string): string | null {
  const a = account.trim();
  if (!onlyDigits(a, 20)) return 'Расчётный счёт — 20 цифр';
  if (validateBik(bik)) return 'Для проверки счёта нужен корректный БИК';
  return accountKeyOk(bik.trim().slice(-3), a) ? null : 'Счёт не сходится с БИК (контрольный ключ)';
}

export function validateCorrAccount(account: string, bik: string): string | null {
  const a = account.trim();
  if (!onlyDigits(a, 20)) return 'Корсчёт — 20 цифр';
  if (!a.startsWith('301')) return 'Корсчёт начинается с 301';
  if (validateBik(bik)) return 'Для проверки корсчёта нужен корректный БИК';
  return accountKeyOk('0' + bik.trim().slice(4, 6), a) ? null : 'Корсчёт не сходится с БИК (контрольный ключ)';
}
