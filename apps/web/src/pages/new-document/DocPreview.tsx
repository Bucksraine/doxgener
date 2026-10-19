import { renderAsync } from 'docx-preview';
import { useEffect, useRef, useState } from 'react';

const PAGE_WIDTH = 826; // ширина страницы A4 в docx-preview вместе с отступами
// Метки полей от сервера: ключзначение (см. apps/api/src/modules/documents/render.ts).
const MARKED = /([a-z0-9_]+)([^]*)/g;
const STRAY = /[a-z0-9_]+|[-]/g;

// Превращает метки в <span data-key>: по ним работает подсветка поля и переход к нему.
// Незаполненные места ([Подпись поля]) получают класс dx-missing.
function linkFields(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (/[-]/.test(node.data)) nodes.push(node);
  }
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(MARKED)) {
      frag.append(node.data.slice(last, m.index).replace(STRAY, ''));
      const span = document.createElement('span');
      const text = m[2]!;
      const missing = /^\[.*\]$/.test(text);
      span.className = missing ? 'dx-var dx-missing' : 'dx-var';
      span.dataset.key = m[1]!;
      span.textContent = missing ? text.slice(1, -1) : text;
      span.title = missing ? 'Заполнить это поле' : 'Перейти к полю';
      frag.append(span);
      last = m.index! + m[0].length;
    }
    frag.append(node.data.slice(last).replace(STRAY, ''));
    node.replaceWith(frag);
  }
}

// Живой предпросмотр настоящего документа. Активное поле формы подсвечивается в тексте,
// и договор сам прокручивается к нему; клик по значению в договоре — переход к полю формы.
export function DocPreview({
  blob,
  loading,
  activeKey,
  onFieldClick,
}: {
  blob: Blob | null;
  loading: boolean;
  activeKey?: string | null;
  onFieldClick?: (key: string) => void;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  const [rendered, setRendered] = useState(0);

  useEffect(() => {
    if (!outer.current) return;
    const ro = new ResizeObserver(([entry]) => setZoom(Math.min(1, (entry!.contentRect.width - 8) / PAGE_WIDTH)));
    ro.observe(outer.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!blob || !inner.current) return;
    const el = inner.current;
    renderAsync(blob, el, undefined, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true })
      .then(() => {
        linkFields(el);
        setRendered((n) => n + 1);
      })
      .catch(() => {
        el.textContent = 'Не удалось показать предпросмотр';
      });
  }, [blob]);

  // Подсветка активного поля и прокрутка к первому его месту, если оно вне видимой области.
  useEffect(() => {
    const root = inner.current;
    const box = outer.current;
    if (!root || !box) return;
    root.querySelectorAll('.dx-active').forEach((e) => e.classList.remove('dx-active'));
    if (!activeKey) return;
    const hits = root.querySelectorAll<HTMLElement>(`[data-key="${activeKey}"]`);
    hits.forEach((e) => e.classList.add('dx-active'));
    const first = hits[0];
    if (!first) return;
    const r = first.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top + 40 || r.bottom > b.bottom - 40) {
      box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height / 3, behavior: 'smooth' });
    }
  }, [activeKey, rendered]);

  return (
    <div ref={outer} className="relative h-full overflow-auto rounded-xl border border-line bg-canvas">
      {!blob && <div className="flex h-full items-center justify-center p-8 text-center text-muted">Здесь появится документ</div>}
      <div
        ref={inner}
        className="dx-preview"
        style={{ zoom }}
        onClick={(e) => {
          const span = (e.target as HTMLElement).closest('.dx-var') as HTMLElement | null;
          if (span?.dataset.key) onFieldClick?.(span.dataset.key);
        }}
      />
      {loading && <div className="absolute right-3 top-3 rounded-md bg-card/90 px-2 py-1 text-xs text-muted shadow-sm">Обновляем…</div>}
    </div>
  );
}
