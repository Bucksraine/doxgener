import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorText } from '../../api';
import { useAuth } from '../../auth';
import { Alert, Badge, Button, Card, inputClass } from '../../ui';

type User = { id: string; email: string; name: string; role: 'owner' | 'staff'; status: 'active' | 'disabled'; lastLoginAt: string | null };
type Invite = { id: string; email: string; role: 'owner' | 'staff'; expiresAt: string };
type Data = { users: User[]; invites: Invite[]; limit: number; used: number };

const ROLE = { owner: 'Владелец', staff: 'Сотрудник' } as const;

// Ссылка, которую владелец пересылает сам (почты в MVP нет), — с кнопкой «Скопировать».
function LinkBox({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mb-4 animate-[dx-rise_.25s_ease_both] rounded-xl border border-brand-200 bg-brand-50 p-4">
      <div className="mb-2 flex items-center">
        <span className="text-sm font-medium text-brand-800">{title}</span>
        <button onClick={onClose} className="ml-auto text-sm text-muted hover:text-ink">
          Закрыть
        </button>
      </div>
      <div className="flex gap-2">
        <input readOnly value={url} className={`${inputClass} font-mono text-sm`} onFocus={(e) => e.target.select()} />
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? 'Скопировано' : 'Скопировать'}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">Отправьте ссылку человеку в мессенджере или почте. Она действует 7 дней и работает один раз.</p>
    </div>
  );
}

export function UsersTab() {
  const { me } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'staff' | 'owner'>('staff');
  const [link, setLink] = useState<{ title: string; url: string } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api<Data>('/org/users').then(setData).catch((e) => setError(errorText(e))), []);
  useEffect(() => {
    void load();
  }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const r = await api<{ url: string }>('/org/users', { body: { email: email.trim(), role } });
      setLink({ title: `Приглашение для ${email.trim()}`, url: r.url });
      setEmail('');
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function update(u: User, patch: Partial<Pick<User, 'role' | 'status'>>) {
    setError('');
    try {
      await api(`/org/users/${u.id}`, { method: 'PATCH', body: patch });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function resetLink(u: User) {
    try {
      const r = await api<{ url: string }>(`/org/users/${u.id}/password-reset`, { method: 'POST' });
      setLink({ title: `Ссылка для нового пароля — ${u.name}`, url: r.url });
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function revoke(i: Invite) {
    await api(`/org/invites/${i.id}`, { method: 'DELETE' }).catch((err) => setError(errorText(err)));
    await load();
  }

  if (!data) return error ? <Alert>{error}</Alert> : null;
  const full = data.used >= data.limit;

  return (
    <div>
      {error && <Alert>{error}</Alert>}
      {link && <LinkBox title={link.title} url={link.url} onClose={() => setLink(null)} />}

      <Card className="mb-4 p-5">
        <div className="mb-3 flex items-baseline">
          <h2 className="text-[15px] font-semibold">Пригласить сотрудника</h2>
          <span className="ml-auto text-sm text-muted">
            мест по тарифу: {data.used} из {data.limit}
          </span>
        </div>
        <form onSubmit={invite} className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            className={`${inputClass} min-w-60 flex-1`}
            placeholder="name@firma.ru"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={full}
          />
          <div className="w-40"><select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as typeof role)} disabled={full}>
            <option value="staff">Сотрудник</option>
            <option value="owner">Владелец</option>
          </select></div>
          <Button type="submit" disabled={full || !email.trim()}>
            Получить ссылку
          </Button>
        </form>
        {full && <p className="mt-2 text-sm text-muted">Все места по тарифу заняты — отключите кого-то или перейдите на тариф «Бизнес».</p>}
      </Card>

      <Card className="overflow-hidden">
        <div className="divide-y divide-line">
          {data.users.map((u) => {
            const self = u.id === me?.user.id;
            return (
              <div key={u.id} className={`flex flex-wrap items-center gap-3 px-5 py-3.5 ${u.status === 'disabled' ? 'opacity-60' : ''}`}>
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                  {u.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 truncate font-medium">
                    {u.name}
                    {self && <Badge>это вы</Badge>}
                    {u.status === 'disabled' && <Badge tone="danger">отключён</Badge>}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {u.email} · {u.lastLoginAt ? `заходил ${new Date(u.lastLoginAt).toLocaleDateString('ru-RU')}` : 'ещё не заходил'}
                  </div>
                </div>
                <div className="w-36"><select
                  className={`${inputClass} py-1.5 text-sm`}
                  value={u.role}
                  disabled={self}
                  onChange={(e) => update(u, { role: e.target.value as User['role'] })}
                >
                  <option value="staff">{ROLE.staff}</option>
                  <option value="owner">{ROLE.owner}</option>
                </select></div>
                {!self && (
                  <>
                    <button onClick={() => resetLink(u)} className="rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-canvas hover:text-ink">
                      Новый пароль
                    </button>
                    <button
                      onClick={() => update(u, { status: u.status === 'active' ? 'disabled' : 'active' })}
                      className={`rounded-lg px-2.5 py-1 text-sm transition ${u.status === 'active' ? 'text-danger hover:bg-danger-bg' : 'text-brand-700 hover:bg-brand-50'}`}
                    >
                      {u.status === 'active' ? 'Отключить' : 'Включить'}
                    </button>
                  </>
                )}
              </div>
            );
          })}
          {data.invites.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-brand-200 text-brand-700">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6l7 5 7-5M3 6h14v9H3z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{i.email}</div>
                <div className="text-sm text-muted">
                  приглашён как {ROLE[i.role].toLowerCase()} · ссылка до {new Date(i.expiresAt).toLocaleDateString('ru-RU')}
                </div>
              </div>
              <button onClick={() => revoke(i)} className="rounded-lg px-2.5 py-1 text-sm text-muted transition hover:bg-danger-bg hover:text-danger">
                Отозвать
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
