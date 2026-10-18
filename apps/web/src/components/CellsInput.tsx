import {
  validateAccount,
  validateBik,
  validateCorrAccount,
  validateInn,
  validateKpp,
  validateOgrn,
  type ClientKind,
} from '@doxgener/core';
import { useRef, useState } from 'react';

// Реквизиты по клеточкам, как в бланках ФНС (docs/BRAND.md). Внутри — одно настоящее поле ввода,
// поэтому вставка из буфера, стирание и стрелки работают как обычно.

type Spec = { length: number; groups?: number[]; letters?: boolean };

export function requisiteSpec(key: string, clientType: ClientKind): Spec | null {
  switch (key) {
    case 'client_inn':
      return { length: clientType === 'ip' ? 12 : 10 };
    case 'client_kpp':
      return { length: 9, groups: [4, 2, 3], letters: true };
    case 'client_ogrn':
      return { length: clientType === 'ip' ? 15 : 13 };
    case 'client_bik':
      return { length: 9 };
    case 'client_account':
    case 'client_corr_account':
      return { length: 20, groups: [5, 3, 1, 4, 7] };
    default:
      return null;
  }
}

// Проверка по мере ввода: null — ещё рано судить, ok — всё сошлось, иначе текст ошибки.
export function requisiteStatus(
  key: string,
  value: string,
  clientType: ClientKind,
  values: Record<string, string>,
): { ok: boolean; text: string } | null {
  const spec = requisiteSpec(key, clientType);
  if (!spec || value.length < spec.length) return null;
  const bik = values.client_bik ?? '';
  const checks: Record<string, () => string | null> = {
    client_inn: () => validateInn(value, clientType),
    client_kpp: () => validateKpp(value),
    client_ogrn: () => validateOgrn(value, clientType),
    client_bik: () => validateBik(value),
    client_account: () => validateAccount(value, bik),
    client_corr_account: () => validateCorrAccount(value, bik),
  };
  const error = checks[key]?.();
  if (error) return { ok: false, text: error };
  const okText: Record<string, string> = {
    client_inn: 'Контрольная цифра сошлась',
    client_ogrn: 'Контрольная цифра сошлась',
    client_account: 'Ключ сходится с БИК',
    client_corr_account: 'Ключ сходится с БИК',
  };
  return { ok: true, text: okText[key] ?? 'Формат верный' };
}

export function CellsInput({
  spec,
  value,
  onChange,
  onBlur,
  invalid,
  id,
}: {
  spec: Spec;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
  id?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [caret, setCaret] = useState(0);
  const clean = (s: string) => (spec.letters ? s.toUpperCase().replace(/[^0-9A-Z]/g, '') : s.replace(/\D/g, '')).slice(0, spec.length);

  const groups = spec.groups ?? [spec.length];
  let index = 0;
  const syncCaret = () => setCaret(input.current?.selectionStart ?? value.length);
  const small = spec.length > 13;

  return (
    <div
      className="relative inline-flex cursor-text flex-wrap gap-y-1.5"
      onClick={() => input.current?.focus()}
    >
      {groups.map((size, g) => (
        <div key={g} className={`flex gap-1 ${g < groups.length - 1 ? 'mr-2.5' : ''}`}>
          {Array.from({ length: size }, () => {
            const i = index++;
            const active = focused && (i === Math.min(caret, spec.length - 1));
            return (
              <div
                key={i}
                className={`flex items-center justify-center rounded-md border bg-card font-mono tabular-nums transition ${
                  small ? 'h-9 w-[22px] text-[15px]' : 'h-10 w-[26px] text-base'
                } ${
                  invalid
                    ? 'border-danger/30'
                    : active
                      ? 'border-brand-600 shadow-[0_0_0_3px] shadow-brand-100'
                      : value[i]
                        ? 'border-line'
                        : 'border-line/80 bg-canvas/40'
                }`}
              >
                {value[i] ?? ''}
              </div>
            );
          })}
        </div>
      ))}
      <input
        ref={input}
        id={id}
        value={value}
        inputMode={spec.letters ? 'text' : 'numeric'}
        autoComplete="off"
        spellCheck={false}
        aria-label="Реквизит"
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
        onChange={(e) => {
          onChange(clean(e.target.value));
          requestAnimationFrame(syncCaret);
        }}
        onKeyUp={syncCaret}
        onSelect={syncCaret}
        onFocus={() => {
          setFocused(true);
          syncCaret();
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
      />
    </div>
  );
}
