import { describe, expect, it } from 'vitest';
import { validateLoginForm } from '../src/pages/login-form';

describe('validateLoginForm', () => {
  it('пустая форма — обе ошибки', () => {
    expect(validateLoginForm({ email: '', password: '' })).toEqual({
      email: 'Введите email',
      password: 'Введите пароль',
    });
  });

  it('кривой email', () => {
    expect(validateLoginForm({ email: 'owner@demo', password: 'x' }).email).toBe('Неверный формат email');
  });

  it('корректная форма — без ошибок', () => {
    expect(validateLoginForm({ email: ' owner@demo.ru ', password: 'secret' })).toEqual({});
  });
});
