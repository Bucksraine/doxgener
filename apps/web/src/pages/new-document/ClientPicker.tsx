import { validateInn } from '@doxgener/core';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { inputClass } from '../../ui';

export type ClientHit = { id: string; name: string; inn: string; type: 'ooo' | 'ip' };

// Одно поле «Клиент»: поиск по базе; 10 или 12 цифр, которых нет в базе, — «Найти в DaData»; «Заполнить вручную».
export function ClientPicker({
  selected,
  manual,
  onPick,
  onDadata,
  onManual,
  onClear,
  manualName,
}: {
  selected: ClientHit | null;
  manual: boolean;
  onPick: (c: ClientHit) => void;
  onDadata: (inn: string) => void;
  onManual: () => void;
  onClear: () => void;
  // Имя нового клиента, если оно уже известно (из быстрого ввода или DaData).
  manualName?: string;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<ClientHit[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!q.trim()) return setHits([]);
    const t = setTimeout(() => {
      api<{ clients: ClientHit[] }>(`/clients?q=${encodeURIComponent(q.trim())}`)
        .then((r) => setHits(r.clients.slice(0, 8)))
        .catch(() => setHits([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  if (selected || manual) {
    return (
      <div className="rounded-lg border border-line bg-card px-3 py-2.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{selected ? selected.name : manualName || 'Новый клиент'}</div>
            <div className="text-sm text-muted">{selected ? `ИНН ${selected.inn}` : manualName ? 'новый клиент — сохранится в базу' : 'заполняется вручную'}</div>
          </div>
          <button type="button" onClick={onClear} className="text-sm text-brand-700 hover:underline">
            Сменить
          </button>
        </div>
      </div>
    );
  }

  const digits = q.trim();
  const innLike = /^\d{10}$|^\d{12}$/.test(digits);
  const innError = innLike ? validateInn(digits) : null;

  return (
    <div className="relative">
      <input
        className={inputClass}
        placeholder="Название или ИНН"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && (hits.length > 0 || innLike) && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-card shadow-lg">
          {hits.map((c) => (
            <button
              type="button"
              key={c.id}
              onMouseDown={() => onPick(c)}
              className="block w-full px-3 py-2 text-left hover:bg-canvas"
            >
              <div className="truncate text-[15px]">{c.name}</div>
              <div className="text-xs text-muted">
                ИНН {c.inn} · {c.type === 'ip' ? 'ИП' : 'ООО'}
              </div>
            </button>
          ))}
          {innLike && !hits.some((h) => h.inn === digits) && (
            <button
              type="button"
              disabled={!!innError}
              onMouseDown={() => !innError && onDadata(digits)}
              className="block w-full border-t border-line px-3 py-2 text-left text-brand-700 hover:bg-brand-50 disabled:text-danger"
            >
              {innError ? innError : `Найти ${digits} в DaData`}
            </button>
          )}
        </div>
      )}
      <button type="button" onClick={onManual} className="mt-2 text-sm text-brand-700 hover:underline">
        Заполнить вручную
      </button>
    </div>
  );
}
