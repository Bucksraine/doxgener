import {
  actingWord,
  amountInWords,
  namedWord,
  parseFreeText,
  signerGenitive,
  surnameInitials,
  validateAccount,
  validateBik,
  validateCorrAccount,
  validateInn,
  validateKpp,
  validateOgrn,
} from '@doxgener/core';
import { useMemo, useState, type ReactNode } from 'react';
import { openLeadForm } from './LeadForm';
import { Reveal } from './motion';
import { docNumber, todayShort, todayText } from './today';
import { Stamp } from './ui';

// Живое демо: тот же быстрый ввод, склонение и сумма прописью из packages/core, что и в CRM.
// Работает целиком в браузере: без сервера, без DaData, ничего никуда не отправляется.
const SAMPLE = `ООО «Северный ветер»
ИНН 7704123450 КПП 770401001 ОГРН 1027700123450
Генеральный директор Иванов Пётр Сергеевич
р/с 40702810200000012345 в АО «Банк Пример»
БИК 044525111 к/с 30101810200000000111
тел. +7 495 123-45-67, info@sever-veter.ru
абонентская плата 45 000`;

type Row = { key: string; label: string; error?: string | null };

export function Demo() {
  const [text, setText] = useState(SAMPLE);
  const parsed = useMemo(() => parseFreeText(text), [text]);
  const v = parsed.values;
  const kind = parsed.clientType ?? 'ooo';
  const [amount, setAmount] = useState<string | null>(null);
  const sum = (amount ?? v.doc_amount ?? '').replace(/\s/g, '').replace(',', '.');
  const sumOk = /^\d+(\.\d{1,2})?$/.test(sum) && Number(sum) > 0;

  const rows: Row[] = [
    { key: 'client_short_name', label: 'Клиент' },
    { key: 'client_inn', label: 'ИНН', error: v.client_inn && validateInn(v.client_inn, kind) },
    { key: 'client_kpp', label: 'КПП', error: v.client_kpp && validateKpp(v.client_kpp) },
    { key: 'client_ogrn', label: kind === 'ip' ? 'ОГРНИП' : 'ОГРН', error: v.client_ogrn && validateOgrn(v.client_ogrn, kind) },
    { key: 'client_signer_position', label: 'Должность' },
    { key: 'client_signer_name', label: 'Подписант' },
    { key: 'client_account', label: 'Расчётный счёт', error: v.client_account && v.client_bik ? validateAccount(v.client_account, v.client_bik) : undefined },
    { key: 'client_bank_name', label: 'Банк' },
    { key: 'client_bik', label: 'БИК', error: v.client_bik && validateBik(v.client_bik) },
    { key: 'client_corr_account', label: 'Корсчёт', error: v.client_corr_account && v.client_bik ? validateCorrAccount(v.client_corr_account, v.client_bik) : undefined },
    { key: 'client_legal_address', label: 'Адрес' },
    { key: 'client_phone', label: 'Телефон' },
    { key: 'client_email', label: 'Email' },
  ];
  const found = rows.filter((r) => v[r.key]);
  const ready = Boolean(v.client_short_name && v.client_inn && !validateInn(v.client_inn, kind) && v.client_signer_name && sumOk);

  return (
    <section id="demo" className="scroll-mt-14 px-4 py-28 sm:px-6 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="text-center">
          <h2 className="dx-display text-[34px] font-semibold sm:text-[56px]">Попробуйте сами.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted sm:text-[21px]">Вставьте реквизиты любой фирмы — или поправьте пример.</p>
        </Reveal>

        <Reveal delay={100} className="mt-14 overflow-hidden rounded-[28px] border border-line/80 bg-card shadow-[0_40px_100px_-40px_rgb(var(--shadow)/0.35)]">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* Ввод и разбор */}
            <div className="border-b border-line p-5 sm:p-8 lg:border-b-0 lg:border-r">
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="dx-paste" className="text-[12px] font-medium uppercase tracking-wider text-faint">
                  Вставьте что угодно
                </label>
                <div className="flex gap-3 text-[13px]">
                  <button type="button" onClick={() => setText('')} className="text-muted transition hover:text-ink">
                    Очистить
                  </button>
                  <button type="button" onClick={() => setText(SAMPLE)} className="text-brand-700 transition hover:text-brand-600">
                    Пример
                  </button>
                </div>
              </div>
              <textarea
                id="dx-paste"
                value={text}
                onChange={(e) => setText(e.target.value)}
                spellCheck={false}
                rows={7}
                placeholder="Карточка предприятия, подпись из письма, реквизиты из договора…"
                className="w-full resize-none rounded-2xl border border-dashed border-brand-300 bg-brand-50/50 px-4 py-3 text-[14px] leading-relaxed text-ink outline-none transition placeholder:text-faint focus:border-solid focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
              />

              <div className="mt-6 flex items-baseline justify-between">
                <div className="text-[12px] font-medium uppercase tracking-wider text-faint">Разложено по полям</div>
                <div className="text-[13px] text-muted">{found.length ? `${found.length} из ${rows.length}` : ''}</div>
              </div>
              <div className="mt-2 divide-y divide-line">
                {found.length === 0 && <p className="py-6 text-center text-[14px] text-muted">Пока пусто — вставьте реквизиты выше.</p>}
                {found.map((r) => (
                  <div key={r.key + v[r.key]} className="dx-fill -mx-2 flex items-baseline gap-3 rounded-lg px-2 py-2">
                    <span className="w-24 shrink-0 text-[13px] text-muted sm:w-28">{r.label}</span>
                    <span className="min-w-0 flex-1 break-words text-[14px] text-ink">{v[r.key]}</span>
                    <Verdict error={r.error} checked={r.error !== undefined} />
                  </div>
                ))}
                <label className="-mx-2 flex items-center gap-3 px-2 py-2">
                  <span className="w-24 shrink-0 text-[13px] text-muted sm:w-28">Сумма в месяц</span>
                  <input
                    value={amount ?? v.doc_amount ?? ''}
                    onChange={(e) => setAmount(e.target.value)}
                    inputMode="decimal"
                    placeholder="например, 25000"
                    className="min-w-0 flex-1 rounded-md border border-line bg-canvas/50 px-2 py-1 text-[14px] text-ink outline-none focus:border-brand-500"
                  />
                </label>
              </div>
            </div>

            {/* Договор: всегда белый лист */}
            <div className="relative bg-canvas/60 p-4 pb-12 sm:p-8 sm:pb-14">
              <div className="relative mx-auto max-w-xl rounded-md bg-white px-6 py-8 font-serif text-[12.5px] leading-[1.75] text-[#1a1a1a] shadow-[0_1px_2px_rgb(0_0_0/0.06),0_18px_44px_rgb(19_35_63/0.16)] sm:px-10 sm:py-10 sm:text-[13.5px]">
                <div className="text-center font-bold tracking-wide">ДОГОВОР № {docNumber(1)}</div>
                <div className="mb-4 text-center">на бухгалтерское обслуживание</div>
                <div className="mb-4 flex justify-between gap-4">
                  <span>г. Москва</span>
                  <span>{todayText}</span>
                </div>
                <p className="indent-6">
                  {kind === 'ip' ? (
                    <>
                      <Slot value={v.client_full_name}>клиент</Slot>, {namedWord('ip', v.client_signer_name ?? '')} в дальнейшем «Заказчик»,{' '}
                      {actingWord(v.client_signer_name ?? '', 'nominative')} на основании записи в ЕГРИП
                    </>
                  ) : (
                    <>
                      <Slot value={v.client_short_name}>клиент</Slot>, именуемое в дальнейшем «Заказчик», в лице{' '}
                      <Slot value={v.client_signer_name ? signerGenitive(`${v.client_signer_position ?? ''} ${v.client_signer_name}`.trim()) : undefined}>
                        подписант
                      </Slot>
                      , {actingWord(v.client_signer_name ?? '', 'genitive')} на основании Устава
                    </>
                  )}
                  , с одной стороны, и ООО «Баланс», именуемое в дальнейшем «Исполнитель», с другой стороны, заключили настоящий договор о нижеследующем.
                </p>
                <p className="mt-2 indent-6">
                  4.1. Стоимость услуг составляет <Slot value={sumOk ? amountInWords(sum) : undefined}>сумма</Slot> в месяц.
                </p>

                <div className="mt-6 border-t border-[#e5e5e5] pt-4 text-[11.5px] leading-[1.7] text-[#444] sm:text-[12px]">
                  <div className="mb-1 font-bold text-[#1a1a1a]">Заказчик</div>
                  <Slot value={v.client_full_name ?? v.client_short_name}>наименование</Slot>
                  <br />
                  ИНН <Slot value={v.client_inn}>—</Slot>
                  {kind === 'ooo' && (
                    <>
                      {' '}/ КПП <Slot value={v.client_kpp}>—</Slot>
                    </>
                  )}
                  , {kind === 'ip' ? 'ОГРНИП' : 'ОГРН'} <Slot value={v.client_ogrn}>—</Slot>
                  <br />
                  р/с <Slot value={v.client_account}>—</Slot>
                  {v.client_bank_name && <> в {v.client_bank_name}</>}
                  <br />
                  БИК <Slot value={v.client_bik}>—</Slot>, к/с <Slot value={v.client_corr_account}>—</Slot>
                  <div className="mt-5 flex items-end gap-3">
                    <span className="relative mb-1 h-px w-28 bg-[#bbb]">
                      <span className="absolute -top-5 left-1 font-sans text-[18px] font-semibold text-[#2b4c7e]">x</span>
                    </span>
                    <Slot value={v.client_signer_name ? surnameInitials(v.client_signer_name) : undefined}>подпись</Slot>
                  </div>
                </div>

                {ready && (
                  <div className="dx-stamp pointer-events-none absolute bottom-3 right-3 font-sans sm:bottom-5 sm:right-5">
                    <Stamp number={docNumber(1)} date={todayShort} className="h-24 w-24 sm:h-28 sm:w-28" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="mt-8 text-center text-[15px] text-muted">
          Это пример. У вашей фирмы будут ваши шаблоны: договоры ООО, ИП, допсоглашения.{' '}
          <button type="button" onClick={openLeadForm} className="font-medium text-brand-700 hover:text-brand-600">
            Подключить фирму ›
          </button>
        </Reveal>
      </div>
    </section>
  );
}

// Значение в договоре: заполненное — подсвечено, пустое — плашка с подсказкой.
function Slot({ value, children }: { value: string | undefined; children: ReactNode }) {
  if (value)
    return (
      <span key={value} className="dx-val">
        {value}
      </span>
    );
  return <span className="rounded-[3px] bg-[#e6edf8] px-1 font-sans text-[0.85em] text-[#2b4c7e]">{children}</span>;
}

function Verdict({ error, checked }: { error?: string | null; checked: boolean }) {
  if (!checked) return null;
  if (error)
    return (
      <span className="shrink-0 text-[12px] text-danger" title={error}>
        {error}
      </span>
    );
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 self-center text-ok" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-label="Проверено">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}
