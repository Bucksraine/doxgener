import { GROUP_LABELS, VARIABLES, validateClientData, validateInn, type QuickParseResult, type VariableGroup } from '@doxgener/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { useAuth } from '../../auth';
import { requisiteSpec } from '../../components/CellsInput';
import { DocField, type FieldSource } from '../../components/DocField';
import { downloadFile } from '../../download';
import { Alert, Badge, Button, Card } from '../../ui';
import { QuickInput, type QuickOutcome } from '../new-document/QuickInput';

type Client = {
  id: string;
  type: 'ooo' | 'ip';
  data: Record<string, string>;
  sources: Record<string, 'manual' | 'dadata'>;
  createdAt: string;
  updatedAt: string;
};
type Doc = { id: string; number: string; docDate: string; templateVersion: { template: { name: string } } };
type Lookup =
  | { available: false; message: string }
  | { available: true; found: false }
  | { available: true; found: true; type?: 'ooo' | 'ip'; values: Record<string, string>; warning?: string | null };
type Diff = { key: string; was: string; now: string; take: boolean };

const GROUPS: VariableGroup[] = ['client', 'signer', 'bank', 'ip'];
const FIELDS = VARIABLES.filter((v) => v.source === 'client' && v.key !== 'client_type');
const WIDE = new Set(['client_full_name', 'client_legal_address', 'client_postal_address', 'client_registration_address', 'client_passport_issued_by', 'client_bank_name', 'client_account', 'client_corr_account']);
const labelOf = (k: string) => VARIABLES.find((v) => v.key === k)?.label ?? k;

