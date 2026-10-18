import { validateClientData, type ClientKind } from '@doxgener/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { DocField, fieldType, type FieldSource } from '../../components/DocField';
import { downloadFile } from '../../download';
import { Alert, Button, Card, inputClass } from '../../ui';
import { ClientPicker, type ClientHit } from './ClientPicker';
import { DocPreview } from './DocPreview';
import { Stamp } from './Stamp';

type FieldSetting = { label: string; required: boolean; group: string };
type TemplateRow = { id: string; name: string; docKind: string; clientType: 'ooo' | 'ip' | 'any' };
type TemplateDetail = TemplateRow & { fieldSettings: Record<string, FieldSetting> };
type Lookup =
  | { available: false; message: string }
  | { available: true; found: false }
  | { available: true; found: true; type?: ClientKind; values: Record<string, string>; warning?: string | null };

const GROUP_ORDER = ['Документ', 'Клиент', 'Подписант', 'Банк', 'Только ИП', 'Поля фирмы'];
const today = () => new Date().toISOString().slice(0, 10);
const ruDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('.') : iso);

export function NewDocumentPage() {
  const [params] = useSearchParams();
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [customTypes, setCustomTypes] = useState<Record<string, string>>({});
  const [client, setClient] = useState<ClientHit | null>(null);
  const [manual, setManual] = useState(false);
  const [clientType, setClientType] = useState<ClientKind>('ooo');
  const [values, setValues] = useState<Record<string, string>>({ doc_date: today() });
  const [sources, setSources] = useState<Record<string, FieldSource>>({});
  const [suggested, setSuggested] = useState('');
  const [saveToClient, setSaveToClient] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Blob | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ templates: TemplateRow[] }>('/templates').then((r) => setTemplates(r.templates)).catch(() => setTemplates([]));
    api<{ fields: { key: string; type: string }[] }>('/custom-fields')
      .then((r) => setCustomTypes(Object.fromEntries(r.fields.map((f) => [f.key, f.type]))))
      .catch(() => setCustomTypes({}));
    api<{ number: string }>('/documents/next-number').then((r) => setSuggested(r.number)).catch(() => setSuggested(''));
  }, []);

  const chooseTemplate = useCallback(async (id: string) => {
    const r = await api<{ template: TemplateDetail }>(`/templates/${id}`);
    setTemplate(r.template);
    setDone(null);
    if (r.template.clientType !== 'any') setClientType(r.template.clientType);
  }, []);

  // Перевыпуск из реестра: /?from=<id документа> — форма заполняется снимком того документа.
  useEffect(() => {
    const from = params.get('from');
    if (!from) return;
    api<{ document: { template: { id: string }; clientId: string | null; data: { formValues: Record<string, string>; clientType: ClientKind } } }>(
      `/documents/${from}`,
    )
      .then(async ({ document: d }) => {
        await chooseTemplate(d.template.id);
        const { doc_number: _, ...rest } = d.data.formValues;
        setValues({ ...rest, doc_date: today() });
        setSources(Object.fromEntries(Object.keys(rest).map((k) => [k, 'client_db' as FieldSource])));
        setClientType(d.data.clientType);
        if (d.clientId) setClient({ id: d.clientId, name: rest.client_short_name ?? 'Клиент', inn: rest.client_inn ?? '', type: d.data.clientType });
        else setManual(true);
        setNotice({ tone: 'info', text: 'Форма заполнена данными документа из реестра. Номер будет новый.' });
      })
      .catch((e) => setNotice({ tone: 'error', text: errorText(e) }));
  }, [params, chooseTemplate]);

  const settings = template?.fieldSettings ?? {};
  const keys = Object.keys(settings);
  const visible = keys.filter((k) => !(clientType === 'ip' && k === 'client_kpp'));

  const setField = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSources((s) => ({ ...s, [key]: 'manual' }));
    setDone(null);
  };

  // Данные из базы и DaData заполняют только пустые поля — ручной ввод главнее (раздел 7 ТЗ).
  const fillEmpty = (found: Record<string, string>, source: FieldSource) => {
    setValues((v) => {
      const next = { ...v };
      const added: Record<string, FieldSource> = {};
      for (const [k, val] of Object.entries(found)) {
        if (!next[k]?.trim() && val) {
          next[k] = val;
          added[k] = source;
        }
      }
      setSources((s) => ({ ...s, ...added }));
      return next;
    });
  };

  async function pickClient(c: ClientHit) {
    setClient(c);
    setManual(false);
    const r = await api<{ client: { type: ClientKind; data: Record<string, string> } }>(`/clients/${c.id}`);
    if (template?.clientType === 'any' || !template) setClientType(r.client.type);
    fillEmpty(r.client.data, 'client_db');
  }

  async function findInDadata(inn: string) {
    setManual(true);
    setClient(null);
    setValues((v) => ({ ...v, client_inn: inn }));
    setSources((s) => ({ ...s, client_inn: 'manual' }));
    const res = await api<Lookup>(`/lookup/inn/${inn}`);
    if (!res.available) return setNotice({ tone: 'info', text: res.message });
    if (!res.found) return setNotice({ tone: 'info', text: 'В DaData не найдено — заполните поля вручную' });
    if (res.type && template?.clientType !== 'ooo' && template?.clientType !== 'ip') setClientType(res.type);
    fillEmpty(res.values, 'dadata');
    setNotice(res.warning ? { tone: 'warning', text: res.warning } : null);
  }

  async function onBikBlur() {
    const bik = values.client_bik ?? '';
    if (!/^\d{9}$/.test(bik)) return;
    const res = await api<Lookup>(`/lookup/bik/${bik}`).catch(() => null);
    if (res?.available && res.found) fillEmpty(res.values, 'dadata');
  }

  // Ошибки формы: пустые обязательные и неверный формат заполненных реквизитов.
  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    for (const [k, msg] of Object.entries(validateClientData(clientType, values))) {
      if (values[k]?.trim() && keys.includes(k)) e[k] = msg;
    }
    return { ...e, ...serverErrors };
  }, [values, clientType, keys, serverErrors]);
  const missing = visible.filter((k) => settings[k]!.required && !values[k]?.trim() && !(k === 'doc_number' && suggested));

  const body = () => ({
    templateId: template!.id,
    clientId: client?.id ?? null,
    clientType,
    values: Object.fromEntries(visible.filter((k) => values[k]?.trim()).map((k) => [k, values[k]!.trim()])),
    sources,
    saveToClient,
  });

  // Предпросмотр через секунду после остановки ввода.
  useEffect(() => {
    if (!template) return;
    const t = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch('/api/documents/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body()),
        });
        if (!res.ok) return;
        setWarnings(JSON.parse(decodeURIComponent(res.headers.get('x-doxgener-warnings') ?? '%5B%5D')));
        setPreview(await res.blob());
      } finally {
        setPreviewLoading(false);
      }
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, values, clientType]);

  function scrollToFirstMissing() {
    const key = missing[0];
    if (!key) return;
    const el = formRef.current?.querySelector(`[data-field="${key}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (el?.querySelector('input') as HTMLInputElement | null)?.focus();
  }

  async function generate() {
    if (missing.length || Object.keys(errors).length) return scrollToFirstMissing();
    setBusy(true);
    setServerErrors({});
    setNotice(null);
    try {
      const r = await api<{ document: { id: string; number: string; clientId: string | null }; warnings: string[] }>('/documents', {
        body: body(),
      });
      await downloadFile(`/documents/${r.document.id}/file`);
      setDone({ id: r.document.id, number: r.document.number });
      if (r.warnings.length) setWarnings(r.warnings);
      api<{ number: string }>('/documents/next-number').then((n) => setSuggested(n.number)).catch(() => {});
    } catch (e) {
      if (e instanceof ApiError && e.body.fields) setServerErrors(e.body.fields as Record<string, string>);
      setNotice({ tone: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setValues({ doc_date: today() });
    setSources({});
    setClient(null);
    setManual(false);
    setDone(null);
    setNotice(null);
    setServerErrors({});
  }

  const groups = GROUP_ORDER.map((g) => ({ g, keys: visible.filter((k) => settings[k]!.group === g) }))
    .concat([{ g: 'Прочее', keys: visible.filter((k) => !GROUP_ORDER.includes(settings[k]!.group)) }])
    .filter((x) => x.keys.length);

  return (
    <div className="-mx-8 -my-7 flex h-screen flex-col">
      <div className="flex min-h-0 flex-1 gap-5 px-8 pt-7">
        {/* Слева: шаблон и клиент */}
        <aside className="flex w-64 shrink-0 flex-col gap-5 overflow-y-auto pb-6">
          <div>
            <h1 className="text-[26px] font-semibold tracking-tight">Новый документ</h1>
            <p className="mt-0.5 text-sm text-muted">Шаблон, клиент — и документ готов</p>
          </div>
          <section>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Шаблон</div>
            <div className="flex flex-col gap-1.5">
              {templates.map((t) => (
                <button
                  key={t.id}
                  onClick={() => chooseTemplate(t.id)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition ${
                    template?.id === t.id ? 'border-brand-600 bg-brand-50 shadow-sm' : 'border-line bg-white hover:border-brand-200'
                  }`}
                >
                  <div className="text-[15px] font-medium leading-snug">{t.name}</div>
                  <div className="mt-0.5 text-xs text-muted">
                    {t.docKind} · {t.clientType === 'any' ? 'ООО и ИП' : t.clientType === 'ip' ? 'ИП' : 'ООО'}
                  </div>
                </button>
              ))}
              {!templates.length && (
                <p className="text-sm text-muted">
                  Шаблонов нет. <Link to="/templates/new" className="text-brand-700 hover:underline">Загрузить</Link>
                </p>
              )}
            </div>
          </section>
          {template && (
            <section>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Клиент</div>
              <ClientPicker
                selected={client}
                manual={manual}
                onPick={(c) => pickClient(c).catch((e) => setNotice({ tone: 'error', text: errorText(e) }))}
                onDadata={(inn) => findInDadata(inn).catch((e) => setNotice({ tone: 'error', text: errorText(e) }))}
                onManual={() => {
                  setManual(true);
                  setClient(null);
                }}
                onClear={() => {
                  setClient(null);
                  setManual(false);
                }}
              />
              {template.clientType === 'any' && (
                <div className="mt-3 inline-flex rounded-lg border border-line bg-white p-0.5">
                  {(['ooo', 'ip'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setClientType(t)}
                      className={`rounded-md px-3 py-1 text-sm ${clientType === t ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}
                    >
                      {t === 'ooo' ? 'ООО' : 'ИП'}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </aside>

        {/* По центру: форма только из полей шаблона */}
        <div ref={formRef} className="min-w-0 flex-1 overflow-y-auto pb-6">
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
          {!template ? (
            <Card className="flex h-64 items-center justify-center p-8 text-center text-muted">
              Выберите шаблон слева — форма соберётся из его полей
            </Card>
          ) : (
            <>
              <button
                onClick={scrollToFirstMissing}
                className={`sticky top-0 z-10 mb-4 flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left text-sm backdrop-blur ${
                  missing.length ? 'border-amber-200 bg-amber-50/90 text-amber-900' : 'border-emerald-200 bg-emerald-50/90 text-emerald-800'
                }`}
              >
                <span className="font-medium">{missing.length ? `Осталось заполнить: ${missing.length}` : 'Все обязательные поля заполнены'}</span>
                {missing.length > 0 && <span className="ml-auto text-xs">к первому пустому →</span>}
              </button>
              {groups.map(({ g, keys: gk }) => (
                <Card key={g} className="mb-4 p-5">
                  <h2 className="mb-4 text-[15px] font-semibold">{g}</h2>
                  {gk.map((k) =>
                    k === 'doc_number' ? (
                      <div key={k} className="mb-4" data-field={k}>
                        <label className="mb-1.5 block text-sm font-medium" htmlFor="f-doc_number">
                          {settings[k]!.label}
                        </label>
                        <input
                          id="f-doc_number"
                          className={inputClass}
                          placeholder={suggested ? `Авто: ${suggested}` : ''}
                          value={values.doc_number ?? ''}
                          onChange={(e) => setField('doc_number', e.target.value)}
                        />
                        <div className="mt-1 text-xs text-muted">Оставьте пустым — номер присвоится по маске фирмы</div>
                      </div>
                    ) : (
                      <DocField
                        key={k}
                        fieldKey={k}
                        label={settings[k]!.label}
                        required={settings[k]!.required}
                        value={values[k] ?? ''}
                        source={sources[k]}
                        clientType={clientType}
                        values={values}
                        error={errors[k]}
                        type={fieldType(k, customTypes)}
                        onChange={(v) => setField(k, v)}
                        onBlur={k === 'client_bik' ? onBikBlur : undefined}
                      />
                    ),
                  )}
                </Card>
              ))}
            </>
          )}
        </div>

        {/* Справа: живой предпросмотр */}
        <div className="relative hidden min-w-0 flex-1 pb-6 xl:block">
          <DocPreview blob={preview} loading={previewLoading} />
          {done && (
            <div className="pointer-events-none absolute bottom-12 right-8">
              <Stamp number={done.number} date={ruDate(values.doc_date ?? today())} />
            </div>
          )}
        </div>
      </div>

      {/* Внизу: закреплённая панель */}
      {template && (
        <div className="flex items-center gap-4 border-t border-line bg-white/90 px-8 py-3 backdrop-blur">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={saveToClient} onChange={(e) => setSaveToClient(e.target.checked)} className="size-4 accent-brand-600" />
            Сохранить данные в карточку клиента
          </label>
          {warnings.length > 0 && !done && <span className="truncate text-sm text-amber-700">⚠ {warnings.join(' · ')}</span>}
          {done && (
            <span className="text-sm text-ok">
              Документ № {done.number} скачан ·{' '}
              <button className="underline" onClick={() => downloadFile(`/documents/${done.id}/file`)}>
                ещё раз
              </button>{' '}
              ·{' '}
              <button className="underline" onClick={reset}>
                новый документ
              </button>
            </span>
          )}
          <Button
            className="ml-auto"
            size="lg"
            onClick={generate}
            disabled={busy}
            title={missing.length ? `Не заполнено: ${missing.map((k) => settings[k]!.label).join(', ')}` : undefined}
          >
            {busy ? 'Собираем…' : 'Скачать DOCX'}
          </Button>
        </div>
      )}
    </div>
  );
}
