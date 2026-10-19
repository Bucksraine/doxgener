import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, errorText } from '../../api';
import { useAuth } from '../../auth';
import { downloadFile } from '../../download';
import { Alert, EmptyRow, inputClass, PageHeader, Table } from '../../ui';

type Doc = {
  id: string;
  number: string;
  docDate: string;
  createdAt: string;
  client: { id: string; name: string } | null;
  createdBy: { id: string; name: string } | null;
  templateVersion: { template: { id: string; name: string } };
};
type TemplateRow = { id: string; name: string };

// Быстрые периоды — бухгалтер чаще всего ищет «за этот месяц» или «за прошлый».
function period(kind: 'month' | 'prev' | 'year'): [string, string] {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (kind === 'month') return [iso(new Date(now.getFullYear(), now.getMonth(), 1)), iso(now)];
  if (kind === 'prev') return [iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), iso(new Date(now.getFullYear(), now.getMonth(), 0))];
  return [iso(new Date(now.getFullYear(), 0, 1)), iso(now)];
}

// F-17: реестр документов фирмы — поиск, фильтры, скачать, перевыпустить.
export function RegistryPage() {
  const { me } = useAuth();
  const [q, setQ] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [data, setData] = useState<{ documents: Doc[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ templates: TemplateRow[] }>('/templates').then((r) => setTemplates(r.templates)).catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (templateId) params.set('templateId', templateId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const t = setTimeout(() => {
      api<{ documents: Doc[]; total: number }>(`/documents?${params}`)
        .then(setData)
        .catch((e) => setError(errorText(e)));
    }, 200);
    return () => clearTimeout(t);
  }, [q, templateId, from, to]);

  async function remove(d: Doc) {
    if (!confirm(`Удалить документ № ${d.number} из реестра?`)) return;
    try {
      await api(`/documents/${d.id}`, { method: 'DELETE' });
      setData((x) => x && { documents: x.documents.filter((y) => y.id !== d.id), total: x.total - 1 });
    } catch (e) {
      setError(errorText(e));
    }
  }

  const filtered = !!(q || templateId || from || to);
  const chip = (label: string, kind: 'month' | 'prev' | 'year') => {
    const [f, t] = period(kind);
    const on = from === f && to === t;
    return (
      <button
        onClick={() => {
          setFrom(on ? '' : f);
          setTo(on ? '' : t);
        }}
        className={`rounded-lg px-3 py-1.5 text-sm transition ${on ? 'bg-brand-600 text-white' : 'text-muted hover:bg-card hover:text-ink'}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Реестр"
        subtitle={data ? `${data.total} ${data.total === 1 ? 'документ' : 'документов'}${filtered ? ' по фильтру' : ''}` : ' '}
        actions={
          <Link to="/" className="rounded-lg bg-brand-600 px-4 py-2 text-[15px] font-medium text-white shadow-sm transition hover:bg-brand-500">
            Новый документ
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5L17 17" />
          </svg>
          <input className={`${inputClass} pl-9`} placeholder="Номер документа или клиент" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="w-64"><select className={inputClass} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">Все шаблоны</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select></div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
          {chip('Этот месяц', 'month')}
          {chip('Прошлый', 'prev')}
          {chip('Год', 'year')}
        </div>
        <div className="flex items-center gap-1.5 text-sm text-muted">
          <input type="date" className={`${inputClass} !w-40 py-1.5`} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="С даты" />
          —
          <input type="date" className={`${inputClass} !w-40 py-1.5`} value={to} onChange={(e) => setTo(e.target.value)} aria-label="По дату" />
        </div>
        {filtered && (
          <button
            onClick={() => {
              setQ('');
              setTemplateId('');
              setFrom('');
              setTo('');
            }}
            className="text-sm text-brand-700 hover:underline"
          >
            Сбросить
          </button>
        )}
      </div>

      {error && <Alert>{error}</Alert>}

      {data && (
        <Table head={['Дата', '№', 'Клиент', 'Шаблон', 'Автор', '']}>
          {data.documents.map((d) => (
            <tr key={d.id} className="group">
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">{new Date(d.docDate).toLocaleDateString('ru-RU')}</td>
              <td className="whitespace-nowrap px-4 py-3 font-medium tabular-nums">{d.number}</td>
              <td className="whitespace-nowrap px-4 py-3">
                {d.client ? (
                  <Link to={`/clients/${d.client.id}`} className="hover:text-brand-700 hover:underline">
                    {d.client.name}
                  </Link>
                ) : (
                  <span className="text-faint">клиент удалён</span>
                )}
              </td>
              <td className="px-4 py-3 text-muted">{d.templateVersion.template.name}</td>
              <td className="whitespace-nowrap px-4 py-3 text-muted">{d.createdBy?.name ?? '—'}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right">
                <div className="flex justify-end gap-1 opacity-80 transition group-hover:opacity-100">
                  <button onClick={() => downloadFile(`/documents/${d.id}/file`)} className="rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-canvas hover:text-ink">
                    Скачать
                  </button>
                  <Link to={`/?from=${d.id}`} className="rounded-lg px-2.5 py-1 text-sm text-brand-700 transition hover:bg-brand-50">
                    Перевыпустить
                  </Link>
                  {me?.user.role !== 'staff' && (
                    <button onClick={() => remove(d)} title="Удалить" className="rounded-lg px-2 py-1 text-faint transition hover:bg-danger-bg hover:text-danger">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11" />
                      </svg>
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {!data.documents.length && (
            <EmptyRow colSpan={6}>
              {filtered ? (
                'По этому фильтру документов нет'
              ) : (
                <>
                  Документов пока нет.{' '}
                  <Link to="/" className="text-brand-700 hover:underline">
                    Собрать первый
                  </Link>
                </>
              )}
            </EmptyRow>
          )}
        </Table>
      )}
      {data && data.total > data.documents.length && (
        <p className="mt-2 text-sm text-muted">Показаны последние {data.documents.length} — уточните поиск или период</p>
      )}
    </div>
  );
}
