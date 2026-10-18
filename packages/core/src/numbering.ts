// Автономер документа по маске организации (F-14): {YYYY}/{N} → 2026/15.
// Маркеры: {YYYY} год, {YY} две цифры года, {MM} месяц, {DD} день, {N} счётчик, {NNN} счётчик с нулями до 3 знаков.

export function formatDocNumber(mask: string, counter: number, date: Date): string {
  const pad = (n: number, len: number) => String(n).padStart(len, '0');
  return mask
    .replace(/\{YYYY\}/g, String(date.getFullYear()))
    .replace(/\{YY\}/g, pad(date.getFullYear() % 100, 2))
    .replace(/\{MM\}/g, pad(date.getMonth() + 1, 2))
    .replace(/\{DD\}/g, pad(date.getDate(), 2))
    .replace(/\{(N+)\}/g, (_, n: string) => pad(counter, n.length));
}

export function validateNumberingMask(mask: string): string | null {
  if (!mask.trim()) return 'Маска не может быть пустой';
  if (!/\{N+\}/.test(mask)) return 'В маске нужен счётчик {N}';
  const unknown = [...mask.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]!).filter((t) => !/^(YYYY|YY|MM|DD|N+)$/.test(t));
  return unknown.length ? `Неизвестный маркер: {${unknown[0]}}` : null;
}

// Счётчик сбрасывается каждый год: если последний номер выдан в прошлом году — начинаем с 1.
export function counterFor(nextNumber: number, numberingYear: number | null, date: Date): number {
  return numberingYear === date.getFullYear() ? nextNumber : 1;
}
