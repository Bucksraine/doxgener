import { inputClass } from '../../ui';

export type NewFieldType = 'text' | 'number' | 'date' | 'money';
export type NewFields = Record<string, { label: string; type: NewFieldType }>;

const TYPE_LABELS: Record<NewFieldType, string> = { text: 'Текст', number: 'Число', date: 'Дата', money: 'Сумма' };

// Догадка по имени поля: {srok_dney} → «Срок дней», тип по словам в имени. Подпись всё равно можно поправить.
export function guessNewField(key: string): { label: string; type: NewFieldType } {
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, '$1 $2').trim().toLowerCase();
  const type: NewFieldType = /date|дата|data/.test(words)
    ? 'date'
    : /sum|amount|price|сумм|стоим|цена|summa|stoim/.test(words)
      ? 'money'
      : /count|qty|kol|число|количеств|srok|days|dney/.test(words)
        ? 'number'
        : 'text';
  // Латиницей подпись не угадать — оставляем пустой, чтобы человек написал по-русски.
  const label = /[а-яё]/.test(words) ? words[0]!.toUpperCase() + words.slice(1) : '';
  return { label, type };
}

// Новые поля фирмы: подпись в форме и тип. Сохраняются как поля организации и пригодятся в других шаблонах.
export function NewFieldsEditor({ fields, onChange }: { fields: NewFields; onChange: (f: NewFields) => void }) {
  const keys = Object.keys(fields);
  if (!keys.length) return null;
  const set = (key: string, patch: Partial<NewFields[string]>) => onChange({ ...fields, [key]: { ...fields[key]!, ...patch } });
  return (
    <div className="rounded-xl border border-line bg-card">
      <div className="border-b border-line px-4 py-3">
        <h3 className="text-[15px] font-medium">Новые поля — как их назвать в форме?</h3>
        <p className="mt-0.5 text-sm text-muted">Их нет среди стандартных. Подпись увидит сотрудник, когда будет заполнять договор.</p>
      </div>
      <div className="divide-y divide-line">
        {keys.map((key) => {
          const f = fields[key]!;
          return (
            <div key={key} className="grid grid-cols-1 items-center gap-2 px-4 py-3 md:grid-cols-[170px_1fr_auto] md:gap-3">
              <code className="truncate font-mono text-[13px] text-muted" title={`{${key}}`}>{`{${key}}`}</code>
              <input
                className={`${inputClass} ${f.label.trim() ? '' : 'border-brand-200 bg-brand-50/40'}`}
                placeholder="Например: Срок оказания услуг"
                value={f.label}
                onChange={(e) => set(key, { label: e.target.value })}
              />
              <div className="flex rounded-lg border border-line bg-canvas p-0.5">
                {(Object.keys(TYPE_LABELS) as NewFieldType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => set(key, { type: t })}
                    className={`rounded-md px-2.5 py-1 text-[13px] transition ${f.type === t ? 'bg-card font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
                  >
                    {TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
