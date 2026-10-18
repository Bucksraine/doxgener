// Нормализация для поиска: нижний регистр, ё → е, одиночные пробелы, без кавычек-ёлочек.
export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clientSearchText(data: Record<string, string | undefined>): string {
  return normalizeSearch(
    [data.client_short_name, data.client_full_name, data.client_inn].filter(Boolean).join(' '),
  );
}
