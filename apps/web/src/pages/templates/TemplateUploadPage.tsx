import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { Alert, Button, Card, Field } from '../../ui';
import { DropZone, guideLink, InspectView, type InspectResult } from './InspectView';
import { guessNewField, NewFieldsEditor, type NewFields } from './NewFieldsEditor';
import { CLIENT_TYPE_LABELS, plural } from './TemplatesPage';

type ClientType = 'ooo' | 'ip' | 'any';

// Тип клиента и вид документа — по названию файла: «Договор_ИП», «ДопСогл…».
function guessMeta(fileName: string): { name: string; docKind: string; clientType: ClientType } {
  const name = fileName.replace(/\.docx$/i, '').replace(/[_]+/g, ' ').trim();
  const lower = name.toLowerCase();
  const docKind = /доп/.test(lower) ? 'Дополнительное соглашение' : /акт/.test(lower) ? 'Акт' : 'Договор';
  const clientType: ClientType = /(^|\s)ип(\s|$)/.test(lower) ? 'ip' : /ооо/.test(lower) ? 'ooo' : 'any';
  return { name, docKind, clientType };
}

export function newFieldsFrom(r: InspectResult): NewFields {
  return Object.fromEntries(r.new.map((t) => [t.key, guessNewField(t.key)]));
}

// Загрузка шаблона: файл → разбор → подписи новым полям → название → сохранить (сценарий 4).
export function TemplateUploadPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [name, setName] = useState('');
  const [docKind, setDocKind] = useState('Договор');
  const [clientType, setClientType] = useState<ClientType>('any');
  const [newFields, setNewFields] = useState<NewFields>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'inspect' | 'save' | null>(null);

  async function onFile(f: File) {
    setFile(f);
    setResult(null);
    setError('');
    const meta = guessMeta(f.name);
    setName(meta.name);
    setDocKind(meta.docKind);
    setClientType(meta.clientType);
    const form = new FormData();
    form.append('file', f);
    setBusy('inspect');
    try {
      const r = await api<InspectResult>('/templates/inspect', { form });
      setResult(r);
      setNewFields(newFieldsFrom(r));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  // Файл, брошенный на список шаблонов, приходит через state перехода.
  useEffect(() => {
    const dropped = (location.state as { file?: File } | null)?.file;
    if (dropped) {
      void onFile(dropped);
      navigate('.', { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!file || !result) return;
    setError('');
    setBusy('save');
    const form = new FormData();
    form.append('file', file);
    form.append('meta', JSON.stringify({ name: name.trim(), docKind: docKind.trim(), clientType, newFields }));
    try {
      const { template } = await api<{ template: { id: string } }>('/templates', { form });
      navigate(`/templates/${template.id}`, { state: { created: true } });
    } catch (err) {
      if (err instanceof ApiError && err.body.errors) setResult((r) => r && { ...r, errors: err.body.errors as InspectResult['errors'] });
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  const unlabeled = Object.values(newFields).filter((f) => !f.label.trim()).length;
  const blocker = !result
    ? 'Загрузите файл шаблона'
    : result.errors.length
      ? 'Сначала исправьте ошибки разметки в Word'
      : unlabeled
        ? `Подпишите ${unlabeled} ${plural(unlabeled, 'новое поле', 'новых поля', 'новых полей')}`
        : !name.trim()
          ? 'Укажите название шаблона'
          : '';

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <Link to="/templates" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5l-5 5 5 5" />
        </svg>
        Шаблоны
      </Link>
      <h1 className="text-[26px] font-semibold tracking-tight">Новый шаблон</h1>
      <p className="mb-6 mt-1 text-muted">Загрузите свой договор — мы найдём в нём поля и проверим разметку.</p>

      {error && <Alert>{error}</Alert>}

      <div className="space-y-4">
        <DropZone file={file} onFile={(f) => void onFile(f)} busy={busy === 'inspect'} hint={guideLink} />

        {result && (
          <div className="animate-[dx-rise_.3s_ease_both] space-y-4">
            <InspectView result={result} />
            <NewFieldsEditor fields={newFields} onChange={setNewFields} />
            <Card className="p-5">
              <h3 className="mb-4 text-[15px] font-medium">Как показывать шаблон</h3>
              <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
                <Field label="Название" value={name} onChange={(e) => setName(e.target.value)} placeholder="Договор оказания услуг — ООО" />
                <Field label="Вид документа" value={docKind} onChange={(e) => setDocKind(e.target.value)} />
              </div>
              <div className="text-sm font-medium">Для каких клиентов</div>
              <div className="mt-1.5 inline-flex rounded-xl border border-line bg-canvas p-1">
                {(['ooo', 'ip', 'any'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setClientType(t)}
                    className={`rounded-lg px-3.5 py-1.5 text-sm transition ${clientType === t ? 'bg-brand-600 text-white' : 'text-muted hover:bg-card hover:text-ink'}`}
                  >
                    {CLIENT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-card/90 px-4 py-3 backdrop-blur-md md:left-16 md:px-8 xl:left-60">
        <span className="text-sm text-muted">{blocker || 'Всё готово — шаблон появится в списке и на экране «Новый документ»'}</span>
        <Button className="ml-auto" onClick={save} disabled={!!blocker || !!busy}>
          {busy === 'save' ? 'Сохраняем…' : 'Сохранить шаблон'}
        </Button>
      </div>
    </div>
  );
}
