import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { isDocx } from './TemplatesPage';

export type InspectResult = {
  known: { key: string; label: string; group: string; source: 'system' | 'custom' }[];
  new: { key: string }[];
  errors: { code: string; message: string; fragment: string; tag?: string }[];
};

// Зона загрузки .docx: перетащить или выбрать. После выбора — плашка файла с «Заменить».
export function DropZone({ file, onFile, busy, hint }: { file: File | null; onFile: (f: File) => void; busy?: boolean; hint?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [wrong, setWrong] = useState(false);
  const take = (f?: File) => {
    if (!f) return;
    setWrong(!isDocx(f));
    if (isDocx(f)) onFile(f);
  };
  const picker = (
    <input ref={input} type="file" accept=".docx" className="hidden" onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ''))} />
  );

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3">
        <span className="flex h-10 w-8 shrink-0 items-end justify-center rounded-[4px] border border-line bg-canvas pb-1 text-[8px] font-bold text-brand-700">DOCX</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium">{file.name}</div>
          <div className="text-xs text-muted">{busy ? 'Разбираем…' : `${Math.max(1, Math.round(file.size / 1024))} КБ`}</div>
        </div>
        <button type="button" onClick={() => input.current?.click()} className="text-sm text-muted hover:text-ink">
          Заменить
        </button>
        {picker}
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
        over ? 'border-brand-600 bg-brand-50' : 'border-line bg-card hover:border-brand-200'
      }`}
    >
      <div className="text-[17px] font-semibold">{over ? 'Отпустите файл' : 'Перетащите договор в Word сюда'}</div>
      <div className="mt-1 text-sm text-muted">или нажмите, чтобы выбрать файл .docx</div>
      {wrong && <div className="mt-3 text-sm text-danger">Это не .docx. Откройте файл в Word и сохраните как «Документ Word (.docx)».</div>}
      {hint && <div className="mt-4 text-sm text-muted">{hint}</div>}
      {picker}
    </div>
  );
}

export const guideLink = (
  <>
    Поля в файле — в фигурных скобках, например {'{client_inn}'}.{' '}
    <Link to="/templates/guide" className="text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>
      Как подготовить шаблон
    </Link>
  </>
);

function Tile({ n, label, tone }: { n: number; label: string; tone: 'ok' | 'brand' | 'danger' | 'muted' }) {
  const color = { ok: 'text-ok', brand: 'text-brand-700', danger: 'text-danger', muted: 'text-faint' }[tone];
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-3">
      <div className={`text-2xl font-semibold tabular-nums ${color}`}>{n}</div>
      <div className="text-sm text-muted">{label}</div>
    </div>
  );
}

// Итог разбора: сколько полей узнали, сколько новых, что сломано — и подробности ниже.
export function InspectView({ result }: { result: InspectResult }) {
  const groups = [...new Set(result.known.map((t) => t.group))];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Tile n={result.known.length} label="полей узнали" tone={result.known.length ? 'ok' : 'muted'} />
        <Tile n={result.new.length} label={result.new.length ? 'новых — подпишите' : 'новых нет'} tone={result.new.length ? 'brand' : 'muted'} />
        <Tile n={result.errors.length} label={result.errors.length ? 'ошибок разметки' : 'ошибок нет'} tone={result.errors.length ? 'danger' : 'muted'} />
      </div>

      {result.errors.length > 0 && (
        <div className="rounded-xl border border-danger/30 bg-danger-bg p-4">
          <h3 className="font-medium text-danger">Исправьте в Word и загрузите файл заново</h3>
          <ul className="mt-3 space-y-3">
            {result.errors.map((e, i) => (
              <li key={i} className="text-sm">
                <div className="text-ink">{e.message}</div>
                {e.fragment && <code className="mt-1 block overflow-x-auto rounded-md bg-card px-2.5 py-1.5 font-mono text-[13px] text-muted">…{e.fragment}…</code>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.known.length > 0 && (
        <details className="group rounded-xl border border-line bg-card" open={result.known.length <= 12}>
          <summary className="flex cursor-pointer list-none items-center px-4 py-3 text-[15px] font-medium">
            Что узнали — подставится из клиента, реквизитов фирмы и формы
            <svg className="ml-auto text-faint transition group-open:rotate-180" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 8l4 4 4-4" />
            </svg>
          </summary>
          <div className="space-y-3 border-t border-line px-4 py-3">
            {groups.map((g) => (
              <div key={g}>
                <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-faint">{g}</div>
                <div className="flex flex-wrap gap-1.5">
                  {result.known
                    .filter((t) => t.group === g)
                    .map((t) => (
                      <span key={t.key} className="rounded-md border border-line bg-canvas px-2 py-0.5 text-sm" title={`{${t.key}}`}>
                        {t.label}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
