import { describe, expect, it } from 'vitest';
import { COMPUTED_KEYS, VARIABLES, formVariables, getVariable, isSystemVariable } from '../src/variables';

describe('системный словарь', () => {
  it('ключи уникальны', () => {
    const keys = VARIABLES.map((v) => v.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('ключи в snake_case', () => {
    for (const v of VARIABLES) expect(v.key).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it('у каждой переменной есть подпись и группа', () => {
    for (const v of VARIABLES) {
      expect(v.label, v.key).toBeTruthy();
      expect(v.group, v.key).toBeTruthy();
    }
  });

  it('содержит все переменные из раздела 8 ТЗ', () => {
    const tz = [
      'doc_number', 'doc_date', 'doc_city', 'doc_amount', 'doc_term', 'base_contract_number', 'base_contract_date',
      'client_type', 'client_full_name', 'client_short_name', 'client_inn', 'client_kpp', 'client_ogrn',
      'client_legal_address', 'client_postal_address', 'client_email', 'client_phone',
      'client_signer_name', 'client_signer_position', 'client_signer_basis',
      'client_bik', 'client_bank_name', 'client_account', 'client_corr_account',
      'client_passport_series', 'client_passport_number', 'client_passport_issued_by', 'client_passport_date',
      'client_registration_address',
      'exec_full_name', 'exec_short_name', 'exec_inn', 'exec_kpp', 'exec_ogrn', 'exec_address', 'exec_bik',
      'exec_bank_name', 'exec_account', 'exec_corr_account', 'exec_signer_name', 'exec_signer_position',
      'client_signer_name_gen', 'client_signer_position_gen', 'client_signer_initials', 'doc_amount_words',
      'doc_date_text', 'is_ip',
    ];
    for (const key of tz) expect(isSystemVariable(key), key).toBe(true);
  });

  it('вычисляемые не попадают в форму', () => {
    const form = formVariables().map((v) => v.key);
    for (const key of COMPUTED_KEYS) expect(form).not.toContain(key);
    expect(form).toContain('client_inn');
  });

  it('исполнитель не попадает в форму — берётся из настроек организации', () => {
    expect(formVariables().some((v) => v.key.startsWith('exec_'))).toBe(false);
  });

  it('поиск по ключу', () => {
    expect(getVariable('client_inn')?.label).toBe('ИНН');
    expect(getVariable('custom_tariff')).toBeUndefined();
    expect(isSystemVariable('custom_tariff')).toBe(false);
  });
});
