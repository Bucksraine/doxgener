import { useState, type FormEvent } from 'react';
import { validateLoginForm, type LoginForm } from './login-form';

export function LoginPage() {
  const [form, setForm] = useState<LoginForm>({ email: '', password: '' });
  const [errors, setErrors] = useState<ReturnType<typeof validateLoginForm>>({});

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErrors(validateLoginForm(form));
    // Запрос к /api/auth/login появится вместе с авторизацией (F-1).
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={onSubmit}
        noValidate
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <h1 className="mb-1 text-2xl font-semibold">Doxgener</h1>
        <p className="mb-6 text-slate-500">Вход в кабинет фирмы</p>

        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input
            type="email"
            autoComplete="username"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          {errors.email && <span className="mt-1 block text-sm text-red-600">{errors.email}</span>}
        </label>

        <label className="mb-6 block">
          <span className="mb-1 block text-sm font-medium">Пароль</span>
          <input
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          {errors.password && <span className="mt-1 block text-sm text-red-600">{errors.password}</span>}
        </label>

        <button
          type="submit"
          className="w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
        >
          Войти
        </button>
      </form>
    </main>
  );
}
