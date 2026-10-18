import { GROUP_LABELS, VARIABLES, validateClientData, validateInn, type VariableGroup } from '@doxgener/core';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { useAuth } from '../../auth';
import { Alert, Button, inputClass } from '../../ui';

type Source = 'manual' | 'dadata';
type Client = {
  id: string;
  type: 'ooo' | 'ip';
  data: Record<string, string>;
  sources: Record<string, Source>;
};
type Doc = { id: string; number: string; docDate: string; templateVersion: { template: { name: string } } };
type Lookup =
  | { available: false; message: string }
  | { available: true; found: false }
  | { available: true; found: true; type?: 'ooo' | 'ip'; values: Record<string, string>; warning?: string | null };

const GROUPS: VariableGroup[] = ['client', 'signer', 'bank', 'ip'];
const SOURCE_LABELS: Record<Source, string> = { manual: 'вручную', dadata: 'DaData' };

// Создание (/clients/new) и карточка с правкой (/clients/:id).
export function ClientFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { me } = useAuth();
  const [type, setType] = useState<'ooo' | 'ip'>('ooo');
  const [values, setValues] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, Source>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'info' | 'warning'; text: string } | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isNew) return;
    api<{ client: Client; documents: Doc[] }>(`/clients/${id}`)
      .then(({ client, documents }) => {
        setType(client.type);
        setValues(client.data);
        setSources(client.sources);
        setDocuments(documents);
      })
      .catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, [id, isNew]);

  const setField = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSources((s) => ({ ...s, [key]: 'manual' }));
  };

  // Значения из DaData заполняют только пустые поля — ручной ввод главнее.
  const applyLookup = (found: Record<string, string>) => {
    setValues((v) => {
      const next = { ...v };
      const nextSources: Record<string, Source> = {};
      for (const [k, val] of Object.entries(found)) {
        if (!next[k]?.trim()) {
          next[k] = val;
          nextSources[k] = 'dadata';
        }
      }
      setSources((s) => ({ ...s, ...nextSources }));
      return next;
    });
  };

  async function findByInn() {
    const inn = values.client_inn?.trim() ?? '';
    const err = validateInn(inn);
    if (err) return setErrors((e) => ({ ...e, client_inn: err }));
    setMessage(null);
    setDuplicateId(null);
    const existing = await api<{ clients: { id: string; name: string }[] }>(`/clients?inn=${inn}`);
    if (existing.clients[0] && existing.clients[0].id !== id) {
      setDuplicateId(existing.clients[0].id);
      return setMessage({ tone: 'warning', text: `Клиент с этим ИНН уже есть: ${existing.clients[0].name}` });
    }
    const res = await api<Lookup>(`/lookup/inn/${inn}`);
    if (!res.available) return setMessage({ tone: 'info', text: res.message });
    if (!res.found) return setMessage({ tone: 'info', text: 'В DaData не найдено — заполните вручную' });
    if (res.type) setType(res.type);
    applyLookup(res.values);
    if (res.warning) setMessage({ tone: 'warning', text: res.warning });
  }

  async function onBikBlur() {
    const bik = values.client_bik?.trim() ?? '';
    if (!/^\d{9}$/.test(bik)) return;
    try {
      const res = await api<Lookup>(`/lookup/bik/${bik}`);
      if (res.available && res.found) applyLookup(res.values);
    } catch {
      // Банк не подтянулся — поля заполнят руками.
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setDuplicateId(null);
    const found = validateClientData(type, values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (isNew) {
        const { client } = await api<{ client: Client }>('/clients', { body: { type, data: values, sources } });
        navigate(`/clients/${client.id}`, { replace: true });
      } else {
        // Очищенное поле отправляем как null — иначе пустая строка не перекроет сохранённое значение.
        const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() ? v : null]));
        const { client } = await api<{ client: Client }>(`/clients/${id}`, {
          method: 'PATCH',
          body: { type, data, sources, acceptDadata: Object.keys(sources).filter((k) => sources[k] === 'dadata') },
        });
        setValues(client.data);
        setSources(client.sources);
        setMessage({ tone: 'info', text: 'Сохранено' });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'duplicate_inn') setDuplicateId(String(err.body.existingClientId));
      if (err instanceof ApiError && err.body.fields) setErrors(err.body.fields as Record<string, string>);
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!confirm('Удалить клиента? Документы останутся в реестре.')) return;
    await api(`/clients/${id}`, { method: 'DELETE' });
    navigate('/clients');
  }

  const fields = VARIABLES.filter((v) => v.source === 'client' && v.key !== 'client_type');

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-3xl">
      <div className="mb-4 flex items-center gap-3">
        <Link to="/clients" className="text-blue-700 hover:underline">
          ← Клиенты
        </Link>
        <h1 className="text-2xl font-semibold">{isNew ? 'Новый клиент' : values.client_short_name || 'Клиент'}</h1>
      </div>

      {message && (
        <Alert tone={message.tone}>
          {message.text}{' '}
          {duplicateId && (
            <Link to={`/clients/${duplicateId}`} className="font-medium underline">
              Открыть существующего
            </Link>
          )}
        </Alert>
      )}

      <div className="mb-4 flex gap-2">
        {(['ooo', 'ip'] as const).map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setType(t)}
            className={`rounded-lg border px-4 py-1.5 ${type === t ? 'border-blue-500 bg-blue-50 text-blue-800' : 'border-slate-300 bg-white'}`}
          >
            {t === 'ooo' ? 'ООО' : 'ИП'}
          </button>
        ))}
      </div>

      {GROUPS.filter((g) => g !== 'ip' || type === 'ip').map((group) => (
        <fieldset key={group} className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
          <legend className="px-1 font-medium">{GROUP_LABELS[group]}</legend>
          <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
            {fields
              .filter((f) => f.group === group && !(type === 'ip' && f.key === 'client_kpp'))
              .map((f) => (
                <label key={f.key} className="mb-3 block">
                  <span className="mb-1 flex items-center gap-2 text-sm font-medium">
                    {f.label}
                    {values[f.key] && sources[f.key] && (
                      <span className="rounded bg-slate-100 px-1.5 text-xs font-normal text-slate-500">
                        {SOURCE_LABELS[sources[f.key]!]}
                      </span>
                    )}
                  </span>
                  <div className="flex gap-2">
                    <input
                      className={`${inputClass} ${errors[f.key] ? 'border-red-400' : ''}`}
                      value={values[f.key] ?? ''}
                      onChange={(e) => setField(f.key, e.target.value)}
                      onBlur={f.key === 'client_bik' ? onBikBlur : undefined}
                    />
                    {f.key === 'client_inn' && (
                      <Button type="button" variant="secondary" onClick={() => findByInn().catch((e) => setMessage({ tone: 'error', text: errorText(e) }))}>
                        DaData
                      </Button>
                    )}
                  </div>
                  {errors[f.key] && <span className="mt-1 block text-sm text-red-600">{errors[f.key]}</span>}
                </label>
              ))}
          </div>
        </fieldset>
      ))}

      <div className="mb-8 flex gap-3">
        <Button type="submit" disabled={busy}>
          {isNew ? 'Создать клиента' : 'Сохранить'}
        </Button>
        {!isNew && me?.user.role !== 'staff' && (
          <Button type="button" variant="danger" onClick={onDelete}>
            Удалить
          </Button>
        )}
      </div>

      {!isNew && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Документы клиента</h2>
          {documents.length ? (
            <ul className="list-inside list-disc text-slate-700">
              {documents.map((d) => (
                <li key={d.id}>
                  № {d.number} от {new Date(d.docDate).toLocaleDateString('ru-RU')} — {d.templateVersion.template.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Документов пока нет</p>
          )}
        </section>
      )}
    </form>
  );
}
