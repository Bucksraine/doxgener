import { getVariable, validateClientData, type ClientKind, type QuickParseResult } from '@doxgener/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, ApiError, errorText } from '../../api';
import { DocField, fieldType, type FieldSource } from '../../components/DocField';
import { downloadFile } from '../../download';
import { Alert, Button, inputClass } from '../../ui';
import { ClientPicker, type ClientHit } from './ClientPicker';
import { DocPreview } from './DocPreview';
import { GroupTabs } from './GroupTabs';
import { QuickInput, type QuickOutcome } from './QuickInput';
import { RecentDocuments } from './RecentDocuments';
import { Stamp } from './Stamp';
import { TemplateGrid, TemplateSwitcher, type TemplateRow } from './TemplateSwitcher';

type FieldSetting = { label: string; required: boolean; group: string };
type TemplateDetail = TemplateRow & { fieldSettings: Record<string, FieldSetting> };
type Lookup =
  | { available: false; message: string }
  | { available: true; found: false }
  | { available: true; found: true; type?: ClientKind; values: Record<string, string>; warning?: string | null };
type Question = { value: string; key: string; kind: 'which' | 'replace'; current?: string };
type Snapshot = { values: Record<string, string>; sources: Record<string, FieldSource>; clientType: ClientKind; manual: boolean };

