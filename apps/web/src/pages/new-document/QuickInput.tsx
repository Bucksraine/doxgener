import { parseFreeText, type QuickParseResult } from '@doxgener/core';
import { useEffect, useRef, useState } from 'react';

// Распознавание речи браузера (Chrome, Edge, Android) — для диктовки с телефона.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
};
type SpeechCtor = new () => Recognition;
const g = globalThis as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
const SpeechRecognition = g.SpeechRecognition ?? g.webkitSpeechRecognition;

export type QuickOutcome = { labels: string[]; asked: number } | null;

function Sparkle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 3l1.6 3.9L15.5 8l-3.9 1.6L10 13.5 8.4 9.6 4.5 8l3.9-1.1z" />
      <path d="M15 13l.7 1.6 1.6.7-1.6.7L15 17.6l-.7-1.6-1.6-.7 1.6-.7z" />
    </svg>
  );
}

// «Быстрый ввод»: тонкая строка над формой. Вставка раскладывается сразу; итог и «Отменить» — тут же.
export function QuickInput({
  onParsed,
  onUndo,
  outcome,
  expanded,
}: {
  onParsed: (r: QuickParseResult) => void;
  onUndo: () => void;
  outcome: QuickOutcome;
  expanded?: boolean;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(!!expanded);
  const [listening, setListening] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Recognition | null>(null);
  const latest = useRef('');
  latest.current = text;

  useEffect(() => {
    if (open && !expanded) area.current?.focus();
  }, [open, expanded]);

  // Поле растёт по содержимому, без полос прокрутки.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text, open]);

  // Последний разбор — чтобы сказать, что не поняли и что уже было заполнено.
  const [last, setLast] = useState<QuickParseResult | null>(null);
  const run = (value = text) => {
    if (!value.trim()) return;
    const r = parseFreeText(value);
    setLast(r);
    onParsed(r);
  };

  function toggleVoice() {
    if (!SpeechRecognition) return;
    if (listening) return rec.current?.stop();
    const r = new SpeechRecognition();
    r.lang = 'ru-RU';
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => setText((t) => `${t} ${Array.from(e.results).map((x) => x[0]!.transcript).join(' ')}`.trim());
    // Диктовка закончилась — сразу раскладываем сказанное.
    r.onend = () => {
      setListening(false);
      run(latest.current);
    };
    rec.current = r;
    setListening(true);
    setOpen(true);
    r.start();
  }

  const mic = SpeechRecognition && (
    <button
      type="button"
      onClick={toggleVoice}
      title={listening ? 'Остановить' : 'Надиктовать'}
      className={`flex size-8 shrink-0 items-center justify-center rounded-lg transition ${
        listening ? 'animate-pulse bg-danger-bg text-danger' : 'text-faint hover:bg-canvas hover:text-ink'
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <rect x="7.5" y="3" width="5" height="9" rx="2.5" />
        <path d="M5 10a5 5 0 0 0 10 0M10 15v2" />
      </svg>
    </button>
  );

  return (
    <div
      className={`rounded-xl border bg-card transition ${
        open ? 'border-brand-200 shadow-[0_0_0_4px_var(--brand-50)]' : 'border-line hover:border-brand-200'
      }`}
    >
      {!open ? (
        <div className="flex items-center gap-2 px-2 py-1.5">
          <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1 text-left">
            <Sparkle className="shrink-0 text-brand-600" />
            <span className="truncate text-[15px] text-faint">Вставьте реквизиты или надиктуйте — разложу по полям</span>
          </button>
          {mic}
        </div>
      ) : (
        <div className="p-2">
          <div className="flex items-start gap-2">
            <Sparkle className="mt-2 ml-1 shrink-0 text-brand-600" />
            <textarea
              ref={area}
              value={text}
              rows={1}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const next = (text ? `${text}\n` : '') + e.clipboardData.getData('text');
                e.preventDefault();
                setText(next);
                run(next);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run();
                if (e.key === 'Escape' && !text) setOpen(false);
              }}
              placeholder="Карточка предприятия, подпись из письма, реквизиты из старого договора…"
              className="min-h-9 w-full resize-none bg-transparent py-1.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-faint"
            />
            {mic}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-8">
            {outcome ? (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">
                {/* Пустые поля заполняются, заполненные не трогаем — поэтому вводить можно частями. */}
                <span className={`font-medium ${outcome.labels.length ? 'text-ok' : 'text-muted'}`}>
                  {outcome.labels.length
                    ? `Заполнено: ${outcome.labels.length}`
                    : last && Object.keys(last.values).length
                      ? 'Эти поля уже заполнены'
                      : 'Не узнал реквизиты'}
                </span>
                {outcome.labels.slice(0, 8).map((l) => (
                  <span key={l} className="rounded-md bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">
                    {l}
                  </span>
                ))}
                {outcome.labels.length > 8 && <span className="text-xs text-muted">и ещё {outcome.labels.length - 8}</span>}
                {last?.unparsed?.length ? (
                  <span className="basis-full text-xs text-muted">
                    Не понял: {last.unparsed.slice(0, 3).map((s) => `«${s.length > 40 ? `${s.slice(0, 40)}…` : s}»`).join(', ')}
                    {last.unparsed.length > 3 && ` и ещё ${last.unparsed.length - 3}`} — введите это в поле вручную
                  </span>
                ) : null}
                {outcome.labels.length > 0 && (
                  <button onClick={onUndo} className="ml-1 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
                    Отменить
                  </button>
                )}
              </div>
            ) : (
              <span className="flex-1 text-xs text-faint">Ctrl+Enter — разложить · вставка раскладывается сама</span>
            )}
            <button onClick={() => setOpen(false)} className="rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-canvas">
              Свернуть
            </button>
            <button
              onClick={() => run()}
              disabled={!text.trim()}
              className="rounded-lg bg-brand-600 px-3.5 py-1 text-sm font-medium text-white shadow-sm transition hover:bg-brand-500 disabled:opacity-40"
            >
              Разложить
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
