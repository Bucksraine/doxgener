// Дата текстом: «18» октября 2026 г.
const MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

// Принимает 'YYYY-MM-DD' (как в форме и в базе) или Date в локальном времени.
export function dateText(date: string | Date): string {
  let y: number, m: number, d: number;
  if (typeof date === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match) throw new Error(`Некорректная дата: ${date}`);
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const check = new Date(y, m - 1, d);
    if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) {
      throw new Error(`Некорректная дата: ${date}`);
    }
  } else {
    if (Number.isNaN(date.getTime())) throw new Error('Некорректная дата');
    [y, m, d] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  }
  return `«${String(d).padStart(2, '0')}» ${MONTHS_GEN[m - 1]} ${y} г.`;
}
