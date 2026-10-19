import { counterFor, formatDocNumber, validateNumberingMask } from '@doxgener/core';
import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../../api';
import { Alert, Button, Card, inputClass } from '../../ui';

type Org = { numberingMask: string; nextNumber: number; numberingYear: number | null };

const MARKERS = [
  { m: '{YYYY}', hint: 'год' },
  { m: '{YY}', hint: 'год, 2 цифры' },
  { m: '{MM}', hint: 'месяц' },
  { m: '{DD}', hint: 'день' },
  { m: '{N}', hint: 'номер' },
  { m: '{NNN}', hint: 'номер, 001' },
];

// Маска нумерации (F-14) с живым примером: как будут выглядеть три следующих номера.
export function NumberingTab() {
  const [org, setOrg] = useState<Org | null>(null);
  const [mask, setMask] = useState('');
  const [next, setNext] = useState('');
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ organization: Org }>('/org')
      .then((r) => {
        setOrg(r.organization);
        setMask(r.organization.numberingMask);
      })
      .catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, []);

  if (!org) return message ? <Alert>{message.text}</Alert> : null;

  const now = new Date();
  const counter = next ? Number(next) : counterFor(org.nextNumber, org.numberingYear, now);
  const maskError = validateNumberingMask(mask);
  const examples = maskError ? [] : [0, 1, 2].map((i) => formatDocNumber(mask, counter + i, now));

  function insert(marker: string) {
    const el = input.current;
    const at = el?.selectionStart ?? mask.length;
    const value = mask.slice(0, at) + marker + mask.slice(el?.selectionEnd ?? at);
    setMask(value);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + marker.length, at + marker.length);
    });
  }

  async function save() {
    try {
      const body: Record<string, unknown> = { numberingMask: mask };
      if (next) body.nextNumber = Number(next);
      const r = await api<{ organization: Org }>('/org', { method: 'PUT', body });
      setOrg(r.organization);
      setNext('');
      setMessage({ tone: 'success', text: 'Нумерация сохранена' });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  return (
    <div>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Card className="p-5">
        <label className="mb-1.5 block text-sm font-medium" htmlFor="mask">
          Маска номера
        </label>
        <input id="mask" ref={input} className={`${inputClass} font-mono`} value={mask} onChange={(e) => setMask(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MARKERS.map((x) => (
            <button
              key={x.m}
              onClick={() => insert(x.m)}
              className="rounded-lg border border-line px-2 py-1 text-xs transition hover:border-brand-200 hover:bg-brand-50"
            >
              <span className="font-mono text-brand-700">{x.m}</span> <span className="text-muted">{x.hint}</span>
            </button>
          ))}
        </div>
        {maskError && <div className="mt-2 text-sm text-danger">{maskError}</div>}

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="next">
              Следующий номер
            </label>
            <input
              id="next"
              inputMode="numeric"
              className={inputClass}
              placeholder={String(counterFor(org.nextNumber, org.numberingYear, now))}
              value={next}
              onChange={(e) => setNext(e.target.value.replace(/\D/g, ''))}
            />
            <div className="mt-1 text-xs text-faint">Счётчик сбрасывается 1 января. Меняйте, только если переходите с бумажного учёта.</div>
          </div>
          <div>
            <div className="mb-1.5 text-sm font-medium">Так будут выглядеть номера</div>
            <div className="flex flex-wrap gap-2">
              {examples.map((e, i) => (
                <span key={i} className={`rounded-lg px-2.5 py-1.5 font-mono text-[15px] ${i === 0 ? 'bg-brand-50 text-brand-700' : 'bg-canvas text-muted'}`}>
                  {e}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <Button onClick={save} disabled={!!maskError || (mask === org.numberingMask && !next)}>
            Сохранить
          </Button>
        </div>
      </Card>
    </div>
  );
}
