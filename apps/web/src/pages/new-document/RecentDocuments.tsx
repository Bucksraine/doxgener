import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { downloadFile } from '../../download';

type Doc = {
  id: string;
  number: string;
  docDate: string;
  client: { name: string } | null;
  templateVersion: { template: { name: string } };
};

// Последние документы на стартовом экране: скачать ещё раз или перевыпустить в один клик.
export function RecentDocuments() {
  const [docs, setDocs] = useState<Doc[] | null>(null);

  useEffect(() => {
    api<{ documents: Doc[] }>('/documents')
      .then((r) => setDocs(r.documents.slice(0, 5)))
      .catch(() => setDocs([]));
  }, []);

  if (!docs?.length) return null;
  return (
    <section className="mt-10">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-faint">Недавние документы</h2>
        <Link to="/documents" className="text-sm text-brand-700 hover:underline">
          Весь реестр
        </Link>
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
        {docs.map((d, i) => (
          <div key={d.id} style={{ animationDelay: `${i * 40}ms` }} className="flex animate-[dx-rise_.3s_ease_both] items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px]">
                <span className="font-medium">№ {d.number}</span> · {d.client?.name ?? 'клиент удалён'}
              </div>
              <div className="truncate text-xs text-muted">
                {d.templateVersion.template.name} · {new Date(d.docDate).toLocaleDateString('ru-RU')}
              </div>
            </div>
            <button onClick={() => downloadFile(`/documents/${d.id}/file`)} className="rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-canvas hover:text-ink">
              Скачать
            </button>
            <Link to={`/?from=${d.id}`} className="rounded-lg px-2.5 py-1 text-sm text-brand-700 transition hover:bg-brand-50">
              Перевыпустить
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
