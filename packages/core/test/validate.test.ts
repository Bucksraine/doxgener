import { describe, expect, it } from 'vitest';
import {
  validateAccount,
  validateBik,
  validateCorrAccount,
  validateInn,
  validateKpp,
  validateOgrn,
} from '../src/validate';

const SBER_BIK = '044525225';
const SBER_CORR = '30101810400000000225';

describe('ИНН', () => {
  it.each(['7701234560', '7729876543', '7707083893'])('валидный ИНН ООО %s', (inn) => {
    expect(validateInn(inn, 'ooo')).toBeNull();
  });

  it.each(['770123456703', '500398765463'])('валидный ИНН ИП %s', (inn) => {
    expect(validateInn(inn, 'ip')).toBeNull();
  });

  it('неверный контрольный разряд', () => {
    expect(validateInn('7701234561', 'ooo')).toMatch(/контрольн/);
    expect(validateInn('770123456704', 'ip')).toMatch(/контрольн/);
  });

  it('длина зависит от типа клиента', () => {
    expect(validateInn('770123456703', 'ooo')).toMatch(/10 цифр/);
    expect(validateInn('7701234560', 'ip')).toMatch(/12 цифр/);
  });

  it('без типа принимает и 10, и 12 цифр', () => {
    expect(validateInn('7701234560')).toBeNull();
    expect(validateInn('770123456703')).toBeNull();
    expect(validateInn('77012345')).toMatch(/10 или 12/);
  });

  it('буквы и пробелы — ошибка', () => {
    expect(validateInn('77012345a0', 'ooo')).toMatch(/цифр/);
    expect(validateInn('', 'ooo')).not.toBeNull();
  });
});

describe('КПП', () => {
  it('9 символов', () => {
    expect(validateKpp('770101001')).toBeNull();
    expect(validateKpp('7701AB001')).toBeNull();
    expect(validateKpp('77010100')).toMatch(/9/);
    expect(validateKpp('7701010011')).toMatch(/9/);
  });
});

describe('ОГРН / ОГРНИП', () => {
  it('валидные', () => {
    expect(validateOgrn('1027700123450', 'ooo')).toBeNull();
    expect(validateOgrn('1027700132195', 'ooo')).toBeNull();
    expect(validateOgrn('318774600123452', 'ip')).toBeNull();
  });

  it('неверный контрольный разряд', () => {
    expect(validateOgrn('1027700123451', 'ooo')).toMatch(/контрольн/);
    expect(validateOgrn('318774600123453', 'ip')).toMatch(/контрольн/);
  });

  it('длина: 13 для ООО, 15 для ИП', () => {
    expect(validateOgrn('318774600123452', 'ooo')).toMatch(/13 цифр/);
    expect(validateOgrn('1027700123450', 'ip')).toMatch(/15 цифр/);
  });
});

describe('БИК', () => {
  it('9 цифр', () => {
    expect(validateBik(SBER_BIK)).toBeNull();
    expect(validateBik('04452522')).toMatch(/9 цифр/);
    expect(validateBik('04452522x')).toMatch(/9 цифр/);
  });
});

describe('Расчётный счёт', () => {
  it('валидный с ключом по БИК', () => {
    expect(validateAccount('40702810200000012345', SBER_BIK)).toBeNull();
    expect(validateAccount('40802810300000054321', '044525593')).toBeNull();
  });

  it('неверный ключ', () => {
    expect(validateAccount('40702810300000012345', SBER_BIK)).toMatch(/ключ/);
  });

  it('счёт от другого банка не проходит', () => {
    expect(validateAccount('40702810200000012345', '044525974')).toMatch(/ключ/);
  });

  it('20 цифр', () => {
    expect(validateAccount('4070281020000001234', SBER_BIK)).toMatch(/20 цифр/);
  });

  it('без корректного БИК ключ не проверить', () => {
    expect(validateAccount('40702810200000012345', '')).toMatch(/БИК/);
  });
});

describe('Корсчёт', () => {
  it.each([
    [SBER_BIK, SBER_CORR],
    ['044525974', '30101810145250000974'],
    ['044525593', '30101810200000000593'],
  ])('реальный корсчёт банка %s', (bik, corr) => {
    expect(validateCorrAccount(corr, bik)).toBeNull();
  });

  it('начинается с 301', () => {
    expect(validateCorrAccount('40101810400000000225', SBER_BIK)).toMatch(/301/);
  });

  it('неверный ключ', () => {
    expect(validateCorrAccount('30101810500000000225', SBER_BIK)).toMatch(/ключ/);
  });

  it('20 цифр', () => {
    expect(validateCorrAccount('3010181040000000022', SBER_BIK)).toMatch(/20 цифр/);
  });
});
