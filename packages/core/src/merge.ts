// Слияние трёх источников значения поля (раздел 7 ТЗ): manual > client_db > dadata.
export type FieldSource = 'manual' | 'client_db' | 'dadata';
export type FieldValue = string | null | undefined;
export type SourceValues = Partial<Record<FieldSource, Record<string, FieldValue>>>;

export type Merged = {
  values: Record<string, string>;
  sources: Record<string, FieldSource>;
};

// Порядок — от главного к второстепенному.
export const SOURCE_PRIORITY: readonly FieldSource[] = ['manual', 'client_db', 'dadata'];

// Пустая строка, пробелы и null считаются «не введено» — не перекрывают нижние источники.
const isFilled = (x: FieldValue): x is string => typeof x === 'string' && x.trim() !== '';

export function mergeSources(input: SourceValues): Merged {
  const values: Record<string, string> = {};
  const sources: Record<string, FieldSource> = {};
  for (const source of SOURCE_PRIORITY) {
    for (const [key, value] of Object.entries(input[source] ?? {})) {
      if (key in values || !isFilled(value)) continue;
      values[key] = value;
      sources[key] = source;
    }
  }
  return { values, sources };
}
