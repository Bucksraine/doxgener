import { amountInWords, nameGenitive, positionGenitive, validateInn } from '@doxgener/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { docNumber, todayShort, todayText } from './today';
import { Stamp } from './ui';

// «Снимок» первого экрана повторяет настоящий экран CRM «Новый документ» (apps/web):
// узкая панель с фирменной иконкой и разделами, линованный фон, шаблон и клиент сверху,
// быстрый ввод, карточки полей, живой договор справа и нижняя панель «Скачать DOCX».
// Где места меньше SHOT_W, снимок уменьшается целиком, как скриншот программы.
const SHOT_W = 1024;

const CLIENT = {
  name: 'ООО «Северный ветер»',
  inn: '7704123450',
  kpp: '770401001',
  position: 'Генеральный директор',
  signer: 'Иванов Пётр Сергеевич',
  amount: '45000',
};
const PASTED = 'Северный ветер ООО, ИНН 7704123450 / КПП 770401001, ген. дир. Иванов Пётр Сергеевич, абонплата 45 000 в мес';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function ProductShot() {
  const innOk = validateInn(CLIENT.inn, 'ooo') === null;
  const signer = `${lowerFirst(positionGenitive(CLIENT.position))} ${nameGenitive(CLIENT.signer)}`;

  return (
    <div className="dx-rise relative mx-auto max-w-5xl" style={{ animationDelay: '250ms' }}>
      <Fit>
        <div className="overflow-hidden rounded-[22px] border border-line/80 bg-card text-left shadow-[0_2px_4px_rgb(var(--shadow)/0.04),0_40px_100px_-20px_rgb(var(--shadow)/0.28)] dark:shadow-[0_0_0_1px_#233247,0_40px_100px_-20px_rgb(0_0_0/0.7)]">
          {/* Строка браузера */}
          <div className="flex items-center gap-2 border-b border-line/80 bg-canvas/60 px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="h-2.5 w-2.5 rounded-full bg-line" />
            <span className="mx-auto rounded-md bg-card px-16 py-1 text-[11.5px] text-muted shadow-[0_0_0_1px_var(--line)]">app.doxgener.ru</span>
          </div>

          <div className="flex">
            {/* Боковая панель CRM: фирменная иконка и разделы */}
            <aside className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-line bg-card py-4">
              <img src="/favicon.svg" alt="" className="mb-5 size-9" />
              {NAV.map((n, i) => (
                <span
                  key={n}
                  title={n}
                  className={`grid h-10 w-10 place-items-center rounded-lg ${i === 0 ? 'bg-brand-50 text-brand-700' : 'text-muted'}`}
                >
                  <NavIcon name={n} />
                </span>
              ))}
              <span className="mt-auto grid h-9 w-9 place-items-center text-brand-700">
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 4H5v12h3M12 6l4 4-4 4M16 10H8" />
                </svg>
              </span>
            </aside>

            {/* Рабочая область — линованная, как бланк */}
            <div className="dx-ruled flex min-w-0 flex-1 flex-col bg-canvas">
              <div className="flex gap-5 px-6 pt-5">
                {/* Слева: ввод */}
                <div className="min-w-0 flex-1 space-y-3 pb-5">
                  <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2.5">
                    <Picker label="Шаблон" value="Договор ООО" />
                    <Picker label="Клиент" value={CLIENT.name} note="из базы" />
                  </div>

                  <div className="dx-rise rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 px-4 py-3" style={{ animationDelay: '700ms' }}>
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-brand-700">Вставьте что угодно</div>
                    <div className="text-[12.5px] leading-relaxed text-brand-800">{PASTED}</div>
                  </div>

                  <Group title="Клиент" delay={1300}>
                    <div className="mb-1.5 text-[12px] font-medium text-ink">ИНН</div>
                    <div className="flex gap-[3px]">
                      {CLIENT.inn.split('').map((d, i) => (
                        <span key={i} className="grid h-8 w-6 place-items-center rounded-[5px] border border-line bg-card font-mono text-[13.5px] text-ink">
                          {d}
                        </span>
                      ))}
                    </div>
                    {innOk && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-ok">
                        <Check />
                        Контрольная цифра сошлась
                      </div>
                    )}
                    <Field label="Краткое наименование" value={CLIENT.name} />
                  </Group>

                  <Group title="Подписант" delay={1500}>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Должность" value={CLIENT.position} />
                      <Field label="ФИО" value={CLIENT.signer} />
                    </div>
                  </Group>

                  <Group title="Договор" delay={1700}>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Номер" value={`Авто: ${docNumber(24)}`} muted />
                      <Field label="Сумма в месяц" value="45 000 ₽" />
                    </div>
                  </Group>
                </div>

                {/* Справа: живой договор */}
                <div className="relative w-[46%] shrink-0 pb-5">
                  <div className="relative rounded-md bg-white px-7 py-8 font-serif text-[11.5px] leading-[1.7] text-[#1a1a1a] shadow-[0_1px_2px_rgb(0_0_0/0.06),0_16px_40px_rgb(19_35_63/0.14)]">
                    <div className="text-center font-bold tracking-wide">ДОГОВОР № {docNumber(24)}</div>
                    <div className="mb-3 text-center">на оказание услуг</div>
                    <div className="mb-3 flex justify-between">
                      <span>г. Москва</span>
                      <span>{todayText}</span>
                    </div>
                    <p className="indent-6">
                      <Val d={1700}>{CLIENT.name}</Val>, именуемое в дальнейшем «Заказчик», в лице <Val d={1900}>{signer}</Val>, действующего на основании
                      Устава, с одной стороны, и ООО «Баланс», именуемое в дальнейшем «Исполнитель», с другой стороны, заключили настоящий договор о
                      нижеследующем.
                    </p>
                    <p className="mt-2 indent-6">
                      4.1. Стоимость услуг составляет <Val d={2100}>{amountInWords(CLIENT.amount)}</Val> в месяц, НДС не облагается.
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-4 text-[10.5px] text-[#555]">
                      <div>
                        Заказчик
                        <br />
                        ИНН <Val d={1300}>{CLIENT.inn}</Val>
                        <br />
                        КПП <Val d={1300}>{CLIENT.kpp}</Val>
                      </div>
                      <div>
                        Исполнитель
                        <br />
                        ИНН 7701234564
                      </div>
                    </div>
                    <div className="mt-6 flex items-end gap-2 text-[10.5px] text-[#555]">
                      <span>Заказчик</span>
                      <span className="relative mb-1 h-px w-24 bg-[#bbb]">
                        <span className="absolute -top-5 left-1 font-sans text-[16px] font-semibold text-[#2b4c7e]">x</span>
                      </span>
                      <span>П. С. Иванов</span>
                    </div>

                    <div className="dx-stamp pointer-events-none absolute bottom-4 right-4 font-sans" style={{ animationDelay: '2700ms' }}>
                      <Stamp number={docNumber(24)} date={todayShort} className="h-24 w-24" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Нижняя панель — как в CRM */}
              <div className="mt-auto flex items-center gap-3 border-t border-line bg-card/90 px-6 py-3">
                <span className="flex items-center gap-2 text-[13px] text-ink">
                  <span className="grid h-4 w-4 place-items-center rounded-[4px] bg-brand-600 text-white">
                    <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  </span>
                  Сохранить в карточку клиента
                </span>
                <span className="dx-rise ml-3 text-[12.5px] text-ok" style={{ animationDelay: '2900ms' }}>
                  № {docNumber(24)} готов
                </span>
                <span className="ml-auto rounded-lg bg-brand-600 px-5 py-2.5 text-[14px] font-medium text-white shadow-sm">Скачать DOCX</span>
              </div>
            </div>
          </div>
        </div>
      </Fit>
    </div>
  );
}

