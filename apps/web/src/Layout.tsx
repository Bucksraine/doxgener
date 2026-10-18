import type { ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from './auth';
import { Logo } from './ui';

const ROLE_LABELS = { owner: 'Владелец', staff: 'Сотрудник', superadmin: 'Суперадмин' } as const;

// Иконки — простые линии 20×20, чтобы не тянуть библиотеку.
const icons: Record<string, ReactNode> = {
  new: <path d="M10 4v12M4 10h12" />,
  registry: <path d="M5 4h10v12H5zM8 8h4M8 11h4" />,
  clients: <path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-4 8a4 4 0 0 1 8 0M14 9a2.5 2.5 0 1 0 0-5M13 13a4 4 0 0 1 4 4" />,
  templates: <path d="M6 3h6l3 3v11H6zM12 3v3h3" />,
  settings: <path d="M10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6-3h1M3 10h1M10 3v1M10 16v1M14.5 5.5l.7-.7M4.8 15.2l.7-.7M14.5 14.5l.7.7M4.8 4.8l.7.7" />,
};

function Icon({ name }: { name: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  );
}

export function Layout() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-medium transition ${
      isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-canvas hover:text-ink'
    }`;

  const nav = [
    { to: '/', label: 'Новый документ', icon: 'new', end: true },
    { to: '/documents', label: 'Реестр', icon: 'registry' },
    { to: '/clients', label: 'Клиенты', icon: 'clients' },
    { to: '/templates', label: 'Шаблоны', icon: 'templates' },
    ...(me.user.role !== 'staff' ? [{ to: '/settings', label: 'Настройки', icon: 'settings' }] : []),
  ];

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-3 py-4">
        <div className="mb-7 px-2.5 pt-1">
          <Logo height={30} />
        </div>
        {me.organization && (
          <nav className="flex flex-col gap-0.5">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={item}>
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="mt-auto border-t border-line px-2 pt-4">
          <div className="truncate text-sm font-medium">{me.organization?.name ?? 'Без организации'}</div>
          <div className="truncate text-sm text-muted">
            {me.user.name} · {ROLE_LABELS[me.user.role]}
          </div>
          <button
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="mt-2 text-sm text-brand-700 hover:underline"
          >
            Выйти
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-8 py-7">
        <Outlet />
      </main>
    </div>
  );
}
