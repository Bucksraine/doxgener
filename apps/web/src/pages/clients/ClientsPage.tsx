import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, errorText } from '../../api';
import { Alert, Badge, EmptyRow, inputClass, PageHeader, Table } from '../../ui';

type ClientRow = { id: string; type: 'ooo' | 'ip'; inn: string; name: string; updatedAt: string };

// F-4: база клиентов — поиск по названию и ИНН, фильтр ООО/ИП.
export function ClientsPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | 'ooo' | 'ip'>('');
  const [data, setData] = useState<{ clients: ClientRow[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (type) params.set('type', type);
    const timer = setTimeout(() => {
      api<{ clients: ClientRow[]; total: number }>(`/clients?${params}`)
        .then(setData)
        .catch((e) => setError(errorText(e)));
    }, 200);
    return () => clearTimeout(timer);
  }, [q, type]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Клиенты"
        subtitle={data ? `${data.total} в базе${q || type ? ' по фильтру' : ''}` : ' '}
        actions={
          <Link to="/clients/new" className="rounded-lg bg-brand-600 px-4 py-2 text-[15px] font-medium text-white shadow-sm transition hover:bg-brand-500">
            Новый клиент
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5L17 17" />
          </svg>
          <input className={`${inputClass} pl-9`} placeholder="Название или ИНН" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
          {(
            [
              ['', 'Все'],
              ['ooo', 'ООО'],
              ['ip', 'ИП'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setType(v)}
              className={`rounded-lg px-3.5 py-1.5 text-sm transition ${type === v ? 'bg-brand-600 text-white' : 'text-muted hover:bg-card hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      {data && (
        <Table head={['Клиент', 'ИНН', 'Тип', 'Изменён']}>
          {data.clients.map((c) => (
            <tr key={c.id} onClick={() => navigate(`/clients/${c.id}`)} className="cursor-pointer">
              <td className="px-4 py-3">
                <Link to={`/clients/${c.id}`} className="font-medium hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                  {c.name}
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-[14px] tabular-nums text-muted">{c.inn}</td>
              <td className="px-4 py-3">
                <Badge tone={c.type === 'ip' ? 'neutral' : 'brand'}>{c.type === 'ip' ? 'ИП' : 'ООО'}</Badge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-muted">{new Date(c.updatedAt).toLocaleDateString('ru-RU')}</td>
            </tr>
          ))}
          {!data.clients.length && (
            <EmptyRow colSpan={4}>
              {q || type ? (
                'Никого не нашлось — проверьте название или ИНН'
              ) : (
                <>
                  Клиентов пока нет. Они появятся сами после первого документа, или{' '}
                  <Link to="/clients/new" className="text-brand-700 hover:underline">
                    добавьте вручную
                  </Link>
                </>
              )}
            </EmptyRow>
          )}
        </Table>
      )}
      {data && data.total > data.clients.length && (
        <p className="mt-2 text-sm text-muted">Показаны первые {data.clients.length} из {data.total} — уточните поиск</p>
      )}
    </div>
  );
}
