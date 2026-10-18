import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { Alert, Button, Field, inputClass } from '../../ui';
import { InspectView, type InspectResult } from './InspectView';
import { NewFieldsEditor, type NewFields } from './NewFieldsEditor';

// Загрузка нового шаблона: файл → разбор → подписи новым полям → сохранение (сценарий 4).
export function TemplateUploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [name, setName] = useState('');
  const [docKind, setDocKind] = useState('Договор');
  const [clientType, setClientType] = useState<'ooo' | 'ip' | 'any'>('any');
  const [newFields, setNewFields] = useState<NewFields>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onFile(f: File | null) {
    setFile(f);
    setResult(null);
    setError('');
    if (!f) return;
    if (!name) setName(f.name.replace(/\.docx$/i, ''));
    const form = new FormData();
    form.append('file', f);
    try {
      const r = await api<InspectResult>('/templates/inspect', { form });
      setResult(r);
      setNewFields(Object.fromEntries(r.new.map((t) => [t.key, { label: '', type: 'text' as const }])));
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file || !result) return;
    setError('');
    setBusy(true);
    const form = new FormData();
    form.append('file', file);
    form.append('meta', JSON.stringify({ name, docKind, clientType, newFields }));
    try {
      const { template } = await api<{ template: { id: string } }>('/templates', { form });
      navigate(`/templates/${template.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.body.errors) setResult((r) => r && { ...r, errors: err.body.errors as InspectResult['errors'] });
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const unlabeled = Object.values(newFields).some((f) => !f.label.trim());
  const canSave = !!result && !result.errors.length && !unlabeled && !!name.trim() && !!docKind.trim();

  return (
    <form onSubmit={onSubmit} className="max-w-3xl">
      <div className="mb-4 flex items-center gap-3">
        <Link to="/templates" className="text-blue-700 hover:underline">
          ← Шаблоны
        </Link>
        <h1 className="text-2xl font-semibold">Новый шаблон</h1>
      </div>
      {error && <Alert>{error}</Alert>}

      <label className="mb-6 block rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <span className="mb-2 block text-slate-600">
          Файл Word (.docx) с переменными в фигурных скобках ·{' '}
          <Link to="/templates/guide" className="text-blue-700 hover:underline">
            как разметить
          </Link>
        </span>
        <input type="file" accept=".docx" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      </label>

      {result && (
        <>
          <InspectView result={result} />
          <NewFieldsEditor fields={newFields} onChange={setNewFields} />
          <div className="mb-6 grid grid-cols-1 gap-x-4 md:grid-cols-3">
            <Field label="Название" value={name} onChange={(e) => setName(e.target.value)} />
            <Field label="Вид документа" value={docKind} onChange={(e) => setDocKind(e.target.value)} />
            <label className="mb-4 block">
              <span className="mb-1 block text-sm font-medium">Тип клиента</span>
              <select className={inputClass} value={clientType} onChange={(e) => setClientType(e.target.value as typeof clientType)}>
                <option value="any">Любой</option>
                <option value="ooo">ООО</option>
                <option value="ip">ИП</option>
              </select>
            </label>
          </div>
          <Button type="submit" disabled={!canSave || busy}>
            Сохранить шаблон
          </Button>
        </>
      )}
    </form>
  );
}
