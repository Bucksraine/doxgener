import { describe, expect, it } from 'vitest';
import { clientDisplayName, validateClientData } from '../src/client';

const ooo = {
  client_inn: '7701234560',
  client_short_name: 'ООО «Ромашка»',
  client_kpp: '770101001',
  client_ogrn: '1027700123450',
  client_bik: '044525225',
  client_account: '40702810200000012345',
  client_corr_account: '30101810400000000225',
};

describe('validateClientData', () => {
  it('корректный ООО — без ошибок', () => {
    expect(validateClientData('ooo', ooo)).toEqual({});
  });

  it('минимум — ИНН и наименование', () => {
    expect(validateClientData('ooo', { client_inn: '7701234560', client_full_name: 'ООО' })).toEqual({});
    expect(validateClientData('ooo', {})).toEqual({
      client_inn: 'Укажите ИНН',
      client_short_name: 'Укажите наименование',
    });
  });

  it('ошибки по каждому полю', () => {
    const errors = validateClientData('ooo', {
      ...ooo,
      client_inn: '7701234561',
      client_kpp: '123',
      client_account: '40702810300000012345',
      client_email: 'mail',
    });
    expect(Object.keys(errors).sort()).toEqual(['client_account', 'client_email', 'client_inn', 'client_kpp']);
  });

  it('ИП: ИНН 12 цифр, ОГРНИП 15, КПП не проверяется', () => {
    expect(
      validateClientData('ip', {
        client_inn: '770123456703',
        client_short_name: 'ИП Кузнецова',
        client_ogrn: '318774600123452',
        client_kpp: 'что угодно',
      }),
    ).toEqual({});
    expect(validateClientData('ip', { client_inn: '7701234560', client_short_name: 'ИП' }).client_inn).toMatch(/12/);
  });

  it('счёт без БИК — ошибка счёта', () => {
    const { client_bik: _, ...noBik } = ooo;
    expect(validateClientData('ooo', noBik).client_account).toMatch(/БИК/);
  });
});

describe('clientDisplayName', () => {
  it('краткое, иначе полное', () => {
    expect(clientDisplayName({ client_short_name: 'ООО «А»', client_full_name: 'Общество «А»' })).toBe('ООО «А»');
    expect(clientDisplayName({ client_full_name: 'Общество «А»' })).toBe('Общество «А»');
  });
});
