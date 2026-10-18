import { getVariable, type ClientKind } from '@doxgener/core';
import { CellsInput, requisiteSpec, requisiteStatus } from './CellsInput';
import { inputClass } from '../ui';

// quick — распознано быстрым вводом (на сервер уходит как manual).
export type FieldSource = 'manual' | 'dadata' | 'client_db' | 'quick';

const SOURCE_LABEL: Record<FieldSource, string> = { manual: 'вручную', dadata: 'из DaData', client_db: 'из базы', quick: 'распознано' };

// Тип поля: из словаря или из настроек переменной фирмы.
export function fieldType(key: string, customTypes: Record<string, string>): string {
  return getVariable(key)?.type ?? customTypes[key] ?? 'text';
}

export function DocField({
  fieldKey,
  label,
  required,
  value,
  source,
  clientType,
  values,
  error,
  type,
  onChange,
  onBlur,
  flash,
}: {
  fieldKey: string;
  label: string;
  required: boolean;
  value: string;
  source?: FieldSource;
  clientType: ClientKind;
  values: Record<string, string>;
  error?: string;
  type: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  // Поле только что заполнено быстрым вводом — на секунду подсвечиваем.
  flash?: boolean;
}) {
  const spec = requisiteSpec(fieldKey, clientType);
  const status = spec ? requisiteStatus(fieldKey, value, clientType, values) : null;
  const empty = !value.trim();
  const id = `f-${fieldKey}`;

  return (
    <div className={`mb-4 rounded-lg ${flash ? 'animate-fill' : ''}`} data-field={fieldKey}>
      <label htmlFor={id} className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink">
        {label}
        {required && empty && <span className="text-xs font-normal text-faint">обязательно</span>}
        {!empty && source && (
          <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">{SOURCE_LABEL[source]}</span>
        )}
      </label>
      {spec ? (
        <CellsInput id={id} spec={spec} value={value} onChange={onChange} onBlur={onBlur} invalid={!!error || status?.ok === false} />
      ) : (
        <input
          id={id}
          type={type === 'date' ? 'date' : 'text'}
          inputMode={type === 'money' || type === 'number' ? 'decimal' : undefined}
          className={`${inputClass} ${error ? 'border-danger/60' : required && empty ? 'border-brand-200' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
      )}
      {error ? (
        <div className="mt-1 text-sm text-danger">{error}</div>
      ) : status ? (
        <div className={`mt-1.5 text-sm ${status.ok ? 'text-ok' : 'text-danger'}`}>
          {status.ok ? '✓ ' : ''}
          {status.text}
        </div>
      ) : null}
    </div>
  );
}
