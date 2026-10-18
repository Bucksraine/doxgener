import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, errorText } from '../../api';
import { useAuth } from '../../auth';
import { Alert } from '../../ui';

type TemplateRow = {
  id: string;
  name: string;
  docKind: string;
  clientType: 'ooo' | 'ip' | 'any';
  currentVersion: { uploadedAt: string } | null;
  _count: { versions: number };
};

export const CLIENT_TYPE_LABELS = { ooo: 'ООО', ip: 'ИП', any: 'любой' } as const;

export function TemplatesPage() {
  const { me } = useAuth();
  const [archived, setArchived] = useState(false);
  const [templates, setTemplates] = useState<TemplateRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ templates: TemplateRow[] }>(`/templates?archived=${archived}`)
      .then((r) => setTemplates(r.templates))
      .catch((e) => setError(errorText(e)));
  }, [archived]);

  const canEdit = me?.user.role !== 'staff';

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <h1 className="text-2xl font-semibold">Шаблоны</h1>
        <label className="ml-4 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          Архив
        </label>
        <Link to="/templates/guide" className="ml-auto text-blue-700 hover:underline">
          Как подготовить шаблон
        </Link>
        {canEdit && (
          <Link to="/templates/new" className=" rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700">
            Загрузить шаблон
          </Link>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {templates && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-sm text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Название</th>
                <th className="px-4 py-2 font-medium">Вид</th>
                <th className="px-4 py-2 font-medium">Клиент</th>
                <th className="px-4 py-2 font-medium">Версий</th>
                <th className="px-4 py-2 font-medium">Обновлён</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <Link to={`/templates/${t.id}`} className="text-blue-700 hover:underline">
                      {t.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{t.docKind}</td>
                  <td className="px-4 py-2">{CLIENT_TYPE_LABELS[t.clientType]}</td>
                  <td className="px-4 py-2">{t._count.versions}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {t.currentVersion && new Date(t.currentVersion.uploadedAt).toLocaleDateString('ru-RU')}
                  </td>
                </tr>
              ))}
              {!templates.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    {archived ? 'Архив пуст' : 'Шаблонов пока нет'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
