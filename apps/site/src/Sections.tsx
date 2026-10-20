import { useState } from 'react';
import { APP_URL, CONTACT_EMAIL, DOWNLOAD_URL } from './links';
import { openLeadForm } from './LeadForm';
import { Reveal } from './motion';
import { reopenCookieChoice } from './Cookies';
import { Guilloche, Logo, SignCross } from './ui';

// Тарифы — из docs/TZ.md, раздел 3. Цены пересматриваются после первых разговоров с ЛПР.
const PLANS = [
  {
    name: 'Старт',
    price: '5 000 ₽',
    per: 'в месяц',
    setup: 'Подключение — 30 000 ₽',
    items: ['До 3 сотрудников', 'До 5 шаблонов', 'Переведём ваши шаблоны в Doxgener', 'Обучение'],
  },
  {
    name: 'Бизнес',
    price: '9 000 ₽',
    per: 'в месяц',
    setup: 'Подключение — 40 000 ₽',
    items: ['До 10 сотрудников', 'До 20 шаблонов', 'Перенесём базу клиентов из Excel', 'Приоритетная поддержка'],
    featured: true,
  },
  {
    name: 'Своя копия',
    price: 'от 150 000 ₽',
    per: 'разово',
    setup: 'Поддержка — по договору',
    items: ['Установка на ваш сервер', 'Данные не покидают фирму', 'Код остаётся у вас'],
  },
];

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-14 border-t border-line/60 px-4 py-28 sm:px-6 sm:py-36">
      <div className="mx-auto max-w-6xl">
        <Reveal className="text-center">
          <h2 className="dx-display text-[34px] font-semibold sm:text-[56px]">Тарифы.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted sm:text-[21px]">Подключение — это работа: шаблоны, база, обучение. Дальше — подписка.</p>
        </Reveal>

        <div className="mt-16 grid gap-4 lg:grid-cols-3">
          {PLANS.map((p, i) => (
            <Reveal
              key={p.name}
              delay={i * 120}
              className={`relative flex flex-col rounded-[28px] border p-8 ${
                p.featured ? 'border-brand-600 bg-card shadow-[0_30px_80px_-30px_rgb(var(--shadow)/0.35)]' : 'border-line/70 bg-card'
              }`}
            >
              {p.featured && (
                <span className="absolute -top-3 left-8 rounded-full bg-brand-600 px-3 py-1 text-[12px] font-medium text-white">Рекомендуем</span>
              )}
              <h3 className="text-[21px] font-semibold tracking-tight">{p.name}</h3>
              <div className="mt-6 flex flex-wrap items-baseline gap-x-2">
                <span className="whitespace-nowrap text-[34px] font-semibold tracking-tight lg:text-[40px]">{p.price}</span>
                <span className="text-[15px] text-muted">{p.per}</span>
              </div>
              <div className="mt-1 text-[14px] text-muted">{p.setup}</div>
              <ul className="mt-7 flex-1 space-y-3 text-[15px]">
                {p.items.map((it) => (
                  <li key={it} className="flex gap-2.5">
                    <svg viewBox="0 0 16 16" className="mt-1 h-4 w-4 shrink-0 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                    {it}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={openLeadForm}
                className={`mt-8 rounded-full px-5 py-3 text-center text-[15px] font-medium transition ${
                  p.featured ? 'bg-brand-600 text-white hover:bg-brand-500' : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                }`}
              >
                {p.name === 'Своя копия' ? 'Обсудить' : 'Подключить'}
              </button>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: 'Нужно что-то устанавливать?',
    a: 'Нет, Doxgener работает в браузере. Подключённым фирмам, кому удобнее, даём приложение для Windows.',
  },
  {
    q: 'Подойдут наши договоры?',
    a: 'Да. При подключении мы переводим ваши шаблоны Word в Doxgener: у каждого шаблона — свой набор полей.',
  },
  {
    q: 'Где хранятся данные клиентов?',
    a: 'У каждой фирмы — свои данные, другие фирмы их не видят. В тарифе «Своя копия» всё живёт на вашем сервере.',
  },
  {
    q: 'А если реквизитов клиента нет в базах?',
    a: 'Реестры знают не всё: по ИНН подтянется то, что там есть, остальное — вставкой текста или вручную. Без подсказок по ИНН Doxgener работает полностью.',
  },
  {
    q: 'Что получится на выходе?',
    a: 'Готовый файл Word по вашему шаблону и запись в реестре документов с номером и датой.',
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-14 border-t border-line/60 px-4 py-28 sm:px-6 sm:py-36">
      <div className="mx-auto max-w-3xl">
        <Reveal>
          <h2 className="dx-display text-center text-[34px] font-semibold sm:text-[56px]">Вопросы.</h2>
        </Reveal>
        <Reveal delay={100} className="mt-12 divide-y divide-line border-y border-line">
          {FAQ.map((f, i) => (
            <div key={f.q}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                className="flex w-full items-center justify-between gap-6 py-6 text-left text-[18px] font-medium tracking-tight sm:text-[21px]"
              >
                {f.q}
                <svg
                  viewBox="0 0 20 20"
                  className={`h-5 w-5 shrink-0 text-muted transition-transform duration-300 ${open === i ? 'rotate-45' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                >
                  <path d="M10 4v12M4 10h12" />
                </svg>
              </button>
              <div className={`grid transition-all duration-500 ease-out ${open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <p className="overflow-hidden pr-10 text-[16px] leading-relaxed text-muted sm:text-[17px]">
                  <span className="block pb-6">{f.a}</span>
                </p>
              </div>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function Contact() {
  return (
    <section id="contact" className="relative scroll-mt-14 overflow-hidden border-t border-line/60 px-4 py-24 text-center sm:px-6 sm:py-32">
      <Guilloche className="opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)] dark:opacity-35" />
      <Reveal className="relative">
        <SignCross className="mx-auto mb-8 h-14 w-14 text-brand-600" delay={200} />
        <h2 className="dx-display text-[34px] font-semibold sm:text-[56px]">Подключим вашу фирму.</h2>
        <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted sm:text-[21px]">Оставьте контакт. Покажем Doxgener на ваших шаблонах.</p>
      </Reveal>
      <Reveal delay={120} className="relative mt-10">
        <button
          type="button"
          onClick={openLeadForm}
          className="rounded-full bg-brand-600 px-8 py-3.5 text-[17px] font-medium text-white shadow-sm transition hover:bg-brand-500"
        >
          Оставить заявку
        </button>
        <div className="mt-4 text-[14px] text-muted">
          Или напишите: <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand-700 hover:underline">{CONTACT_EMAIL}</a>
        </div>
      </Reveal>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line/60 px-4 py-10 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-4 text-[13px] text-muted">
        <Logo height={18} />
        <span>© 2026 Doxgener</span>
        <nav className="ml-auto flex flex-wrap gap-x-6 gap-y-2">
          <a href="/#demo" className="hover:text-ink">Попробовать</a>
          <a href="/#pricing" className="hover:text-ink">Тарифы</a>
          <a href="/privacy.html" className="hover:text-ink">Конфиденциальность</a>
          <button type="button" onClick={reopenCookieChoice} className="hover:text-ink">Настройки cookie</button>
          <a href={APP_URL} className="hover:text-ink">Войти</a>
          <a href={DOWNLOAD_URL} className="hover:text-ink">Скачать для Windows — для клиентов</a>
        </nav>
      </div>
    </footer>
  );
}
