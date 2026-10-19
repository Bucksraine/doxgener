import { getVariable, type QuickParseResult } from '@doxgener/core';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, errorText } from '../../api';
import { DocField, type FieldSource } from '../../components/DocField';
import { Alert, Button, Card } from '../../ui';
import { QuickInput, type QuickOutcome } from '../new-document/QuickInput';

// Реквизиты исполнителя (переменные exec_*). Поля-реквизиты рисуются теми же клеточками и проверками,
// что и у клиента: для этого ключ exec_* сопоставляется с client_* (у фирмы — всегда как у ООО).
const GROUPS: { title: string; keys: string[] }[] = [
  { title: 'Фирма', keys: ['exec_full_name', 'exec_short_name', 'exec_inn', 'exec_kpp', 'exec_ogrn', 'exec_ogrn_date', 'exec_address'] },
  { title: 'Банк', keys: ['exec_bik', 'exec_bank_name', 'exec_account', 'exec_corr_account'] },
  { title: 'Подписант', keys: ['exec_signer_name', 'exec_signer_position', 'exec_signer_basis'] },
  { title: 'Коды и контакты', keys: ['exec_okpo', 'exec_okopf', 'exec_okfs', 'exec_okved', 'exec_phone', 'exec_email'] },
];
const WIDE = new Set(['exec_full_name', 'exec_address', 'exec_bank_name', 'exec_account', 'exec_corr_account', 'exec_okved']);

const AS_CLIENT: Record<string, string> = {
  exec_inn: 'client_inn',
  exec_kpp: 'client_kpp',
  exec_ogrn: 'client_ogrn',
  exec_bik: 'client_bik',
  exec_account: 'client_account',
  exec_corr_account: 'client_corr_account',
};
// Быстрый ввод и DaData отдают поля клиента — переводим их в поля исполнителя.
const FROM_CLIENT: Record<string, string> = {
  client_full_name: 'exec_full_name',
  client_short_name: 'exec_short_name',
  client_inn: 'exec_inn',
  client_kpp: 'exec_kpp',
  client_ogrn: 'exec_ogrn',
  client_legal_address: 'exec_address',
  client_bik: 'exec_bik',
  client_bank_name: 'exec_bank_name',
  client_account: 'exec_account',
  client_corr_account: 'exec_corr_account',
  client_signer_name: 'exec_signer_name',
  client_signer_position: 'exec_signer_position',
  client_okpo: 'exec_okpo',
  client_okved: 'exec_okved',
  client_phone: 'exec_phone',
  client_email: 'exec_email',
};

type Lookup = { available: boolean; found?: boolean; values?: Record<string, string> };

export function RequisitesTab() {
  const [values, setValues] = useState<Record<string, string>>({});
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, FieldSource>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [outcome, setOutcome] = useState<QuickOutcome>(null);
  const [undo, setUndo] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ organization: { execDetails: Record<string, string> } }>('/org')
      .then((r) => {
        setValues(r.organization.execDetails);
        setSaved(r.organization.execDetails);
      })
      .catch((e) => setMessage({ tone: 'error', text: errorText(e) }));
  }, []);

  const set = (k: string, v: string, source: FieldSource = 'manual') => {
    setValues((x) => ({ ...x, [k]: v }));
    setSources((s) => ({ ...s, [k]: source }));
    setMessage(null);
  };

  const fillEmpty = (found: Record<string, string>, source: FieldSource) => {
    // Считаем сразу по актуальным значениям: внутри отложенного setValues список к показу итога ещё пуст.
    const current = valuesRef.current;
    const add: Record<string, string> = {};
    for (const [ck, v] of Object.entries(found)) {
      const k = FROM_CLIENT[ck];
      if (k && v?.trim() && !current[k]?.trim()) add[k] = v;
    }
    const filled = Object.keys(add);
    if (!filled.length) return filled;
    valuesRef.current = { ...current, ...add };
    setValues((x) => ({ ...x, ...add }));
    setSources((s) => ({ ...s, ...Object.fromEntries(filled.map((k) => [k, source])) }));
    return filled;
  };

  async function lookupBik(bik: string) {
    if (!/^\d{9}$/.test(bik)) return;
    const r = await api<Lookup>(`/lookup/bik/${bik}`).catch(() => null);
    if (r?.available && r.found && r.values) fillEmpty(r.values, 'dadata');
  }

  function applyQuick(r: QuickParseResult) {
    setUndo(values);
    const filled = fillEmpty(r.values, 'quick');
    setOutcome({ labels: filled.map((k) => getVariable(k)?.label.replace(' исполнителя', '') ?? k), asked: 0 });
    if (r.values.client_inn && !values.exec_inn) {
      void api<Lookup>(`/lookup/inn/${r.values.client_inn}`)
        .then((x) => x.available && x.found && x.values && fillEmpty(x.values, 'dadata'))
        .catch(() => {});
    }
  }

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const r = await api<{ organization: { execDetails: Record<string, string> } }>('/org', { method: 'PUT', body: { execDetails: values } });
      setSaved(r.organization.execDetails);
      setValues(r.organization.execDetails);
      setMessage({ tone: 'success', text: 'Реквизиты сохранены — они уже подставляются в документы' });
    } catch (e) {
      if (e instanceof ApiError && e.body.fields) setErrors(e.body.fields as Record<string, string>);
      setMessage({ tone: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  // Для клеточек и проверок: значения исполнителя под ключами клиента.
  const asClient = Object.fromEntries(Object.entries(AS_CLIENT).map(([e, c]) => [c, values[e] ?? '']));
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);

  return (
    <div className="pb-24">
      <div className="mb-4">
        <QuickInput
          onParsed={applyQuick}
          onUndo={() => {
            if (undo) setValues(undo);
            setOutcome(null);
          }}
          outcome={outcome}
        />
        <p className="mt-1.5 px-1 text-xs text-faint">Вставьте карточку своей фирмы — реквизиты разложатся по полям, банк и адрес дотянутся по БИК и ИНН</p>
      </div>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      {GROUPS.map((g) => (
        <Card key={g.title} className="mb-4 p-5">
          <h2 className="mb-4 text-[15px] font-semibold">{g.title}</h2>
          <div className="grid grid-cols-1 gap-x-5 md:grid-cols-2">
            {g.keys.map((k) => (
              <div key={k} className={WIDE.has(k) ? 'md:col-span-2' : ''}>
                <DocField
                  fieldKey={AS_CLIENT[k] ?? k}
                  label={getVariable(k)?.label.replace(' исполнителя', '').replace('Исполнитель действует на основании', 'Действует на основании') ?? k}
                  required={false}
                  value={values[k] ?? ''}
                  source={sources[k]}
                  clientType="ooo"
                  values={asClient}
                  error={errors[k]}
                  type={getVariable(k)?.type ?? 'text'}
                  onChange={(v) => set(k, v)}
                  onBlur={k === 'exec_bik' ? () => void lookupBik(values.exec_bik ?? '') : undefined}
                />
              </div>
            ))}
          </div>
        </Card>
      ))}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-card/90 px-4 py-3 backdrop-blur-md md:left-16 md:px-8 xl:left-60">
        <span className="text-sm text-muted">{dirty ? 'Есть несохранённые изменения' : 'Все изменения сохранены'}</span>
        <Button className="ml-auto" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Сохраняем…' : 'Сохранить'}
        </Button>
      </div>
    </div>
  );
}