const GROUP_ORDER = ['Документ', 'Клиент', 'Подписант', 'Банк', 'Только ИП', 'Поля фирмы'];
const WIDE = new Set(['client_full_name', 'client_legal_address', 'client_registration_address', 'client_passport_issued_by', 'client_bank_name', 'client_account', 'client_corr_account']);
const today = () => new Date().toISOString().slice(0, 10);
const ruDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('.') : iso);
// На телефоне быстрый ввод — главный режим: показываем его сразу развёрнутым.
const isPhone = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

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
  const [outcome, setOutcome] = useState<QuickOutcome>(null);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const undoRef = useRef<Snapshot | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    api<{ templates: TemplateRow[] }>('/templates').then((r) => setTemplates(r.templates)).catch(() => setTemplates([]));
    api<{ fields: { key: string; type: string }[] }>('/custom-fields')
      .then((r) => setCustomTypes(Object.fromEntries(r.fields.map((f) => [f.key, f.type]))))
      .catch(() => setCustomTypes({}));
    api<{ number: string }>('/documents/next-number').then((r) => setSuggested(r.number)).catch(() => setSuggested(''));
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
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
  const labelOf = (k: string) => settings[k]?.label ?? getVariable(k)?.label ?? k;

  const flashKeys = (ks: string[]) => {
    if (!ks.length) return;
    setFlash((f) => new Set([...f, ...ks]));
    timers.current.push(window.setTimeout(() => setFlash((f) => new Set([...f].filter((k) => !ks.includes(k)))), 1300));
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

  // Быстрый ввод: пустые поля заполняются по очереди (видно, как они «встают на место»),
  // занятые и спорные — вопросом «заменить?» / «это …?». Всё можно отменить одним кликом.
  function applyQuick(r: QuickParseResult) {
    if (!template) return setNotice({ tone: 'info', text: 'Сначала выберите шаблон — тогда станет ясно, какие поля нужны' });
    undoRef.current = { values, sources, clientType, manual };
    if (r.clientType && template.clientType === 'any') setClientType(r.clientType);
    if (!client) setManual(true);

    const fill: [string, string][] = [];
    const asks: Question[] = [];
    for (const [k, v] of Object.entries(r.values)) {
      if (!keys.includes(k)) continue;
      const current = values[k]?.trim();
      if (!current) fill.push([k, v]);
      else if (current !== v) asks.push({ key: k, value: v, current, kind: 'replace' });
    }
    for (const a of r.ambiguous) for (const k of a.options) if (keys.includes(k) && !values[k]?.trim()) asks.push({ key: k, value: a.value, kind: 'which' });
    // Порядок как в форме — тогда заполнение идёт сверху вниз.
    fill.sort((a, b) => keys.indexOf(a[0]) - keys.indexOf(b[0]));
    fill.forEach(([k, v], i) =>
      timers.current.push(
        window.setTimeout(() => {
          setField(k, v, 'quick');
          flashKeys([k]);
        }, i * 70),
      ),
    );
    setQuestions(asks);
    setOutcome({ labels: fill.map(([k]) => labelOf(k)), asked: asks.length });
    // Найден ИНН — остальное дотягиваем из DaData (тоже только в пустые поля).
    if (r.values.client_inn && !values.client_inn) {
      timers.current.push(window.setTimeout(() => void lookupInn(r.values.client_inn!, true), fill.length * 70 + 50));
    }
  }

  function undoQuick() {
    const s = undoRef.current;
    if (!s) return;
    timers.current.forEach(clearTimeout);
    setValues(s.values);
    setSources(s.sources);
    setClientType(s.clientType);
    setManual(s.manual);
    setQuestions([]);
    setOutcome(null);
    undoRef.current = null;
  }

  function answer(q: Question, yes: boolean) {
    if (yes) {
      setField(q.key, q.value, 'quick');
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

  const groups = GROUP_ORDER.map((g) => ({ g, keys: visible.filter((k) => settings[k]!.group === g) }))
    .concat([{ g: 'Прочее', keys: visible.filter((k) => !GROUP_ORDER.includes(settings[k]!.group)) }])
    .filter((x) => x.keys.length);
  const groupStates = groups.map(({ g, keys: gk }) => ({ g, done: gk.filter((k) => values[k]?.trim()).length, total: gk.length }));

  const body = () => ({
    templateId: template!.id,
    clientId: client?.id ?? null,
    clientType,
    values: Object.fromEntries(visible.filter((k) => values[k]?.trim()).map((k) => [k, values[k]!.trim()])),
    sources: Object.fromEntries(Object.entries(sources).map(([k, s]) => [k, s === 'quick' ? 'manual' : s])),
    saveToClient,
  });

  // Предпросмотр через секунду после остановки ввода.
  useEffect(() => {
    if (!template) return;
    const t = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch('/api/documents/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body()) });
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

  // Какая группа сейчас на экране — подсвечиваем её ярлык.
  useEffect(() => {
    const root = formRef.current;
    if (!root || !template) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveGroup((top.target as HTMLElement).dataset.group ?? null);
      },
      { root: window.matchMedia('(min-width: 768px)').matches ? root : null, rootMargin: '-120px 0px -55% 0px' },
    );
    root.querySelectorAll('[data-group]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [template, clientType, groups.length]);

  const focusField = (key: string) => {
    const el = formRef.current?.querySelector(`[data-field="${key}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => (el?.querySelector('input') as HTMLInputElement | null)?.focus({ preventScroll: true }), 350);
  };
  const jumpToGroup = (g: string) => formRef.current?.querySelector(`[data-group="${g}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const focusByLabel = (label: string) => {
    const key = visible.find((k) => labelOf(k) === label) ?? visible.find((k) => getVariable(k)?.label === label);
    if (key) focusField(key);
  };

  async function generate() {
    if (missing.length) return focusField(missing[0]!);
    if (Object.keys(errors).length) return focusField(Object.keys(errors)[0]!);
    setBusy(true);
    setServerErrors({});
    setNotice(null);
    try {
      const r = await api<{ document: { id: string; number: string; clientId: string | null }; warnings: string[] }>('/documents', { body: body() });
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
    setOutcome(null);
  }

  return (
    <div className="-mx-4 -my-5 flex min-h-[calc(100dvh)] flex-col md:-mx-8 md:-my-7 md:h-screen">
      <div className="flex min-h-0 flex-1 flex-col gap-6 px-4 pt-5 md:flex-row md:px-8 md:pt-6">
        {/* Слева: всё, что вводит человек */}
        <div ref={formRef} className="@container min-w-0 flex-1 overflow-x-hidden pb-28 md:overflow-y-auto md:pb-6 md:pr-1">
          {!template ? (
            <div className="mx-auto max-w-3xl pt-2">
              <h1 className="text-[28px] font-semibold tracking-tight">Новый документ</h1>
              <p className="mb-6 mt-1 text-muted">Выберите шаблон — форма соберётся из его полей</p>
              <TemplateGrid templates={templates} onChoose={(id) => chooseTemplate(id).catch((e) => setNotice({ tone: 'error', text: errorText(e) }))} />
              <RecentDocuments />
            </div>
          ) : (
            <>
              {/* Шаблон и клиент — одной строкой */}
              <div className="mb-3 grid grid-cols-1 gap-2.5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <TemplateSwitcher templates={templates} current={template} onChoose={(id) => void chooseTemplate(id)} />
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
                {template.clientType === 'any' && (
                  <div className="inline-flex h-fit shrink-0 self-start rounded-xl border border-line bg-card p-1">
                    {(['ooo', 'ip'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setClientType(t)}
                        className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${clientType === t ? 'bg-brand-600 text-white shadow-sm' : 'text-muted hover:text-ink'}`}
                      >
                        {t === 'ooo' ? 'ООО' : 'ИП'}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <QuickInput onParsed={applyQuick} onUndo={undoQuick} outcome={outcome} expanded={isPhone} />
              {questions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {questions.map((q, i) => (
                    <div key={i} className="flex animate-[dx-rise_.25s_ease_both] items-center gap-2 rounded-xl border border-line bg-card py-1 pl-3 pr-1 text-sm shadow-sm">
                      <span className="font-mono text-[13px]">{q.value}</span>
                      <span className="text-muted">{q.kind === 'which' ? `— это ${labelOf(q.key)}?` : `— заменить ${labelOf(q.key)}?`}</span>
                      <button onClick={() => answer(q, true)} className="rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-500">
                        {q.kind === 'which' ? 'Да' : 'Заменить'}
                      </button>
                      <button onClick={() => answer(q, false)} className="rounded-lg px-2 py-1 text-xs text-muted hover:bg-canvas">
                        Нет
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {notice && (
                <div className="mt-3">
                  <Alert tone={notice.tone}>{notice.text}</Alert>
                </div>
              )}

              {/* Ярлыки групп — липкие, всегда под рукой */}
              <div className="sticky top-0 z-10 -mx-1 mt-3 bg-canvas/85 px-1 py-2 backdrop-blur-md">
                <GroupTabs groups={groupStates} active={activeGroup} onJump={jumpToGroup} done={required.length - missing.length} total={required.length} />
              </div>

              {groups.map(({ g, keys: gk }) => (
                <section key={g} data-group={g} className="mt-3 scroll-mt-16 rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgb(var(--shadow)/0.04)]">
                  <h2 className="mb-4 text-[15px] font-semibold">{g}</h2>
                  <div className="grid grid-cols-1 gap-x-5 @xl:grid-cols-2">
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
                          <div className="mt-1 text-xs text-faint">Пусто — номер присвоится по маске фирмы</div>
                        </div>
                      ) : (
                        <div key={k} className={WIDE.has(k) || k.startsWith('custom_') ? '@xl:col-span-2' : ''}>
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
                      ),
                    )}
                  </div>
                </section>
              ))}

              <button
                onClick={() => setShowPreviewMobile((v) => !v)}
                className="mt-4 w-full rounded-xl border border-line bg-card py-2.5 text-sm font-medium text-brand-700 xl:hidden"
              >
                {showPreviewMobile ? 'Скрыть документ' : 'Показать документ'}
              </button>
              {showPreviewMobile && (
                <div className="relative mt-3 h-[70vh] xl:hidden">
                  <DocPreview blob={preview} loading={previewLoading} onMissingClick={focusByLabel} />
                </div>
              )}
            </>
          )}
        </div>

        {/* Справа: живой документ */}
        {template && (
          <div className="relative hidden w-[42%] max-w-[620px] shrink-0 pb-6 xl:block">
            <DocPreview blob={preview} loading={previewLoading} onMissingClick={focusByLabel} />
            {done && (
              <div className="pointer-events-none absolute bottom-12 right-8">
                <Stamp number={done.number} date={ruDate(values.doc_date ?? today())} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Закреплённая панель */}
      {template && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-card/90 px-4 py-3 backdrop-blur-md md:static md:px-8">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={saveToClient} onChange={(e) => setSaveToClient(e.target.checked)} className="size-4 accent-[var(--brand-600)]" />
            Сохранить в карточку клиента
          </label>
          {done ? (
            <span className="text-sm text-ok">
              № {done.number} скачан ·{' '}
              <button className="underline-offset-2 hover:underline" onClick={() => downloadFile(`/documents/${done.id}/file`)}>
                ещё раз
              </button>{' '}
              ·{' '}
              <button className="underline-offset-2 hover:underline" onClick={reset}>
                новый документ
              </button>
            </span>
          ) : missing.length ? (
            <button onClick={() => focusField(missing[0]!)} className="hidden truncate text-sm text-muted hover:text-ink md:inline">
              Осталось {missing.length}: {missing.slice(0, 3).map(labelOf).join(', ')}
              {missing.length > 3 ? '…' : ''}
            </button>
          ) : warnings.length ? (
            <span className="hidden truncate text-sm text-muted md:inline">ⓘ {warnings.join(' · ')}</span>
          ) : (
            <span className="hidden text-sm text-ok md:inline">Всё заполнено — можно скачивать</span>
          )}
          <Button className="ml-auto" size="lg" onClick={generate} disabled={busy}>
            {busy ? 'Собираем…' : 'Скачать DOCX'}
          </Button>
        </div>
      )}
    </div>
  );
}
