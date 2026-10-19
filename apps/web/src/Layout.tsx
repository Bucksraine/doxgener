import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from './auth';
import { useTheme } from './theme';
import { Guilloche, Logo } from './ui';

const ROLE_LABELS = { owner: 'Владелец', staff: 'Сотрудник', superadmin: 'Суперадмин' } as const;

// Иконки — линии 20×20; у каждой своё короткое действие со смыслом при наведении (index.css, .dx-nav).
function Icon({ name }: { name: string }) {
  const common = { width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    // Лист, на котором при наведении ставится крестик подписи — тот самый «x» из названия.
    case 'new':
      return (
        <svg {...common}>
          <path d="M6 3h6l3 3v11H6z" />
          <path className="dx-sign" d="M8.5 13.5l3-3M11.5 13.5l-3-3" />
        </svg>
      );
    // Стопка выпущенных договоров — листы расходятся веером.
    case 'registry':
      return (
        <svg {...common}>
          <path className="dx-back" d="M7.5 3.5h8.5v11" />
          <g className="dx-front">
            <path d="M4 6h9.5v11H4z" />
            <path d="M6.5 10h4.5M6.5 13h3" />
          </g>
        </svg>
      );
    // Клиент и рядом второй — база растёт.
    case 'clients':
      return (
        <svg {...common}>
          <circle cx="8" cy="7" r="2.6" />
          <path d="M3.5 16a4.5 4.5 0 0 1 9 0" />
          <path className="dx-second" d="M13 4.6a2.5 2.5 0 0 1 0 4.8M14 12a4 4 0 0 1 2.5 4" />
        </svg>
      );
    // Фигурные скобки разметки шаблона — раздвигаются, как будто освобождают место под значение.
    case 'templates':
      return (
        <svg {...common}>
          <path className="dx-brace-l" d="M7 4c-2 0-2 1-2 3s-1 3-2 3c1 0 2 1 2 3s0 3 2 3" />
          <path className="dx-brace-r" d="M13 4c2 0 2 1 2 3s1 3 2 3c-1 0-2 1-2 3s0 3-2 3" />
        </svg>
      );
    // Ползунки вместо шестерёнки — бегунки сдвигаются навстречу.
    case 'settings':
      return (
        <svg {...common}>
          <path d="M3 7h14M3 13h14" />
          <circle className="dx-knob-a" cx="7" cy="7" r="2" fill="currentColor" />
          <circle className="dx-knob-b" cx="13" cy="13" r="2" fill="currentColor" />
        </svg>
      );
    default:
      return null;
  }
}

export function Layout() {
  const { me, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  if (!me) return null;

  const item = ({ isActive }: { isActive: boolean }) =>
    `dx-nav flex items-center justify-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition xl:justify-start ${
      isActive ? 'bg-brand-50 text-brand-700' : 'text-muted hover:bg-canvas hover:text-ink'
    }`;

  const nav = [
    { to: '/', label: 'Новый документ', icon: 'new', end: true },
    { to: '/documents', label: 'Реестр', icon: 'registry' },
    { to: '/clients', label: 'Клиенты', icon: 'clients' },
    { to: '/templates', label: 'Шаблоны', icon: 'templates' },
    ...(me.user.role !== 'staff' ? [{ to: '/settings', label: 'Настройки', icon: 'settings' }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Телефон: шапка с логотипом и разделами в одну строку */}
      <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur md:hidden">
        <div className="flex items-center gap-3 px-4 pb-2 pt-3">
          <Logo height={24} />
          <button onClick={toggle} className="ml-auto rounded-md px-2 py-1 text-sm text-muted" aria-label="Сменить тему">
            {theme === 'dark' ? 'Светлая' : 'Тёмная'}
          </button>
        </div>
        {me.organization && (
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `dx-nav flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-muted'
                  }`
                }
              >
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      {/* Боковое меню: на средних экранах — только иконки (больше места документу), на широких — полностью */}
      <aside className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col overflow-hidden border-r border-line bg-card px-2 py-4 md:flex xl:w-60 xl:px-3">
        {/* Розетка гильоша в углу панели — фирменный знак «гербовой бумаги», почти незаметный */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-80 overflow-hidden xl:block">
          <div className="absolute -bottom-40 -left-40 h-96 w-[34rem] opacity-90 dark:opacity-70">
            <Guilloche />
          </div>
        </div>
        <div className="relative mb-7 flex justify-center pt-1 xl:justify-start xl:px-2.5">
          <span className="hidden xl:block">
            <Logo height={30} />
          </span>
          <img src="/favicon.svg" alt="Doxgener" className="size-9 xl:hidden" />
        </div>
        {me.organization && (
          <nav className="relative flex flex-col gap-0.5">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={item} title={n.label}>
                <Icon name={n.icon} />
                <span className="hidden xl:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
        <div className="relative mt-auto border-t border-line pt-4 xl:px-2">
          <div className="hidden xl:block">
            <div className="truncate text-sm font-medium">{me.organization?.name ?? 'Без организации'}</div>
            <div className="truncate text-sm text-muted">
              {me.user.name} · {ROLE_LABELS[me.user.role]}
            </div>
          </div>
          <div className="mt-2 flex flex-col items-center gap-1 text-sm xl:flex-row xl:gap-3">
            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              title="Выйти"
              className="rounded-md px-2 py-1 text-brand-700 hover:bg-canvas xl:px-0 xl:hover:bg-transparent xl:hover:underline"
            >
              <span className="hidden xl:inline">Выйти</span>
              <svg className="xl:hidden" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 4H5v12h3M12 6l4 4-4 4M16 10H8" />
              </svg>
            </button>
            <button
              onClick={toggle}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-muted transition hover:bg-canvas hover:text-ink xl:ml-auto"
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            >
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <circle cx="10" cy="10" r="3.5" />
                  <path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
                  <path d="M16 12.5A6.5 6.5 0 0 1 7.5 4a6.5 6.5 0 1 0 8.5 8.5Z" />
                </svg>
              )}
              <span className="hidden xl:inline">{theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>
            </button>
          </div>
        </div>
      </aside>
      <main className="dx-ruled min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7">
        <Outlet />
      </main>
    </div>
  );
}
