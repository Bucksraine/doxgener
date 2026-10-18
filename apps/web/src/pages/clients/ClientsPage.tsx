import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, errorText } from '../../api';
import { Alert, inputClass } from '../../ui';

type ClientRow = { id: string; type: 'ooo' | 'ip'; inn: string; name: string; updatedAt: string };

export function ClientsPage() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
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
    }, 250);
    return () => clearTimeout(timer);
  }, [q, type]);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Клиенты</h1>
        <Link to="/clients/new" className="ml-auto rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
          Новый клиент
        </Link>
      </div>
      <div className="mb-4 flex gap-3">
        <input
          className={`${inputClass} max-w-md`}
          placeholder="Поиск по названию или ИНН"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={`${inputClass} w-40`} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Все</option>
          <option value="ooo">ООО</option>
          <option value="ip">ИП</option>
        </select>
      </div>
      {error && <Alert>{error}</Alert>}
      {data && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-sm text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Название</th>
                <th className="px-4 py-2 font-medium">ИНН</th>
                <th className="px-4 py-2 font-medium">Тип</th>
              </tr>
            </thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <Link to={`/clients/${c.id}`} className="text-blue-700 hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2 tabular-nums">{c.inn}</td>
                  <td className="px-4 py-2">{c.type === 'ip' ? 'ИП' : 'ООО'}</td>
                </tr>
              ))}
              {!data.clients.length && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                    Клиентов не найдено
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > data.clients.length && (
        <p className="mt-2 text-sm text-slate-500">Показаны первые {data.clients.length} из {data.total} — уточните поиск</p>
      )}
    </div>
  );
}
