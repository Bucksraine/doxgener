import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { useAuth } from '../../auth';
import { Alert, Button, inputClass } from '../../ui';
import { InspectView, type InspectResult } from './InspectView';
import { NewFieldsEditor, type NewFields } from './NewFieldsEditor';
import { CLIENT_TYPE_LABELS } from './TemplatesPage';

type FieldSetting = { label: string; required: boolean; group: string };
type Template = {
  id: string;
  name: string;
  docKind: string;
  clientType: 'ooo' | 'ip' | 'any';
  archived: boolean;
  currentVersionId: string | null;
  fieldSettings: Record<string, FieldSetting>;
};
type Version = { id: string; uploadedAt: string; uploadedBy: { name: string } | null };

export function TemplatePage() {
  const { id = '' } = useParams();
  const { me } = useAuth();
  const canEdit = me?.user.role !== 'staff';
  const [template, setTemplate] = useState<Template | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [settings, setSettings] = useState<Record<string, FieldSetting>>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionInspect, setVersionInspect] = useState<InspectResult | null>(null);
  const [newFields, setNewFields] = useState<NewFields>({});

  const load = useCallback(async () => {
    const r = await api<{ template: Template; versions: Version[] }>(`/templates/${id}`);
    setTemplate(r.template);
    setSettings(r.template.fieldSettings);
    setVersions(r.versions);
  }, [id]);

  useEffect(() => {
    load().catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, [load]);

  async function saveSettings() {
    try {
      const r = await api<{ template: Template }>(`/templates/${id}`, { method: 'PATCH', body: { fieldSettings: settings } });
      setTemplate(r.template);
      setMessage({ tone: 'info', text: 'Настройки сохранены' });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  async function toggleArchive() {
    try {
      await api(`/templates/${id}`, { method: 'PATCH', body: { archived: !template!.archived } });
      await load();
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  async function onVersionFile(f: File | null) {
    setVersionFile(f);
    setVersionInspect(null);
    if (!f) return;
    const form = new FormData();
    form.append('file', f);
    try {
      const r = await api<InspectResult>('/templates/inspect', { form });
      setVersionInspect(r);
      setNewFields(Object.fromEntries(r.new.map((t) => [t.key, { label: '', type: 'text' as const }])));
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  async function uploadVersion() {
    if (!versionFile) return;
    const form = new FormData();
    form.append('file', versionFile);
    form.append('meta', JSON.stringify({ newFields }));
    try {
      await api(`/templates/${id}/versions`, { form });
      setVersionFile(null);
      setVersionInspect(null);
      setMessage({ tone: 'info', text: 'Новая версия загружена, настройки полей сохранены' });
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.body.errors) {
        setVersionInspect((r) => r && { ...r, errors: e.body.errors as InspectResult['errors'] });
      }
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  if (!template) return message ? <Alert>{message.text}</Alert> : null;

  const groups = [...new Set(Object.values(settings).map((s) => s.group))];
  const versionReady =
    versionInspect && !versionInspect.errors.length && Object.values(newFields).every((f) => f.label.trim());

  return (
    <div className="max-w-4xl">
      <div className="mb-1 flex items-center gap-3">
        <Link to="/templates" className="text-blue-700 hover:underline">
          ← Шаблоны
        </Link>
        <h1 className="text-2xl font-semibold">{template.name}</h1>
        {template.archived && <span className="rounded bg-slate-200 px-2 text-sm">в архиве</span>}
      </div>
      <p className="mb-4 text-slate-600">
        {template.docKind} · клиент: {CLIENT_TYPE_LABELS[template.clientType]}
      </p>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-lg font-semibold">Поля формы</h2>
        {groups.map((g) => (
          <div key={g} className="mb-4">
            <h3 className="mb-2 text-sm font-medium text-slate-500">{g}</h3>
            {Object.entries(settings)
              .filter(([, s]) => s.group === g)
              .map(([key, s]) => (
                <div key={key} className="mb-2 grid grid-cols-[1fr_140px] items-center gap-3 md:grid-cols-[180px_1fr_160px]">
                  <code className="hidden text-sm text-slate-500 md:block">{key}</code>
                  <input
                    className={inputClass}
                    value={s.label}
                    disabled={!canEdit}
                    onChange={(e) => setSettings({ ...settings, [key]: { ...s, label: e.target.value } })}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={s.required}
                      disabled={!canEdit}
                      onChange={(e) => setSettings({ ...settings, [key]: { ...s, required: e.target.checked } })}
                    />
                    обязательное
                  </label>
                </div>
              ))}
          </div>
        ))}
        {canEdit && <Button onClick={saveSettings}>Сохранить настройки</Button>}
      </section>

      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-lg font-semibold">Версии файла</h2>
        <ul className="mb-4 space-y-1">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center gap-3">
              <span>
                {new Date(v.uploadedAt).toLocaleString('ru-RU')} · {v.uploadedBy?.name ?? '—'}
              </span>
              {v.id === template.currentVersionId && (
                <span className="rounded bg-blue-50 px-2 text-sm text-blue-800">текущая</span>
              )}
              <a href={`/api/templates/${id}/versions/${v.id}/file`} className="text-blue-700 hover:underline">
                скачать
              </a>
            </li>
          ))}
        </ul>
        {canEdit && (
          <>
            <label className="mb-4 block text-sm">
              <span className="mb-1 block font-medium">Загрузить новую версию (.docx)</span>
              <input type="file" accept=".docx" onChange={(e) => onVersionFile(e.target.files?.[0] ?? null)} />
            </label>
            {versionInspect && (
              <>
                <InspectView result={versionInspect} />
                <NewFieldsEditor fields={newFields} onChange={setNewFields} />
                <Button onClick={uploadVersion} disabled={!versionReady}>
                  Заменить файл
                </Button>
              </>
            )}
          </>
        )}
      </section>

      {canEdit && (
        <Button variant={template.archived ? 'secondary' : 'danger'} onClick={toggleArchive}>
          {template.archived ? 'Вернуть из архива' : 'Удалить (в архив)'}
        </Button>
      )}
    </div>
  );
}