const NAV = ['Новый документ', 'Реестр', 'Клиенты', 'Шаблоны', 'Настройки'] as const;

// Те же значки, что в боковом меню CRM (apps/web/src/Layout.tsx).
function NavIcon({ name }: { name: (typeof NAV)[number] }) {
  const common = { width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'Новый документ':
      return (
        <svg {...common}>
          <path d="M6 3h6l3 3v11H6z" />
          <path d="M8.5 13.5l3-3M11.5 13.5l-3-3" />
        </svg>
      );
    case 'Реестр':
      return (
        <svg {...common}>
          <path d="M7.5 3.5h8.5v11" />
          <path d="M4 6h9.5v11H4z" />
          <path d="M6.5 10h4.5M6.5 13h3" />
        </svg>
      );
    case 'Клиенты':
      return (
        <svg {...common}>
          <circle cx="8" cy="7" r="2.6" />
          <path d="M3.5 16a4.5 4.5 0 0 1 9 0" />
          <path d="M13 4.6a2.5 2.5 0 0 1 0 4.8M14 12a4 4 0 0 1 2.5 4" />
        </svg>
      );
    case 'Шаблоны':
      return (
        <svg {...common}>
          <path d="M7 4c-2 0-2 1-2 3s-1 3-2 3c1 0 2 1 2 3s0 3 2 3" />
          <path d="M13 4c2 0 2 1 2 3s1 3 2 3c-1 0-2 1-2 3s0 3-2 3" />
        </svg>
      );
    case 'Настройки':
      return (
        <svg {...common}>
          <path d="M3 7h14M3 13h14" />
          <circle cx="7" cy="7" r="2" fill="currentColor" />
          <circle cx="13" cy="13" r="2" fill="currentColor" />
        </svg>
      );
  }
}

function Picker({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[13px]">
      <span className="text-muted">{label}</span>
      <span className="min-w-0 flex-1 truncate font-medium text-ink">{value}</span>
      {note && <span className="rounded-md bg-ok-bg px-1.5 py-0.5 text-[10.5px] font-medium text-ok">{note}</span>}
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-faint" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </div>
  );
}

function Group({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <section className="dx-fill rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(var(--shadow)/0.04)]" style={{ animationDelay: `${delay}ms` }}>
      <h3 className="mb-3 text-[13.5px] font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="mt-2.5 first:mt-0">
      <div className="mb-1 text-[12px] font-medium text-ink">{label}</div>
      <div className={`truncate rounded-lg border border-line bg-card px-3 py-1.5 text-[13px] ${muted ? 'text-faint' : 'text-ink'}`}>{value}</div>
    </div>
  );
}

// Уменьшает снимок целиком, если ему не хватает ширины: пропорции и вёрстка как на компьютере.
function Fit({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });
  useEffect(() => {
    const measure = () => {
      const w = box.current?.clientWidth ?? SHOT_W;
      const scale = Math.min(1, w / SHOT_W);
      setFit({ scale, height: (inner.current?.offsetHeight ?? 0) * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  const scaled = fit.scale < 1;
  return (
    <div ref={box} style={scaled ? { height: fit.height } : undefined}>
      <div ref={inner} className="origin-top-left" style={scaled ? { width: SHOT_W, transform: `scale(${fit.scale})` } : undefined}>
        {children}
      </div>
    </div>
  );
}

function Val({ children, d }: { children: string; d: number }) {
  return (
    <span className="dx-val" style={{ animationDelay: `${d}ms` }}>
      {children}
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-ok" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}
