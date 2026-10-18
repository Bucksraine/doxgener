import { parseFreeText, type QuickParseResult } from '@doxgener/core';
import { useEffect, useRef, useState } from 'react';

// Распознавание речи браузера (Chrome, Edge, Android) — для диктовки с телефона.
type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null };
const SpeechRecognition = (globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (globalThis as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;

// «Вставьте что угодно»: быстрый режим поверх формы. Вставка раскладывается сразу, без кнопки.
export function QuickInput({
  onParsed,
  expanded,
  summary,
}: {
  onParsed: (r: QuickParseResult) => void;
  expanded?: boolean;
  summary?: string | null;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(!!expanded);
  const [listening, setListening] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);

  function run(value = text) {
    if (!value.trim()) return;
    onParsed(parseFreeText(value));
  }

  function toggleVoice() {
    if (!SpeechRecognition) return;
    if (listening) return rec.current?.stop();
    const r = new SpeechRecognition();
    r.lang = 'ru-RU';
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0]!.transcript).join(' ');
      setText((t) => `${t} ${said}`.trim());
    };
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    setOpen(true);
    r.start();
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-1.5 shadow-[0_1px_2px_rgb(var(--shadow)/0.04)]">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-muted transition hover:bg-canvas"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3l1.6 3.9L15.5 8l-3.9 1.6L10 13.5 8.4 9.6 4.5 8l3.9-1.1z" />
              <path d="M15 13l.7 1.6 1.6.7-1.6.7L15 17.6l-.7-1.6-1.6-.7 1.6-.7z" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-medium text-ink">Быстрый ввод</span>
            <span className="block truncate text-sm">Вставьте реквизиты, письмо или подпись — разложу по полям</span>
          </span>
          {summary && <span className="ml-auto shrink-0 rounded-md bg-ok-bg px-2 py-1 text-xs font-medium text-ok">{summary}</span>}
        </button>
      ) : (
        <div className="p-1.5">
          <textarea
            ref={area}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              const next = (text ? `${text}\n` : '') + pasted;
              e.preventDefault();
              setText(next);
              run(next);
            }}
            rows={3}
            placeholder={'Например:\nООО «Ромашка», ген. директор Иванов Иван Иванович, ИНН 7701234560\nр/с 40702810200000012345 БИК 044525225, сумма 15000'}
            className="w-full resize-none rounded-xl border border-dashed border-brand-200 bg-canvas/50 px-3 py-2.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-faint focus:border-brand-500"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {SpeechRecognition && (
              <button
                onClick={toggleVoice}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition ${
                  listening ? 'bg-danger-bg text-danger' : 'text-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <rect x="7.5" y="3" width="5" height="9" rx="2.5" />
                  <path d="M5 10a5 5 0 0 0 10 0M10 15v2" />
                </svg>
                {listening ? 'Слушаю… нажмите, чтобы остановить' : 'Надиктовать'}
              </button>
            )}
            {summary && <span className="text-sm text-ok">{summary}</span>}
            <button onClick={() => setOpen(false)} className="ml-auto rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-canvas">
              Свернуть
            </button>
            <button
              onClick={() => run()}
              className="rounded-lg bg-brand-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-500"
            >
              Разложить
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
