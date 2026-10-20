import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { API_URL, CONTACT_EMAIL } from './links';
import { todayShort } from './today';
import { Stamp } from './ui';

// Заявка: уходит в API (сохраняется в базу, уведомление — в Telegram).
// Согласие на обработку данных — отдельная галочка, по умолчанию не отмечена (152-ФЗ).
const VOLUMES = [
  { id: 'under10', label: 'до 10' },
  { id: '10to50', label: '10–50' },
  { id: '50to200', label: '50–200' },
  { id: 'over200', label: 'больше 200' },
];

type State = { kind: 'idle' } | { kind: 'sending' } | { kind: 'done'; number: string } | { kind: 'error'; message: string; field?: string };

const OPEN_EVENT = 'dx-lead-open';

// Открыть окно заявки — из любой кнопки «Подключить» на сайте.
export const openLeadForm = () => dispatchEvent(new Event(OPEN_EVENT));

// Окно заявки поверх сайта: на компьютере — карточка по центру, на телефоне — шторка снизу.
// Закрывается крестиком, Esc и кликом по фону; прокрутка страницы под окном на это время замирает.
export function LeadModal() {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => {
      setRound((r) => r + 1);
      setOpen(true);
    };
    addEventListener(OPEN_EVENT, onOpen);
    return () => removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    addEventListener('keydown', onKey);
    // Фокус в первое поле — можно сразу печатать. На телефоне не ставим: клавиатура закрыла бы половину формы.
    const id = matchMedia('(pointer: fine)').matches
      ? setTimeout(() => card.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }), 250)
      : undefined;
    return () => {
      document.body.style.overflow = prev;
      removeEventListener('keydown', onKey);
      clearTimeout(id);
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="dx-lead-title">
      <div className="dx-fade absolute inset-0 bg-[rgb(13_21_32/0.45)] backdrop-blur-md" onClick={() => setOpen(false)} />
      <div
        ref={card}
        className="dx-sheet relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] border border-line/80 bg-card px-5 pb-6 pt-5 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.5)] sm:max-w-xl sm:rounded-[28px] sm:p-8"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Закрыть"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-canvas text-muted transition hover:bg-brand-50 hover:text-ink"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
        <h2 id="dx-lead-title" className="pr-10 text-[24px] font-semibold tracking-tight sm:text-[30px]">
          Подключим вашу фирму.
        </h2>
        <p className="mb-5 mt-1.5 text-[15px] text-muted sm:mb-6">Оставьте контакт. Покажем Doxgener на ваших шаблонах.</p>
        <LeadForm key={round} />
        <div className="mt-5 text-center text-[13px] text-muted">
          Или напишите:{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand-700 hover:underline">
            {CONTACT_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}

export function LeadForm() {
  const [form, setForm] = useState({ name: '', contact: '', company: '', volume: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!consent) return setState({ kind: 'error', field: 'consent', message: 'Отметьте согласие на обработку данных' });
    setState({ kind: 'sending' });
    try {
      const res = await fetch(`${API_URL}/api/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, volume: form.volume || undefined, consent }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) setState({ kind: 'done', number: body.number ?? '' });
      else setState({ kind: 'error', field: body.field, message: body.message ?? 'Не получилось отправить заявку' });
    } catch {
      setState({ kind: 'error', message: `Нет связи с сервером. Напишите нам на ${CONTACT_EMAIL}` });
    }
  }

  if (state.kind === 'done') {
    return (
      <div className="flex flex-col items-center px-2 py-6 text-center">
        {/* Печать «Готово» — как на собранном договоре: заявка принята */}
        <div className="dx-stamp rounded-full bg-white p-1">
          <Stamp number={state.number} date={todayShort} className="h-32 w-32" />
        </div>
        <h3 className="mt-6 text-[24px] font-semibold tracking-tight">Заявка принята.</h3>
        <p className="mt-2 text-[16px] leading-relaxed text-muted">Свяжемся с вами и договоримся о показе на ваших шаблонах.</p>
      </div>
    );
  }

  const err = state.kind === 'error' ? state : null;
  const sending = state.kind === 'sending';

  return (
    <form
      onSubmit={submit}
      noValidate
      className="text-left"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Имя" value={form.name} onChange={set('name')} autoComplete="name" invalid={err?.field === 'name'} />
        <Input
          label="Телефон или Telegram"
          value={form.contact}
          onChange={set('contact')}
          autoComplete="tel"
          inputMode="text"
          invalid={err?.field === 'contact'}
        />
        <div className="sm:col-span-2">
          <Input label="Компания" hint="необязательно" value={form.company} onChange={set('company')} autoComplete="organization" invalid={err?.field === 'company'} />
        </div>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-[13px] font-medium text-muted">Сколько договоров в месяц</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {VOLUMES.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={form.volume === v.id}
              onClick={() => set('volume')(form.volume === v.id ? '' : v.id)}
              className={`rounded-xl border px-3 py-2.5 text-[14px] font-medium transition ${
                form.volume === v.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-canvas/50 text-ink hover:border-brand-300'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Ловушка для ботов: людям не видна, боты заполняют все поля подряд */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.website}
        onChange={(e) => set('website')(e.target.value)}
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />

      <label className={`mt-6 flex cursor-pointer items-start gap-3 text-[13.5px] leading-relaxed ${err?.field === 'consent' ? 'text-danger' : 'text-muted'}`}>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer accent-[var(--brand-600)]"
        />
        <span>
          Даю{' '}
          <a href="/privacy.html#consent" target="_blank" className="font-medium text-brand-700 underline-offset-4 hover:underline">
            согласие на обработку персональных данных
          </a>{' '}
          и знаком с{' '}
          <a href="/privacy.html" target="_blank" className="font-medium text-brand-700 underline-offset-4 hover:underline">
            политикой конфиденциальности
          </a>
          .
        </span>
      </label>

      {err && <p className="mt-4 rounded-xl bg-danger-bg px-4 py-2.5 text-[14px] text-danger">{err.message}</p>}

      <button
        type="submit"
        disabled={sending}
        className="mt-6 w-full rounded-full bg-brand-600 px-8 py-3.5 text-[17px] font-medium text-white shadow-sm transition hover:bg-brand-500 disabled:opacity-60"
      >
        {sending ? 'Отправляем…' : 'Оставить заявку'}
      </button>
    </form>
  );
}

function Input({
  label,
  hint,
  value,
  onChange,
  invalid,
  ...rest
}: {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  autoComplete?: string;
  inputMode?: 'text' | 'tel';
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium text-muted">
        {label}
        {hint && <span className="text-[12px] font-normal text-faint">{hint}</span>}
      </span>
      <input
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className={`w-full rounded-xl border bg-canvas/50 px-3.5 py-2.5 text-[16px] text-ink outline-none transition placeholder:text-faint focus:border-brand-500 focus:ring-4 focus:ring-brand-100 ${
          invalid ? 'border-danger/60' : 'border-line'
        }`}
      />
    </label>
  );
}
