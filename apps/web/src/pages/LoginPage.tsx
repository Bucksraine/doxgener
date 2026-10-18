import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { api, errorText } from '../api';
import { useAuth } from '../auth';
import { Alert, Button, CenteredCard, Field } from '../ui';
import { validateLoginForm, type LoginForm } from './login-form';

export function LoginPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' });
  const [errors, setErrors] = useState<ReturnType<typeof validateLoginForm>>({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateLoginForm(form);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api('/auth/login', { body: { email: form.email.trim(), password: form.password } });
      await refresh();
      navigate('/');
    } catch (err) {
      setServerError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <CenteredCard title="Вход в кабинет" subtitle="Договоры вашей фирмы — без ошибок">
      <form onSubmit={onSubmit} noValidate>
        {serverError && <Alert>{serverError}</Alert>}
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={errors.email}
        />
        <Field
          label="Пароль"
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
        />
        <Button type="submit" disabled={busy} className="mt-2 w-full">
          {busy ? 'Входим…' : 'Войти'}
        </Button>
      </form>
    </CenteredCard>
  );
}