// «Обновить из DaData» (раздел 7 ТЗ, правило 3): было / стало по каждому полю, человек выбирает, что принять.
function DadataDiff({ diffs, warning, onApply, onClose }: { diffs: Diff[]; warning?: string | null; onApply: (keys: Diff[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState(diffs);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-2xl animate-[dx-rise_.2s_ease_both] rounded-2xl border border-line bg-card p-6 shadow-[0_24px_60px_rgb(var(--shadow)/0.25)]" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Обновить из DaData</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          {rows.length ? 'Отметьте, что принять. Ручные правки без отметки не изменятся.' : 'Данные в карточке совпадают с DaData — обновлять нечего.'}
        </p>
        {warning && <Alert tone="error">{warning}</Alert>}
        {rows.length > 0 && (
          <div className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {rows.map((r, i) => (
              <label key={r.key} className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-canvas">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--brand-600)]"
                  checked={r.take}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, take: e.target.checked } : x)))}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{labelOf(r.key)}</div>
                  <div className="mt-0.5 grid gap-x-4 text-sm md:grid-cols-2">
                    <div className="truncate text-muted">
                      было: <span className={r.was ? 'line-through decoration-faint' : ''}>{r.was || '— пусто —'}</span>
                    </div>
                    <div className="truncate text-ink">стало: {r.now}</div>
                  </div>
                </div>
              </label>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {rows.length ? 'Отмена' : 'Закрыть'}
          </Button>
          {rows.length > 0 && (
            <Button onClick={() => onApply(rows.filter((r) => r.take))} disabled={!rows.some((r) => r.take)}>
              Принять отмеченное
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// Карточка клиента (F-5): все поля с источниками, история документов. Создание — /clients/new.
export function ClientFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { me } = useAuth();
  const [type, setType] = useState<'ooo' | 'ip'>('ooo');
  const [values, setValues] = useState<Record<string, string>>({});
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const [saved, setSaved] = useState<{ type: 'ooo' | 'ip'; values: Record<string, string> }>({ type: 'ooo', values: {} });
  const [sources, setSources] = useState<Record<string, FieldSource>>({});
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [meta, setMeta] = useState<{ createdAt: string; updatedAt: string } | null>(null);
  const [diff, setDiff] = useState<{ rows: Diff[]; warning?: string | null } | null>(null);
  const [outcome, setOutcome] = useState<QuickOutcome>(null);
  const [undo, setUndo] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  function apply(client: Client) {
    setType(client.type);
    setValues(client.data);
    setSaved({ type: client.type, values: client.data });
    setSources(client.sources);
    setAccepted(new Set());
    setMeta({ createdAt: client.createdAt, updatedAt: client.updatedAt });
  }

  useEffect(() => {
    if (isNew) return;
    api<{ client: Client; documents: Doc[] }>(`/clients/${id}`)
      .then(({ client, documents }) => {
        apply(client);
        setDocuments(documents);
      })
      .catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, [id, isNew]);

  const set = (k: string, v: string, source: FieldSource = 'manual') => {
    setValues((x) => ({ ...x, [k]: v }));
    setSources((s) => ({ ...s, [k]: source }));
    setMessage(null);
  };

  // Список заполненного считаем сразу по актуальным значениям (ref), а не внутри отложенного setValues —
  // иначе к моменту показа итога он ещё пуст и быстрый ввод пишет «Ничего нового».
  const fillEmpty = (found: Record<string, string>, source: FieldSource) => {
    const current = valuesRef.current;
    const add = Object.fromEntries(
      Object.entries(found).filter(([k, v]) => FIELDS.some((f) => f.key === k) && v?.trim() && !current[k]?.trim()),
    );
    const filled = Object.keys(add);
    if (!filled.length) return filled;
    valuesRef.current = { ...current, ...add };
    setValues((x) => ({ ...x, ...add }));
    setSources((s) => ({ ...s, ...Object.fromEntries(filled.map((k) => [k, source])) }));
    return filled;
  };

  // Дубль ИНН видно сразу, ещё до сохранения (F-6).
  async function checkDuplicate(inn: string) {
    if (validateInn(inn)) return;
    const r = await api<{ clients: { id: string; name: string }[] }>(`/clients?inn=${inn}`).catch(() => null);
    const other = r?.clients.find((c) => c.id !== id);
    setDuplicateId(other?.id ?? null);
    if (other) setMessage({ tone: 'info', text: `Клиент с этим ИНН уже есть: ${other.name}` });
  }

  async function lookupInn(inn: string) {
    const res = await api<Lookup>(`/lookup/inn/${inn}`).catch(() => null);
    if (res?.available && res.found) {
      if (res.type && isNew) setType(res.type);
      fillEmpty(res.values, 'dadata');
    }
  }

  function applyQuick(r: QuickParseResult) {
    setUndo(values);
    if (r.clientType && isNew) setType(r.clientType);
    const filled = fillEmpty(r.values, 'quick');
    setOutcome({ labels: filled.map(labelOf), asked: 0 });
    if (r.values.client_inn && !values.client_inn) {
      void checkDuplicate(r.values.client_inn);
      void lookupInn(r.values.client_inn);
    }
  }

  async function openDadataDiff() {
    const inn = values.client_inn?.trim() ?? '';
    const res = await api<Lookup>(`/lookup/inn/${inn}`).catch((e) => ({ available: false as const, message: errorText(e) }));
    if (!res.available) return setMessage({ tone: 'info', text: res.message });
    if (!res.found) return setMessage({ tone: 'info', text: 'В DaData этот ИНН не найден' });
    const rows = Object.entries(res.values)
      .filter(([k, v]) => FIELDS.some((f) => f.key === k) && v.trim() !== (values[k] ?? '').trim())
      // Пустое в карточке — отмечаем сразу; поверх существующего — только по решению человека.
      .map(([k, v]) => ({ key: k, was: values[k] ?? '', now: v, take: !values[k]?.trim() }));
    setDiff({ rows, warning: res.warning });
  }

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    for (const [k, msg] of Object.entries(validateClientData(type, values))) if (values[k]?.trim()) e[k] = msg;
    return { ...e, ...serverErrors };
  }, [values, type, serverErrors]);

  const dirty = isNew ? Object.values(values).some((v) => v.trim()) : type !== saved.type || JSON.stringify(values) !== JSON.stringify(saved.values);
  const name = values.client_short_name || values.client_full_name || '';

  async function save() {
    setMessage(null);
    setServerErrors({});
    setDuplicateId(null);
    const found = validateClientData(type, values);
    if (Object.keys(found).length) {
      setServerErrors(found);
      document.querySelector(`[data-field="${Object.keys(found)[0]}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const sendSources = Object.fromEntries(Object.entries(sources).map(([k, s]) => [k, s === 'quick' || s === 'client_db' ? 'manual' : s]));
    setBusy(true);
    try {
      if (isNew) {
        const data = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()));
        const { client } = await api<{ client: Client }>('/clients', { body: { type, data, sources: sendSources } });
        navigate(`/clients/${client.id}`, { replace: true });
      } else {
        // Очищенное поле отправляем как null — иначе пустая строка не перекроет сохранённое значение.
        const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() ? v : null]));
        const { client } = await api<{ client: Client }>(`/clients/${id}`, {
          method: 'PATCH',
          body: { type, data, sources: sendSources, acceptDadata: [...accepted] },
        });
        apply(client);
        setMessage({ tone: 'success', text: 'Сохранено' });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'duplicate_inn') setDuplicateId(String(err.body.existingClientId));
      if (err instanceof ApiError && err.body.fields) setServerErrors(err.body.fields as Record<string, string>);
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Удалить клиента «${name}»? Документы останутся в реестре.`)) return;
    await api(`/clients/${id}`, { method: 'DELETE' });
    navigate('/clients');
  }

  return (
    <div className="mx-auto max-w-6xl pb-24">
      <Link to="/clients" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5l-5 5 5 5" />
        </svg>
        Клиенты
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-[26px] font-semibold tracking-tight">{isNew ? 'Новый клиент' : name || 'Клиент'}</h1>
        {!isNew && <Badge tone={type === 'ip' ? 'neutral' : 'brand'}>{type === 'ip' ? 'ИП' : 'ООО'}</Badge>}
        <div className="ml-auto flex gap-2">
          {!isNew && !validateInn(values.client_inn ?? '') && (
            <Button variant="secondary" onClick={() => void openDadataDiff()}>
              Обновить из DaData
            </Button>
          )}
          {!isNew && me?.user.role !== 'staff' && (
            <Button variant="danger" onClick={remove}>
              Удалить
            </Button>
          )}
        </div>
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="mb-4">
            <QuickInput
              onParsed={applyQuick}
              onUndo={() => {
                if (undo) setValues(undo);
                setOutcome(null);
              }}
              outcome={outcome}
            />
          </div>
          {isNew && (
            <div className="mb-4 inline-flex rounded-xl border border-line bg-card p-1">
              {(['ooo', 'ip'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${type === t ? 'bg-brand-600 text-white shadow-sm' : 'text-muted hover:text-ink'}`}
                >
                  {t === 'ooo' ? 'ООО' : 'ИП'}
                </button>
              ))}
            </div>
          )}
          {GROUPS.filter((g) => g !== 'ip' || type === 'ip').map((g) => (
            <Card key={g} className="mb-4 p-5">
              <h2 className="mb-4 text-[15px] font-semibold">{GROUP_LABELS[g]}</h2>
              <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
                {FIELDS.filter((f) => f.group === g && !(type === 'ip' && f.key === 'client_kpp')).map((f) => (
                  // Реквизиты клеточками — на всю ширину: в половину колонки 13–20 клеток не помещаются.
                  <div key={f.key} className={WIDE.has(f.key) || requisiteSpec(f.key, type) ? 'md:col-span-2' : ''}>
                    <DocField
                      fieldKey={f.key}
                      label={f.label}
                      required={f.key === 'client_inn' || f.key === 'client_short_name'}
                      value={values[f.key] ?? ''}
                      source={sources[f.key]}
                      clientType={type}
                      values={values}
                      error={errors[f.key]}
                      type={f.type}
                      onChange={(v) => set(f.key, v)}
                      onBlur={
                        f.key === 'client_inn'
                          ? () => void checkDuplicate(values.client_inn ?? '')
                          : f.key === 'client_bik'
                            ? () =>
                                void api<Lookup>(`/lookup/bik/${values.client_bik}`)
                                  .then((r) => r.available && r.found && fillEmpty(r.values, 'dadata'))
                                  .catch(() => {})
                            : undefined
                      }
                    />
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>

        {!isNew && (
          <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
            <Card className="overflow-hidden">
              <div className="flex items-center border-b border-line px-5 py-3">
                <h2 className="text-[15px] font-semibold">Документы</h2>
                <span className="ml-2 text-sm text-faint">{documents.length || ''}</span>
              </div>
              {documents.length ? (
                <div className="divide-y divide-line">
                  {documents.map((d) => (
                    <div key={d.id} className="px-5 py-3">
                      <div className="flex items-baseline gap-2">
                        <span className="font-medium tabular-nums">№ {d.number}</span>
                        <span className="text-xs text-muted">{new Date(d.docDate).toLocaleDateString('ru-RU')}</span>
                      </div>
                      <div className="truncate text-sm text-muted">{d.templateVersion.template.name}</div>
                      <div className="mt-1 flex gap-3 text-sm">
                        <button onClick={() => downloadFile(`/documents/${d.id}/file`)} className="text-muted hover:text-ink">
                          Скачать
                        </button>
                        <Link to={`/?from=${d.id}`} className="text-brand-700 hover:underline">
                          Перевыпустить
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="px-5 py-6 text-sm text-muted">Документов с этим клиентом пока нет</p>
              )}
            </Card>
            {meta && (
              <p className="px-1 text-xs text-faint">
                Добавлен {new Date(meta.createdAt).toLocaleDateString('ru-RU')} · изменён {new Date(meta.updatedAt).toLocaleDateString('ru-RU')}
              </p>
            )}
          </aside>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-card/90 px-4 py-3 backdrop-blur-md md:left-16 md:px-8 xl:left-60">
        <span className="text-sm text-muted">{dirty ? 'Есть несохранённые изменения' : isNew ? 'Заполните ИНН и наименование' : 'Все изменения сохранены'}</span>
        <Button className="ml-auto" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Сохраняем…' : isNew ? 'Добавить клиента' : 'Сохранить'}
        </Button>
      </div>

      {diff && (
        <DadataDiff
          diffs={diff.rows}
          warning={diff.warning}
          onClose={() => setDiff(null)}
          onApply={(rows) => {
            for (const r of rows) set(r.key, r.now, 'dadata');
            setAccepted((a) => new Set([...a, ...rows.map((r) => r.key)]));
            setDiff(null);
            setMessage({ tone: 'info', text: `Принято из DaData: ${rows.length}. Не забудьте сохранить.` });
          }}
        />
      )}
    </div>
  );
}
