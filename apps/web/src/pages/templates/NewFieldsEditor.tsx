import { inputClass } from '../../ui';

export type NewFieldType = 'text' | 'number' | 'date' | 'money';
export type NewFields = Record<string, { label: string; type: NewFieldType }>;

const TYPE_LABELS: Record<NewFieldType, string> = { text: 'Текст', number: 'Число', date: 'Дата', money: 'Деньги' };

// Новые переменные фирмы: подпись и тип. Сохраняются как поля организации.
export function NewFieldsEditor({ fields, onChange }: { fields: NewFields; onChange: (f: NewFields) => void }) {
  const keys = Object.keys(fields);
  if (!keys.length) return null;
  return (
    <div className="mb-6 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <h3 className="mb-3 font-medium">Новые переменные ({keys.length}) — задайте подписи</h3>
      {keys.map((key) => (
        <div key={key} className="mb-2 grid grid-cols-1 items-center gap-2 md:grid-cols-[180px_1fr_140px]">
          <code className="text-sm">{`{${key}}`}</code>
          <input
            className={inputClass}
            placeholder="Подпись в форме"
            value={fields[key]!.label}
            onChange={(e) => onChange({ ...fields, [key]: { ...fields[key]!, label: e.target.value } })}
          />
          <select
            className={inputClass}
            value={fields[key]!.type}
            onChange={(e) => onChange({ ...fields, [key]: { ...fields[key]!, type: e.target.value as NewFieldType } })}
          >
            {Object.entries(TYPE_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}
