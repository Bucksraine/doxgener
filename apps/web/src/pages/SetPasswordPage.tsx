import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, errorText } from '../api';
import { useAuth } from '../auth';
import { Alert, Button, CenteredCard, Field } from '../ui';

type Info = { email: string; organization: string };

// Одна страница для приглашения (/invite/:token) и сброса пароля (/reset/:token).
export function SetPasswordPage({ kind }: { kind: 'invite' | 'password_reset' }) {
  const { token = '' } = useParams();
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [info, setInfo] = useState<Info | null>(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Info>(`/auth/invite/${encodeURIComponent(token)}?kind=${kind}`)
      .then(setInfo)
      .catch((e) => setLoadError(errorText(e)));
  }, [token, kind]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (kind === 'invite' && !name.trim()) return setError('Введите имя');
    if (password.length < 8) return setError('Пароль — не короче 8 символов');
    if (password !== repeat) return setError('Пароли не совпадают');
    setBusy(true);
    try {
      if (kind === 'invite') {
        await api('/auth/invite/accept', { body: { token, name: name.trim(), password } });
        await refresh();
        navigate('/');
      } else {
        await api('/auth/password-reset/accept', { body: { token, password } });
        setDone(true);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const title = kind === 'invite' ? 'Приглашение в Doxgener' : 'Новый пароль';

  if (loadError) {
    return (
      <CenteredCard title={title}>
        <Alert>{loadError}</Alert>
        <Link to="/login" className="text-brand-700 hover:underline">
          Ко входу
        </Link>
      </CenteredCard>
    );
  }
  if (done) {
    return (
      <CenteredCard title={title}>
        <Alert tone="info">Пароль изменён. Войдите с новым паролем.</Alert>
        <Link to="/login" className="text-brand-700 hover:underline">
          Ко входу
        </Link>
      </CenteredCard>
    );
  }
  if (!info) return <CenteredCard title={title} subtitle="Проверяем ссылку…">{null}</CenteredCard>;

  return (
    <CenteredCard title={title} subtitle={`${info.organization} · ${info.email}`}>
      <form onSubmit={onSubmit} noValidate>
        {error && <Alert>{error}</Alert>}
        {kind === 'invite' && (
          <Field label="Ваше имя" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        )}
        <Field
          label="Пароль"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Field
          label="Пароль ещё раз"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
        <Button type="submit" disabled={busy} className="mt-2 w-full">
          {kind === 'invite' ? 'Задать пароль и войти' : 'Сохранить пароль'}
        </Button>
      </form>
    </CenteredCard>
  );
}
