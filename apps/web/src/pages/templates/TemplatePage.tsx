import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { useAuth } from '../../auth';
import { downloadFile } from '../../download';
import { Alert, Badge, Button, Card, inputClass } from '../../ui';
import { DropZone, InspectView, type InspectResult } from './InspectView';
import { NewFieldsEditor, type NewFields } from './NewFieldsEditor';
import { newFieldsFrom } from './TemplateUploadPage';
import { CLIENT_TYPE_LABELS, plural } from './TemplatesPage';

type ClientType = 'ooo' | 'ip' | 'any';
type FieldSetting = { label: string; required: boolean; group: string };
type Template = {
  id: string;
  name: string;
  docKind: string;
  clientType: ClientType;
  archived: boolean;
  currentVersionId: string | null;
  fieldSettings: Record<string, FieldSetting>;
};
type Version = { id: string; uploadedAt: string; uploadedBy: { name: string } | null };
type Draft = { name: string; docKind: string; clientType: ClientType; settings: Record<string, FieldSetting> };

const draftOf = (t: Template): Draft => ({ name: t.name, docKind: t.docKind, clientType: t.clientType, settings: t.fieldSettings });

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? 'bg-brand-600' : 'bg-line'}`}
    >
      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  );
}

// Карточка шаблона (F-9, F-10): подписи и обязательность полей, название, версии файла, архив.
export function TemplatePage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const { me } = useAuth();
  const canEdit = me?.user.role !== 'staff';
  const [template, setTemplate] = useState<Template | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'info' | 'success'; text: string } | null>(
    (location.state as { created?: boolean } | null)?.created ? { tone: 'success', text: 'Шаблон сохранён — им уже можно пользоваться' } : null,
  );
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [versionInspect, setVersionInspect] = useState<InspectResult | null>(null);
  const [newFields, setNewFields] = useState<NewFields>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api<{ template: Template; versions: Version[] }>(`/templates/${id}`);
    setTemplate(r.template);
    setDraft(draftOf(r.template));
    setVersions(r.versions);
  }, [id]);

  useEffect(() => {
    load().catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, [load]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      const r = await api<{ template: Template }>(`/templates/${id}`, {
        method: 'PATCH',
        body: { name: draft.name, docKind: draft.docKind, clientType: draft.clientType, fieldSettings: draft.settings },
      });
      setTemplate(r.template);
      setDraft(draftOf(r.template));
      setMessage({ tone: 'success', text: 'Сохранено' });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive() {
    if (!template!.archived && !confirm(`Убрать «${template!.name}» в архив? Документы по нему останутся в реестре.`)) return;
    try {
      await api(`/templates/${id}`, { method: 'PATCH', body: { archived: !template!.archived } });
      await load();
      setMessage({ tone: 'info', text: template!.archived ? 'Шаблон снова в работе' : 'Шаблон в архиве' });
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  async function onVersionFile(f: File) {
    setVersionFile(f);
    setVersionInspect(null);
    const form = new FormData();
    form.append('file', f);
    try {
      const r = await api<InspectResult>('/templates/inspect', { form });
      setVersionInspect(r);
      setNewFields(newFieldsFrom(r));
    } catch (e) {
      setMessage({ tone: 'error', text: errorText(e) });
    }
  }

  async function uploadVersion() {
    if (!versionFile) return;
    const form = new FormData();
    form.append('file', versionFile);
    form.append('meta', JSON.stringify({ newFields }));
    setBusy(true);
    try {
      await api(`/templates/${id}/versions`, { form });
      setVersionFile(null);
      setVersionInspect(null);
      setMessage({ tone: 'success', text: 'Файл заменён. Настройки полей сохранены, старые документы ссылаются на прежнюю версию.' });
      await load();
    } catch (e) {
      if (e instanceof ApiError && e.body.errors) setVersionInspect((r) => r && { ...r, errors: e.body.errors as InspectResult['errors'] });
      setMessage({ tone: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!template || !draft) return message ? <Alert tone={message.tone}>{message.text}</Alert> : null;

  const settings = draft.settings;
  const keys = Object.keys(settings);
  const groups = [...new Set(keys.map((k) => settings[k]!.group))];
  const required = keys.filter((k) => settings[k]!.required).length;
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(template));
  const versionReady = versionInspect && !versionInspect.errors.length && Object.values(newFields).every((f) => f.label.trim());
  const setField = (key: string, patch: Partial<FieldSetting>) => setDraft({ ...draft, settings: { ...settings, [key]: { ...settings[key]!, ...patch } } });

  return (
    <div className="mx-auto max-w-6xl pb-24">
      <Link to="/templates" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5l-5 5 5 5" />
        </svg>
        Шаблоны
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold tracking-tight">{template.name}</h1>
        <Badge tone={template.clientType === 'ip' ? 'neutral' : 'brand'}>{CLIENT_TYPE_LABELS[template.clientType]}</Badge>
        {template.archived && <Badge>в архиве</Badge>}
        <div className="ml-auto flex gap-2">
          {canEdit && (
            <Button variant={template.archived ? 'secondary' : 'danger'} onClick={toggleArchive}>
              {template.archived ? 'Вернуть из архива' : 'В архив'}
            </Button>
          )}
          {!template.archived && (
            <Link to={`/?template=${id}`} className="rounded-lg bg-brand-600 px-4 py-2 text-[15px] font-medium text-white shadow-sm transition hover:bg-brand-500">
              Создать документ
            </Link>
          )}
        </div>
      </div>

      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card className="p-5">
            <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
              <label className="mb-4 block">
                <span className="mb-1.5 block text-sm font-medium">Название</span>
                <input className={inputClass} value={draft.name} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="mb-4 block">
                <span className="mb-1.5 block text-sm font-medium">Вид документа</span>
                <input className={inputClass} value={draft.docKind} disabled={!canEdit} onChange={(e) => setDraft({ ...draft, docKind: e.target.value })} />
              </label>
            </div>
            <div className="text-sm font-medium">Для каких клиентов</div>
            <div className="mt-1.5 inline-flex rounded-xl border border-line bg-canvas p-1">
              {(['ooo', 'ip', 'any'] as const).map((t) => (
                <button
                  key={t}
                  disabled={!canEdit}
                  onClick={() => setDraft({ ...draft, clientType: t })}
                  className={`rounded-lg px-3.5 py-1.5 text-sm transition ${draft.clientType === t ? 'bg-brand-600 text-white' : 'text-muted hover:bg-card hover:text-ink'}`}
                >
                  {CLIENT_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[15px] font-semibold">Поля формы</h2>
              <p className="mt-0.5 text-sm text-muted">
                {keys.length} {plural(keys.length, 'поле', 'поля', 'полей')}, {required} {plural(required, 'обязательное', 'обязательных', 'обязательных')}. Подпись — то, что
                видит сотрудник в форме; без обязательных договор не выпустить.
              </p>
            </div>
            {groups.map((g) => (
              <div key={g}>
                <div className="flex bg-canvas/60 px-5 py-2 text-xs font-medium uppercase tracking-wide text-faint">
                  {g}
                  <span className="ml-auto normal-case tracking-normal">обязательное</span>
                </div>
                <div className="divide-y divide-line">
                  {keys
                    .filter((k) => settings[k]!.group === g)
                    .map((key) => {
                      const s = settings[key]!;
                      return (
                        <div key={key} className="flex items-center gap-3 px-5 py-2">
                          <div className="min-w-0 flex-1">
                            <input
                              className="w-full rounded-md border border-transparent bg-transparent px-2 py-1 -ml-2 text-[15px] outline-none transition hover:border-line focus:border-brand-500 focus:bg-card focus:ring-3 focus:ring-brand-100 disabled:hover:border-transparent"
                              value={s.label}
                              disabled={!canEdit}
                              onChange={(e) => setField(key, { label: e.target.value })}
                            />
                            <code className="block font-mono text-[12px] text-faint">{`{${key}}`}</code>
                          </div>
                          <Switch checked={s.required} disabled={!canEdit} onChange={(v) => setField(key, { required: v })} />
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </Card>

          {versionFile && (
            <Card className="animate-[dx-rise_.3s_ease_both] space-y-4 p-5">
              <div className="flex items-center">
                <h2 className="text-[15px] font-semibold">Новая версия файла</h2>
                <button
                  className="ml-auto text-sm text-muted hover:text-ink"
                  onClick={() => {
                    setVersionFile(null);
                    setVersionInspect(null);
                  }}
                >
                  Отмена
                </button>
              </div>
              <DropZone file={versionFile} onFile={(f) => void onVersionFile(f)} busy={!versionInspect} />
              {versionInspect && (
                <>
                  <InspectView result={versionInspect} />
                  <NewFieldsEditor fields={newFields} onChange={setNewFields} />
                  <Button onClick={uploadVersion} disabled={!versionReady || busy}>
                    Заменить файл
                  </Button>
                </>
              )}
            </Card>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-3">
              <h2 className="text-[15px] font-semibold">Версии файла</h2>
            </div>
            <ol className="relative px-5 py-3">
              {versions.map((v, i) => {
                const current = v.id === template.currentVersionId;
                return (
                  <li key={v.id} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < versions.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                    <span className={`relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 ${current ? 'border-brand-600 bg-brand-600' : 'border-line bg-card'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 text-sm">
                        <span className={current ? 'font-medium' : ''}>{new Date(v.uploadedAt).toLocaleDateString('ru-RU')}</span>
                        {current && <span className="text-xs text-brand-700">текущая</span>}
                      </div>
                      <div className="flex gap-3 text-xs text-muted">
                        <span className="truncate">{v.uploadedBy?.name ?? 'система'}</span>
                        <button
                          onClick={() => downloadFile(`/templates/${id}/versions/${v.id}/file`).catch((e) => setMessage({ tone: 'error', text: errorText(e) }))}
                          className="ml-auto hover:text-ink"
                        >
                          Скачать
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {canEdit && !versionFile && (
              <label className="block cursor-pointer border-t border-line px-5 py-3 text-sm font-medium text-brand-700 transition hover:bg-canvas">
                Загрузить новую версию
                <input type="file" accept=".docx" className="hidden" onChange={(e) => e.target.files?.[0] && void onVersionFile(e.target.files[0])} />
              </label>
            )}
          </Card>
          <p className="px-1 text-xs text-faint">Старые документы в реестре остаются на той версии файла, по которой выпущены.</p>
        </aside>
      </div>

      {canEdit && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-card/90 px-4 py-3 backdrop-blur-md md:left-16 md:px-8 xl:left-60">
          <span className="text-sm text-muted">{dirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}</span>
          {dirty && (
            <Button variant="ghost" className="ml-auto" onClick={() => setDraft(draftOf(template))}>
              Отменить
            </Button>
          )}
          <Button className={dirty ? '' : 'ml-auto'} onClick={save} disabled={busy || !dirty || !draft.name.trim() || !draft.docKind.trim()}>
            {busy ? 'Сохраняем…' : 'Сохранить'}
          </Button>
        </div>
      )}
    </div>
  );
}
