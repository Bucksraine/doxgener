import { amountInWords, declineName, type GCase } from '@doxgener/core';
import { useEffect, useState, type ReactNode } from 'react';
import { Reveal, reducedMotion, useInView } from './motion';

// Три плитки — три вещи, которые Doxgener делает за бухгалтера. Каждая оживает, когда до неё докрутили.
export function Features() {
  return (
    <section className="px-4 py-28 sm:px-6 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <h2 className="dx-display mx-auto max-w-3xl text-center text-[34px] font-semibold sm:text-[56px]">Мелочи, на которых ошибаются.</h2>
          <p className="mx-auto mt-4 max-w-xl text-center text-[17px] text-muted sm:text-[21px]">Doxgener делает их сам.</p>
        </Reveal>

        <div className="mt-16 grid gap-4 md:grid-cols-2">
          <InnTile />
          <Tile title="Склонение" text="ФИО и должность — в нужном падеже, в каждом месте договора." delay={120}>
            <DeclineDemo />
          </Tile>
          <Tile title="Сумма прописью" text="Цифрами и словами. Без опечаток в «тысячах»." delay={240}>
            <AmountDemo />
          </Tile>
        </div>
      </div>
    </section>
  );
}

function Tile({ title, text, delay, children }: { title: string; text: string; delay: number; children: ReactNode }) {
  return (
    <Reveal delay={delay} className="flex flex-col overflow-hidden rounded-[28px] border border-line/70 bg-card">
      <div className="grid min-h-[210px] place-items-center bg-canvas/60 px-6 py-10">{children}</div>
      <div className="p-7">
        <h3 className="text-[21px] font-semibold tracking-tight">{title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{text}</p>
      </div>
    </Reveal>
  );
}

const INN = '7704123450';

// По ИНН подтягиваем то, что есть в ЕГРЮЛ (через DaData на сервере CRM). Честно показываем, чего там нет:
// расчётного счёта в открытых реестрах не бывает, а телефон и почта — через раз. Ручная правка всегда главнее.
const FROM_REGISTRY: [string, string][] = [
  ['Название', 'ООО «Северный ветер»'],
  ['КПП', '770401001'],
  ['ОГРН', '1027700123450'],
  ['Руководитель', 'Генеральный директор Иванов Пётр Сергеевич'],
  ['Адрес', 'г. Москва, ул. Примерная, д. 1'],
];

function InnTile() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const [typed, setTyped] = useState(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reducedMotion()) {
      setTyped(INN.length);
      setShown(FROM_REGISTRY.length + 1);
      return;
    }
    let t = 0;
    const id = setInterval(() => {
      t += 1;
      if (t <= INN.length) setTyped(t);
      else if (t > INN.length + 3) setShown((s) => Math.min(s + 1, FROM_REGISTRY.length + 1));
      if (t > INN.length + 4 + FROM_REGISTRY.length * 2) clearInterval(id);
    }, 90);
    return () => clearInterval(id);
  }, [inView]);

  return (
    <Reveal className="overflow-hidden rounded-[28px] border border-line/70 bg-card md:col-span-2">
      <div className="grid items-center gap-8 p-7 sm:p-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-14">
        <div>
          <h3 className="dx-display text-[28px] font-semibold sm:text-[40px]">Начните с ИНН.</h3>
          <p className="mt-4 text-[16px] leading-relaxed text-muted sm:text-[18px]">
            Название, КПП, ОГРН, руководитель и адрес подтянутся из ЕГРЮЛ.
          </p>
          <p className="mt-3 text-[16px] leading-relaxed text-muted sm:text-[18px]">
            Расчётного счёта в открытых реестрах нет — его вставьте из карточки клиента. Банк и корсчёт найдём по БИК.
          </p>
          <p className="mt-5 text-[14px] text-faint">Любое подтянутое значение можно поправить — ваша правка главнее.</p>
        </div>

        <div ref={ref} className="rounded-2xl border border-line bg-canvas/50 p-5 sm:p-6">
          <div className="mb-1.5 text-[12px] font-medium text-muted">ИНН</div>
          <div className="flex gap-[3px]">
            {INN.split('').map((d, i) => (
              <span
                key={i}
                className={`grid h-9 w-[22px] place-items-center rounded-md border bg-card font-mono text-[15px] sm:w-7 ${
                  i < typed ? 'border-brand-300 text-ink' : 'border-line text-transparent'
                }`}
              >
                {d}
              </span>
            ))}
          </div>

          <div className="mt-5 divide-y divide-line">
            {FROM_REGISTRY.map(([label, value], i) => (
              <div
                key={label}
                className="flex items-baseline gap-3 py-2 transition-all duration-500"
                style={{ opacity: i < shown ? 1 : 0, transform: `translateY(${i < shown ? 0 : 6}px)` }}
              >
                <span className="w-24 shrink-0 text-[13px] text-muted">{label}</span>
                <span className="min-w-0 flex-1 text-[14px] text-ink">{value}</span>
                <span className="hidden shrink-0 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700 sm:inline">ЕГРЮЛ</span>
              </div>
            ))}
            <div
              className="flex items-baseline gap-3 py-2 transition-all duration-500"
              style={{ opacity: shown > FROM_REGISTRY.length ? 1 : 0, transform: `translateY(${shown > FROM_REGISTRY.length ? 0 : 6}px)` }}
            >
              <span className="w-24 shrink-0 text-[13px] text-muted">Р/с</span>
              <span className="min-w-0 flex-1 rounded-md border border-dashed border-line px-2 py-0.5 text-[13px] text-faint">вставьте из карточки</span>
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}


const CASES: { gcase: GCase | null; label: string }[] = [
  { gcase: null, label: 'Именительный' },
  { gcase: 'genitive', label: 'в лице кого' },
  { gcase: 'dative', label: 'кому' },
  { gcase: 'instrumental', label: 'кем' },
];
const NAME = 'Иванова Анна Сергеевна';

function DeclineDemo() {
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!inView || reducedMotion()) return;
    const id = setInterval(() => setI((v) => (v + 1) % CASES.length), 1800);
    return () => clearInterval(id);
  }, [inView]);
  return (
    <div ref={ref} className="relative h-[72px] w-full text-center">
      {CASES.map((c, k) => (
        <div
          key={c.label}
          className="absolute inset-0 transition-all duration-500"
          style={{ opacity: k === i ? 1 : 0, transform: `translateY(${k === i ? 0 : k < i ? -12 : 12}px)` }}
        >
          <div className="text-[12px] font-medium uppercase tracking-wider text-faint">{c.label}</div>
          <div className="mt-2 text-[21px] font-medium tracking-tight text-ink">{c.gcase ? declineName(NAME, c.gcase) : NAME}</div>
        </div>
      ))}
    </div>
  );
}

const AMOUNT = 45000;

function AmountDemo() {
  const [ref, inView] = useInView<HTMLDivElement>(0.5);
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reducedMotion()) return setV(AMOUNT);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1400);
      setV(Math.round((AMOUNT * (1 - (1 - t) ** 3)) / 500) * 500);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView]);
  const words = amountInWords(v);
  const open = words.indexOf('(');
  return (
    <div ref={ref} className="w-full text-center">
      <div className="text-[44px] font-semibold tabular-nums tracking-tight text-ink">{v.toLocaleString('ru-RU')} ₽</div>
      <div className="mt-1 min-h-[44px] text-[14px] leading-snug text-muted">{words.slice(open)}</div>
    </div>
  );
}
