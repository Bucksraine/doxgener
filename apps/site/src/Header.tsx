import { useState } from 'react';
import { openLeadForm } from './LeadForm';
import { APP_URL, DOWNLOAD_URL } from './links';
import { useTheme } from './theme';
import { Logo } from './ui';

const NAV = [
  { href: '/#how', label: 'Как это работает' },
  { href: '/#demo', label: 'Попробовать' },
  { href: '/#pricing', label: 'Тарифы' },
  { href: '/#faq', label: 'Вопросы' },
];

// Шапка как у Apple: тонкая, матовая, всегда сверху. «Скачать» — скромная ссылка для подключённых фирм.
export function Header() {
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/75 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <a href="/#top" className="shrink-0" aria-label="Doxgener — на главную">
          <Logo height={22} />
        </a>
        <nav className="hidden items-center gap-6 text-[13.5px] text-muted md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="transition hover:text-ink">
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 text-[13.5px]">
          <a
            href={DOWNLOAD_URL}
            title="Приложение для Windows — для фирм, которые уже подключены"
            className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-muted transition hover:bg-brand-50 hover:text-ink lg:inline-flex"
          >
            <DownloadIcon />
            Скачать
          </a>
          <a href={APP_URL} className="hidden rounded-full px-3 py-1.5 text-muted transition hover:bg-brand-50 hover:text-ink sm:inline-block">
            Войти
          </a>
          <button
            type="button"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-brand-50 hover:text-ink"
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            type="button"
            onClick={openLeadForm}
            className="ml-1 whitespace-nowrap rounded-full bg-brand-600 px-3.5 py-1.5 font-medium text-white transition hover:bg-brand-500"
          >
            Подключить фирму
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label="Меню"
            aria-expanded={open}
            className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-brand-50 md:hidden"
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              {open ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 7h14M3 13h14" />}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line/70 px-4 pb-4 pt-2 md:hidden">
          {[...NAV, { href: APP_URL, label: 'Войти' }, { href: DOWNLOAD_URL, label: 'Скачать для Windows — для клиентов' }].map((n) => (
            <a
              key={n.label}
              href={n.href}
              onClick={() => setOpen(false)}
              className="block border-b border-line/60 py-3 text-[15px] text-ink last:border-0"
            >
              {n.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5Z" />
    </svg>
  );
}
