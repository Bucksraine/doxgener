export type LoginForm = { email: string; password: string };

// Проверка формы входа до отправки на сервер. Пустой объект — ошибок нет.
export function validateLoginForm(form: LoginForm): Partial<Record<keyof LoginForm, string>> {
  const errors: Partial<Record<keyof LoginForm, string>> = {};
  const email = form.email.trim();
  if (!email) errors.email = 'Введите email';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Неверный формат email';
  if (!form.password) errors.password = 'Введите пароль';
  return errors;
}
