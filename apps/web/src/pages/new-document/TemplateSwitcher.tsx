import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

export type TemplateRow = { id: string; name: string; docKind: string; clientType: 'ooo' | 'ip' | 'any' };

const typeLabel = (t: TemplateRow) => (t.clientType === 'any' ? 'ООО и ИП' : t.clientType === 'ip' ? 'ИП' : 'ООО');

function DocIcon({ active }: { active?: boolean }) {
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-700'}`}>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M6 3h6l3 3v11H6zM12 3v3h3" />
        <path d="M8.5 10.5h4M8.5 13h3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

// Первый шаг — карточки шаблонов. После выбора — компактная кнопка с выпадающим списком.
export function TemplateGrid({ templates, onChoose }: { templates: TemplateRow[]; onChoose: (id: string) => void }) {
  if (!templates.length) {
    return (
      <p className="text-sm text-muted">
        Шаблонов пока нет. <Link to="/templates/new" className="text-brand-700 hover:underline">Загрузить шаблон</Link>
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-2.5 @md:grid-cols-2 @3xl:grid-cols-3">
      {templates.map((t, i) => (
        <button
          key={t.id}
          onClick={() => onChoose(t.id)}
          style={{ animationDelay: `${i * 40}ms` }}
          className="group flex animate-[dx-rise_.35s_ease_both] items-start gap-3 rounded-xl border border-line bg-card p-3.5 text-left transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_6px_20px_rgb(var(--shadow)/0.08)]"
        >
          <DocIcon />
          <span className="min-w-0">
            <span className="block text-[15px] font-medium leading-snug">{t.name}</span>
            <span className="mt-0.5 block text-xs text-muted">
              {t.docKind} · {typeLabel(t)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function TemplateSwitcher({
  templates,
  current,
  onChoose,
}: {
  templates: TemplateRow[];
  current: TemplateRow;
  onChoose: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={box} className="relative min-w-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-line bg-card px-2.5 py-2 text-left transition hover:border-brand-200"
      >
        <DocIcon active />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{current.name}</span>
          <span className="block text-xs text-muted">
            {current.docKind} · {typeLabel(current)}
          </span>
        </span>
        <svg className={`mr-1 shrink-0 text-faint transition ${open ? 'rotate-180' : ''}`} width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M6 8l4 4 4-4" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-30 mt-1.5 w-full min-w-72 animate-[dx-rise_.18s_ease_both] overflow-hidden rounded-xl border border-line bg-card p-1 shadow-[0_12px_40px_rgb(var(--shadow)/0.16)]">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                onChoose(t.id);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition hover:bg-canvas ${t.id === current.id ? 'text-brand-700' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{t.name}</span>
                <span className="block text-xs text-muted">
                  {t.docKind} · {typeLabel(t)}
                </span>
              </span>
              {t.id === current.id && (
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 10.5l3.2 3.2L15 7" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
