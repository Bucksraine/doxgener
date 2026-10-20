import { useEffect, useState, type ReactNode } from 'react';
import { Reveal, reducedMotion, useInView } from './motion';
import { docNumber } from './today';

// Doxgener — не «генератор одного договора», а CRM для договоров. Блок намеренно компактный:
// одна карточка, разделы сменяют друг друга сами (или по нажатию), остальное — строкой пометок.
// Показываем только то, что уже есть в CRM.
const SECTIONS = [
  {
    id: 'clients',
    tab: 'Клиенты',
    title: 'База клиентов',
    text: 'Реквизиты сохраняются в карточку. Следующий договор с клиентом без повторного ввода, дубли по ИНН не появятся.',
    visual: () => <ClientsVisual />,
  },
  {
    id: 'registry',
    tab: 'Реестр',
    title: 'Реестр документов',
    text: 'Каждый договор с номером, датой и автором. Найти, скачать, перевыпустить.',
    visual: () => <RegistryVisual />,
  },
  {
    id: 'templates',
    tab: 'Шаблоны',
    title: 'Ваши шаблоны',
    text: 'Договоры вашей фирмы в Word. У каждого шаблона свои поля: форма показывает только нужные.',
    visual: () => <TemplatesVisual />,
  },
];

export function System() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ref, inView] = useInView<HTMLDivElement>(0.3);

  // Разделы листаются сами, пока блок на экране и человек сам ничего не выбрал.
  useEffect(() => {
    if (!inView || paused || reducedMotion()) return;
    const id = setInterval(() => setActive((a) => (a + 1) % SECTIONS.length), 4200);
    return () => clearInterval(id);
  }, [inView, paused]);

  const s = SECTIONS[active]!;
  return (
    <section className="border-t border-line/60 px-4 py-24 sm:px-6 sm:py-32">
      <div className="mx-auto max-w-4xl">
        <Reveal className="text-center">
          <p className="mb-3 text-[15px] font-medium text-brand-700">Это не генератор. Это CRM.</p>
          <h2 className="dx-display text-[30px] font-semibold sm:text-[44px]">Вся работа с договорами в одном месте.</h2>
        </Reveal>

        <Reveal delay={100} className="mt-12">
          <div ref={ref} className="overflow-hidden rounded-[28px] border border-line/70 bg-card">
            <div className="flex justify-center gap-1 border-b border-line/70 p-2" role="tablist">
              {SECTIONS.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => {
                    setActive(i);
                    setPaused(true);
                  }}
                  className={`rounded-full px-4 py-1.5 text-[14px] font-medium transition ${i === active ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink'}`}
                >
                  {x.tab}
                </button>
              ))}
            </div>
            <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex h-[210px] items-center justify-center bg-canvas/60 px-6">
                <div key={s.id} className="dx-rise flex w-full justify-center">
                  {s.visual()}
                </div>
              </div>
              <div key={s.id} className="dx-rise flex flex-col justify-center p-6 sm:p-8">
                <h3 className="text-[21px] font-semibold tracking-tight">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
              </div>
            </div>
          </div>
        </Reveal>

        {/* Остальное — одной строкой, чтобы не перегружать */}
        <Reveal className="mt-6 flex flex-wrap justify-center gap-2">
          {['Нумерация сама', 'Сотрудники по приглашению', 'Браузер и приложение для Windows', 'У каждой фирмы свои данные'].map((t) => (
            <span key={t} className="rounded-full border border-line/80 bg-card px-3.5 py-1.5 text-[13px] text-muted">
              {t}
            </span>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

// Строки, которые выезжают по очереди, когда плитку докрутили.
function Rows({ children }: { children: ReactNode[] }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  return (
    <div ref={ref} className="w-full max-w-[300px] space-y-1.5">
      {children.map((c, i) => (
        <div
          key={i}
          className="transition-all duration-700 ease-out"
          style={{ opacity: inView ? 1 : 0, transform: inView ? 'none' : 'translateY(10px)', transitionDelay: `${200 + i * 120}ms` }}
        >
          {c}
        </div>
      ))}
    </div>
  );
}

const row = 'flex items-center gap-3 rounded-xl border border-line/70 bg-card px-3 py-2 text-[13px]';
const badge = 'rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700';

function ClientsVisual() {
  const clients: [string, string, string][] = [
    ['ООО «Северный ветер»', 'ООО', '7704123450'],
    ['ИП Петрова А. В.', 'ИП', '500100732259'],
    ['ООО «Баланс-Плюс»', 'ООО', '7701234564'],
  ];
  return (
    <Rows>
      {[
        <div key="s" className="mb-1 flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[13px] text-faint">
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <circle cx="7" cy="7" r="4.5" />
            <path d="m10.5 10.5 3 3" />
          </svg>
          Поиск по названию или ИНН
        </div>,
        ...clients.map(([n, t, inn]) => (
          <div key={n} className={row}>
            <span className={badge}>{t}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{n}</span>
            <span className="font-mono text-[11px] text-faint">{inn.slice(0, 4)}…</span>
          </div>
        )),
      ]}
    </Rows>
  );
}

function RegistryVisual() {
  const docs: [number, string, string][] = [
    [24, 'ООО «Северный ветер»', 'Договор ООО'],
    [23, 'ИП Петрова А. В.', 'Договор ИП'],
    [22, 'ООО «Баланс-Плюс»', 'Допсоглашение'],
  ];
  return (
    <Rows>
      {docs.map(([n, c, t]) => (
        <div key={n} className={row}>
          <span className="w-[84px] shrink-0 whitespace-nowrap font-medium tabular-nums text-ink">№ {docNumber(n)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-ink">{c}</span>
            <span className="block text-[11px] text-faint">{t}</span>
          </span>
          <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-brand-600" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-label="Скачать">
            <path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10" />
          </svg>
        </div>
      ))}
    </Rows>
  );
}

function TemplatesVisual() {
  const [ref, inView] = useInView<HTMLDivElement>(0.4);
  const tpl: [string, number][] = [
    ['Договор ООО', 18],
    ['Договор ИП', 15],
    ['Допсоглашение', 7],
  ];
  return (
    <div ref={ref} className="flex items-end justify-center gap-3">
      {tpl.map(([name, fields], i) => (
        <div
          key={name}
          className="flex w-[86px] flex-col rounded-lg border border-line/80 bg-white p-2.5 shadow-[0_10px_24px_-12px_rgb(19_35_63/0.35)] transition-all duration-700 ease-out"
          style={{
            opacity: inView ? 1 : 0,
            transform: inView ? `rotate(${(i - 1) * 4}deg) translateY(${i === 1 ? -8 : 0}px)` : 'translateY(16px)',
            transitionDelay: `${200 + i * 140}ms`,
          }}
        >
          <span className="mb-1.5 text-[9px] font-bold uppercase tracking-wide text-[#2b4c7e]">.docx</span>
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="mb-1 h-1 rounded bg-[#e6ebf2]" style={{ width: `${90 - k * 12}%` }} />
          ))}
          <span className="mt-1.5 text-[10.5px] font-medium leading-tight text-[#1a1a1a]">{name}</span>
          <span className="text-[9.5px] text-[#8a94a0]">{fields} полей</span>
        </div>
      ))}
    </div>
  );
}

