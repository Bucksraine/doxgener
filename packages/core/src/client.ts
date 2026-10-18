// Проверка реквизитов клиента целиком: ключ поля → текст ошибки. Пустые необязательные поля не проверяются.
import {
  validateAccount,
  validateBik,
  validateCorrAccount,
  validateInn,
  validateKpp,
  validateOgrn,
  type ClientKind,
} from './validate';

export type FieldErrors = Record<string, string>;

const filled = (v: string | undefined): v is string => typeof v === 'string' && v.trim() !== '';

export function validateClientData(type: ClientKind, data: Record<string, string | undefined>): FieldErrors {
  const errors: FieldErrors = {};
  const check = (key: string, fn: (v: string) => string | null) => {
    const value = data[key];
    if (!filled(value)) return;
    const error = fn(value.trim());
    if (error) errors[key] = error;
  };

  if (!filled(data.client_inn)) errors.client_inn = 'Укажите ИНН';
  else check('client_inn', (v) => validateInn(v, type));

  if (!filled(data.client_short_name) && !filled(data.client_full_name)) {
    errors.client_short_name = 'Укажите наименование';
  }

  if (type === 'ooo') check('client_kpp', validateKpp);
  check('client_ogrn', (v) => validateOgrn(v, type));
  check('client_bik', validateBik);

  const bik = data.client_bik?.trim() ?? '';
  check('client_account', (v) => validateAccount(v, bik));
  check('client_corr_account', (v) => validateCorrAccount(v, bik));
  check('client_email', (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Неверный формат email'));

  return errors;
}

// Отображаемое имя клиента для списков.
export function clientDisplayName(data: Record<string, string | undefined>): string {
  return (data.client_short_name?.trim() || data.client_full_name?.trim() || '').slice(0, 300);
}
