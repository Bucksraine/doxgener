import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from './auth';

const ROLE_LABELS = { owner: 'владелец', staff: 'сотрудник', superadmin: 'суперадмин' } as const;

export function Layout() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;

  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-1.5 ${isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'}`;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <span className="font-semibold">Doxgener</span>
          {me.organization && (
            <nav className="flex gap-1">
              <NavLink to="/" end className={link}>
                Главная
              </NavLink>
              <NavLink to="/clients" className={link}>
                Клиенты
              </NavLink>
              <NavLink to="/templates" className={link}>
                Шаблоны
              </NavLink>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-600">
              {me.organization?.name ?? 'Без организации'} · {me.user.name} ({ROLE_LABELS[me.user.role]})
            </span>
            <button
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="text-blue-700 hover:underline"
            >
              Выйти
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
