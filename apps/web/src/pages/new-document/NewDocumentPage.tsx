import { getVariable, validateClientData, type ClientKind, type QuickParseResult } from '@doxgener/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { DocField, fieldType, type FieldSource } from '../../components/DocField';
import { ProgressRing } from '../../components/ProgressRing';
import { downloadFile } from '../../download';
import { Alert, Button, Card, inputClass } from '../../ui';
import { ClientPicker, type ClientHit } from './ClientPicker';
import { DocPreview } from './DocPreview';
import { QuickInput } from './QuickInput';
import { Stamp } from './Stamp';

type FieldSetting = { label: string; required: boolean; group: string };
type TemplateRow = { id: string; name: string; docKind: string; clientType: 'ooo' | 'ip' | 'any' };
type TemplateDetail = TemplateRow & { fieldSettings: Record<string, FieldSetting> };
type Lookup =
  | { available: false; message: string }
  | { available: true; found: false }
  | { available: true; found: true; type?: ClientKind; values: Record<string, string>; warning?: string | null };
type Question = { value: string; key: string; kind: 'which' | 'replace'; current?: string };

const GROUP_ORDER = ['Документ', 'Клиент', 'Подписант', 'Банк', 'Только ИП', 'Поля фирмы'];
const today = () => new Date().toISOString().slice(0, 10);
const ruDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('.') : iso);
// На телефоне быстрый ввод — главный режим: показываем его сразу развёрнутым.
const isPhone = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
const plural = (n: number, [one, few, many]: [string, string, string]) =>
  n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;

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
  const [showPreviewMobile, setShowPreviewMobile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [questions, setQuestions] = useState<Question[]>([]);
  const [quickSummary, setQuickSummary] = useState<string | null>(null);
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

  const flashKeys = (ks: string[]) => {
    if (!ks.length) return;
    setFlash(new Set(ks));
    setTimeout(() => setFlash(new Set()), 1300);
  };

  const setField = (key: string, value: string, source: FieldSource = 'manual') => {
    setValues((v) => ({ ...v, [key]: value }));
    setSources((s) => ({ ...s, [key]: source }));
    setDone(null);
  };

  // Данные из базы и DaData заполняют только пустые поля — ручной ввод главнее (раздел 7 ТЗ).
  const fillEmpty = (found: Record<string, string>, source: FieldSource) => {
    const added: string[] = [];
    setValues((v) => {
      const next = { ...v };
      const addedSources: Record<string, FieldSource> = {};
      for (const [k, val] of Object.entries(found)) {
        if (!next[k]?.trim() && val) {
          next[k] = val;
          addedSources[k] = source;
          added.push(k);
        }
      }
      setSources((s) => ({ ...s, ...addedSources }));
      return next;
    });
    return added;
  };

  async function pickClient(c: ClientHit) {
    setClient(c);
    setManual(false);
    const r = await api<{ client: { type: ClientKind; data: Record<string, string> } }>(`/clients/${c.id}`);
    if (template?.clientType === 'any' || !template) setClientType(r.client.type);
    flashKeys(fillEmpty(r.client.data, 'client_db'));
  }

  async function lookupInn(inn: string, quiet = false) {
    const res = await api<Lookup>(`/lookup/inn/${inn}`).catch(() => null);
    if (!res) return;
    if (!res.available) return quiet ? undefined : setNotice({ tone: 'info', text: res.message });
    if (!res.found) return quiet ? undefined : setNotice({ tone: 'info', text: 'В DaData не найдено — заполните поля вручную' });
    if (res.type && template?.clientType !== 'ooo' && template?.clientType !== 'ip') setClientType(res.type);
    flashKeys(fillEmpty(res.values, 'dadata'));
    if (res.warning) setNotice({ tone: 'warning', text: res.warning });
  }

  async function findInDadata(inn: string) {
    setManual(true);
    setClient(null);
    setField('client_inn', inn);
    await lookupInn(inn);
  }

  async function onBikBlur() {
    const bik = values.client_bik ?? '';
    if (!/^\d{9}$/.test(bik)) return;
    const res = await api<Lookup>(`/lookup/bik/${bik}`).catch(() => null);
    if (res?.available && res.found) flashKeys(fillEmpty(res.values, 'dadata'));
  }

  // Быстрый ввод: пустые поля заполняются сразу, занятые и спорные — вопросом «заменить?» / «это …?».
  function applyQuick(r: QuickParseResult) {
    if (!template) {
      setNotice({ tone: 'info', text: 'Сначала выберите шаблон — тогда станет ясно, какие поля нужны' });
      return;
    }
    if (r.clientType && template.clientType === 'any') setClientType(r.clientType);
    if (!client && !manual) setManual(true);
    const filled: string[] = [];
    const asks: Question[] = [];
    for (const [k, v] of Object.entries(r.values)) {
      if (!keys.includes(k)) continue;
      const current = values[k]?.trim();
      if (!current) {
        setField(k, v);
        filled.push(k);
      } else if (current !== v) asks.push({ key: k, value: v, current, kind: 'replace' });
    }
    for (const a of r.ambiguous) for (const k of a.options) if (keys.includes(k) && !values[k]?.trim()) asks.push({ key: k, value: a.value, kind: 'which' });
    flashKeys(filled);
    setQuestions(asks);
    setQuickSummary(filled.length ? `${filled.length} ${plural(filled.length, ['поле заполнено', 'поля заполнено', 'полей заполнено'])}` : 'Ничего нового не нашлось');
    // Найден ИНН — остальное дотягиваем из DaData (тоже только в пустые поля).
    if (r.values.client_inn && !values.client_inn) void lookupInn(r.values.client_inn, true);
  }

  function answer(q: Question, yes: boolean) {
    if (yes) {
      setField(q.key, q.value);
      flashKeys([q.key]);
    }
    setQuestions((qs) => qs.filter((x) => x !== q));
  }

  // Ошибки формы: неверный формат заполненных реквизитов + ответы сервера.
  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    for (const [k, msg] of Object.entries(validateClientData(clientType, values))) {
      if (values[k]?.trim() && keys.includes(k)) e[k] = msg;
    }
    return { ...e, ...serverErrors };
  }, [values, clientType, keys, serverErrors]);
  const required = visible.filter((k) => settings[k]!.required && !(k === 'doc_number' && suggested));
  const missing = required.filter((k) => !values[k]?.trim());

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
    setQuestions([]);
    setQuickSummary(null);
  }

  const groups = GROUP_ORDER.map((g) => ({ g, keys: visible.filter((k) => settings[k]!.group === g) }))
    .concat([{ g: 'Прочее', keys: visible.filter((k) => !GROUP_ORDER.includes(settings[k]!.group)) }])
    .filter((x) => x.keys.length);
  const labelOf = (k: string) => settings[k]?.label ?? getVariable(k)?.label ?? k;

  const typeLabel = (t: TemplateRow) => (t.clientType === 'any' ? 'ООО и ИП' : t.clientType === 'ip' ? 'ИП' : 'ООО');

  return (
    <div className="-mx-4 -my-5 flex min-h-[calc(100dvh)] flex-col md:-mx-8 md:-my-7 md:h-screen">
      <div className="flex min-h-0 flex-1 flex-col gap-6 px-4 pt-5 md:flex-row md:px-8 md:pt-7">
        {/* Слева: шаблон, клиент, быстрый ввод и форма из полей шаблона */}
        <div ref={formRef} className="@container min-w-0 flex-1 overflow-x-hidden pb-28 md:overflow-y-auto md:pb-6">
          <div className="mb-5">
            <h1 className="text-[26px] font-semibold tracking-tight">Новый документ</h1>
            <p className="mt-0.5 text-sm text-muted">Шаблон и клиент — остальное подставится</p>
          </div>

          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Шаблон</div>
          <div className="mb-5 grid grid-cols-1 gap-2 @md:grid-cols-2 @3xl:grid-cols-3">
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => chooseTemplate(t.id)}
                className={`group relative overflow-hidden rounded-xl border px-3.5 py-3 text-left transition ${
                  template?.id === t.id
                    ? 'border-brand-600 bg-brand-50 shadow-[0_0_0_3px_var(--brand-100)]'
                    : 'border-line bg-card hover:-translate-y-px hover:border-brand-200 hover:shadow-sm'
                }`}
              >
                <div className="pr-6 text-[15px] font-medium leading-snug">{t.name}</div>
                <div className="mt-0.5 text-xs text-muted">
                  {t.docKind} · {typeLabel(t)}
                </div>
                {template?.id === t.id && (
                  <svg className="absolute right-3 top-3 text-brand-600" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 10.5l3.2 3.2L15 7" />
                  </svg>
                )}
              </button>
            ))}
            {!templates.length && (
              <p className="text-sm text-muted">
                Шаблонов нет. <Link to="/templates/new" className="text-brand-700 hover:underline">Загрузить</Link>
              </p>
            )}
          </div>

          {template && (
            <div className="mb-5">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">Клиент</div>
              <div className="flex flex-col gap-3 @lg:flex-row @lg:items-start">
                <div className="min-w-0 flex-1">
                  <ClientPicker
                    selected={client}
                    manual={manual}
                    manualName={values.client_short_name}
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
                </div>
                {template.clientType === 'any' && (
                  <div className="inline-flex shrink-0 self-start rounded-lg border border-line bg-card p-0.5">
                    {(['ooo', 'ip'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setClientType(t)}
                        className={`rounded-md px-3 py-1.5 text-sm transition ${clientType === t ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}
                      >
                        {t === 'ooo' ? 'ООО' : 'ИП'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
          {!template ? (
            <Card className="flex min-h-64 flex-col items-center justify-center gap-2 p-8 text-center">
              <svg width="56" height="56" viewBox="0 0 56 56" fill="none" className="text-brand-300">
                <path d="M16 8h17l9 9v31H16z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M33 8v9h9" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M22 30l8 9M30 30l-8 13c6 2 12 2 17 0" stroke="var(--brand-600)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <div className="font-medium">Выберите шаблон</div>
              <div className="max-w-xs text-sm text-muted">Форма соберётся из его полей, а документ появится справа</div>
            </Card>
          ) : (
            <>
              <div className="mb-3 flex flex-col gap-3">
                <QuickInput onParsed={applyQuick} summary={quickSummary} expanded={isPhone} />
                {questions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {questions.map((q, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-xl border border-brand-200 bg-card px-3 py-1.5 text-sm shadow-sm">
                        <span className="font-mono text-[13px]">{q.value}</span>
                        <span className="text-muted">
                          {q.kind === 'which' ? `— это ${labelOf(q.key)}?` : `— заменить ${labelOf(q.key)} (${q.current})?`}
                        </span>
                        <button onClick={() => answer(q, true)} className="rounded-md bg-brand-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-brand-500">
                          {q.kind === 'which' ? 'Да' : 'Заменить'}
                        </button>
                        <button onClick={() => answer(q, false)} className="rounded-md px-2 py-0.5 text-xs text-muted hover:bg-canvas">
                          Нет
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="sticky top-0 z-10 -mx-1 mb-4 bg-canvas/85 px-1 py-1.5 backdrop-blur">
                <button onClick={scrollToFirstMissing} className="flex items-center gap-3 rounded-xl px-1 text-left">
                  <ProgressRing done={required.length - missing.length} total={required.length} size={40} />
                  <div>
                    <div className="text-[15px] font-medium">
                      {missing.length ? `Осталось заполнить: ${missing.length}` : 'Все обязательные поля заполнены'}
                    </div>
                    <div className="text-xs text-muted">
                      {missing.length ? 'Нажмите, чтобы перейти к первому пустому' : 'Можно скачивать документ'}
                    </div>
                  </div>
                </button>
              </div>
              {groups.map(({ g, keys: gk }) => (
                <Card key={g} className="mb-4 p-5">
                  <div className="mb-4 flex items-center gap-2">
                    <h2 className="text-[15px] font-semibold">{g}</h2>
                    <span className="text-xs text-faint">
                      {gk.filter((k) => values[k]?.trim()).length}/{gk.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-x-5 @xl:grid-cols-2">
                    {gk.map((k) => {
                      const wide = ['client_full_name', 'client_legal_address', 'client_registration_address', 'client_passport_issued_by', 'client_bank_name'].includes(k) || k.startsWith('custom_') || k === 'client_account' || k === 'client_corr_account';
                      return k === 'doc_number' ? (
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
                          <div className="mt-1 text-xs text-muted">Пусто — номер присвоится по маске фирмы</div>
                        </div>
                      ) : (
                        <div key={k} className={wide ? '@xl:col-span-2' : ''}>
                          <DocField
                            fieldKey={k}
                            label={settings[k]!.label}
                            required={settings[k]!.required}
                            value={values[k] ?? ''}
                            source={sources[k]}
                            clientType={clientType}
                            values={values}
                            error={errors[k]}
                            type={fieldType(k, customTypes)}
                            flash={flash.has(k)}
                            onChange={(v) => setField(k, v)}
                            onBlur={k === 'client_bik' ? onBikBlur : undefined}
                          />
                        </div>
                      );
                    })}
                  </div>
                </Card>
              ))}
              <button
                onClick={() => setShowPreviewMobile((v) => !v)}
                className="mb-4 w-full rounded-xl border border-line bg-card py-2.5 text-sm font-medium text-brand-700 xl:hidden"
              >
                {showPreviewMobile ? 'Скрыть документ' : 'Показать документ'}
              </button>
              {showPreviewMobile && (
                <div className="relative mb-4 h-[70vh] xl:hidden">
                  <DocPreview blob={preview} loading={previewLoading} />
                </div>
              )}
            </>
          )}
        </div>

        {/* Справа: живой предпросмотр */}
        <div className="relative hidden w-[42%] max-w-[600px] shrink-0 pb-6 xl:block">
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
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-card/90 px-4 py-3 backdrop-blur md:static md:px-8">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={saveToClient} onChange={(e) => setSaveToClient(e.target.checked)} className="size-4 accent-[var(--brand-600)]" />
            Сохранить в карточку клиента
          </label>
          {warnings.length > 0 && !done && <span className="hidden truncate text-sm text-muted md:inline">ⓘ {warnings.join(' · ')}</span>}
          {done && (
            <span className="text-sm text-ok">
              № {done.number} скачан ·{' '}
              <button className="underline" onClick={() => downloadFile(`/documents/${done.id}/file`)}>
                ещё раз
              </button>{' '}
              ·{' '}
              <button className="underline" onClick={reset}>
                новый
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
