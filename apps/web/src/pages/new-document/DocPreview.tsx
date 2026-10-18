import { renderAsync } from 'docx-preview';
import { useEffect, useRef, useState } from 'react';

const PAGE_WIDTH = 826; // ширина страницы A4 в docx-preview вместе с отступами

// Подсвечивает [Подпись поля] — места, которые ещё не заполнены.
function highlightMissing(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (/\[[^\]]+\]/.test(node.data)) nodes.push(node);
  }
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(/\[[^\]]+\]/g)) {
      frag.append(node.data.slice(last, m.index));
      const mark = document.createElement('mark');
      mark.className = 'dx-missing';
      mark.textContent = m[0].slice(1, -1);
      mark.dataset.label = m[0].slice(1, -1);
      mark.title = 'Перейти к полю';
      frag.append(mark);
      last = m.index! + m[0].length;
    }
    frag.append(node.data.slice(last));
    node.replaceWith(frag);
  }
}

// Живой предпросмотр настоящего документа: тот же DOCX, что уйдёт в скачивание.
export function DocPreview({
  blob,
  loading,
  onMissingClick,
}: {
  blob: Blob | null;
  loading: boolean;
  // Клик по незаполненному месту в документе — переход к полю формы.
  onMissingClick?: (label: string) => void;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);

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
      .then(() => highlightMissing(el))
      .catch(() => {
        el.textContent = 'Не удалось показать предпросмотр';
      });
  }, [blob]);

  return (
    <div ref={outer} className="relative h-full overflow-auto rounded-xl border border-line bg-canvas">
      {!blob && (
        <div className="flex h-full items-center justify-center p-8 text-center text-muted">
          Выберите шаблон — здесь появится документ
        </div>
      )}
      <div
        ref={inner}
        className="dx-preview"
        style={{ zoom }}
        onClick={(e) => {
          const mark = (e.target as HTMLElement).closest('mark.dx-missing') as HTMLElement | null;
          if (mark?.dataset.label) onMissingClick?.(mark.dataset.label);
        }}
      />
      {loading && (
        <div className="absolute right-3 top-3 rounded-md bg-card/90 px-2 py-1 text-xs text-muted shadow-sm">Обновляем…</div>
      )}
    </div>
  );
}
