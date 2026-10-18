import { describe, expect, it } from 'vitest';
import { computeFields } from '../src/compute';
import { COMPUTED_KEYS, formFieldsFor } from '../src/variables';

const input = {
  client_signer_name: 'Петрова Анна Сергеевна',
  client_signer_position: 'Генеральный директор',
  exec_signer_name: 'Орлов Пётр Николаевич',
  exec_signer_position: 'Директор',
  doc_amount: '150 000,50',
  doc_date: '2026-10-18',
  base_contract_date: '01.02.2025',
};

describe('computeFields', () => {
  it('все вычисляемые переменные для ООО', () => {
    const { values, warnings } = computeFields(input, 'ooo');
    expect(values).toMatchObject({
      is_ip: false,
      client_named: 'именуемое',
      client_signer_name_gen: 'Петровой Анны Сергеевны',
      client_signer_name_dat: 'Петровой Анне Сергеевне',
      client_signer_name_ins: 'Петровой Анной Сергеевной',
      client_signer_position_gen: 'Генерального директора',
      client_signer_position_dat: 'Генеральному директору',
      client_signer_position_ins: 'Генеральным директором',
      client_signer_initials: 'А.С. Петрова',
      client_signer_surname_initials: 'Петрова А.С.',
      client_signer_acting: 'действующей',
      client_signer_acting_nom: 'действующая',
      exec_signer_name_gen: 'Орлова Петра Николаевича',
      exec_signer_position_gen: 'Директора',
      exec_signer_position_title: 'Директор',
      client_signer_position_title: 'Генеральный директор',
      exec_signer_initials: 'П.Н. Орлов',
      exec_signer_acting: 'действующего',
      doc_amount_words: '150 000 (Сто пятьдесят тысяч) рублей 50 копеек',
      doc_amount_rub: '150 000 (сто пятьдесят тысяч) рублей 50 копеек',
      doc_date_text: '«18» октября 2026 г.',
      base_contract_date_text: '«01» февраля 2025 г.',
    });
    expect(warnings).toEqual([]);
  });

  it('каждая вычисляемая переменная словаря считается', () => {
    const { values } = computeFields(input, 'ooo');
    for (const key of COMPUTED_KEYS) expect(values, key).toHaveProperty(key);
  });

  it('ИП: is_ip и «именуемая» по полу', () => {
    const { values } = computeFields({ client_signer_name: 'Петрова Анна Сергеевна' }, 'ip');
    expect(values.is_ip).toBe(true);
    expect(values.client_named).toBe('именуемая');
  });

  it('предупреждения: незнакомая должность, ФИО без отчества, кривая сумма и дата', () => {
    const { values, warnings } = computeFields(
      { client_signer_name: 'Иванов Иван', client_signer_position: 'Шаман', doc_amount: 'много', doc_date: '32.13.2026' },
      'ooo',
    );
    expect(values.client_signer_position_gen).toBe('Шаман');
    expect(values.doc_amount_words).toBeUndefined();
    expect(warnings).toHaveLength(4);
  });

  it('пустой ввод — только is_ip и client_named', () => {
    expect(computeFields({}, 'ooo').values).toEqual({ is_ip: false, client_named: 'именуемое' });
  });
});

describe('formFieldsFor — поля формы для шаблона', () => {
  it('вычисляемые тянут исходные поля, исполнитель и is_ip — нет', () => {
    expect(
      formFieldsFor([
        'doc_number',
        'client_signer_name_gen',
        'client_signer_position_dat',
        'doc_amount_words',
        'exec_short_name',
        'exec_signer_name_gen',
        'is_ip',
        'custom_tariff',
      ]),
    ).toEqual(['doc_number', 'client_signer_name', 'client_signer_position', 'doc_amount', 'custom_tariff']);
  });

  it('без дублей', () => {
    expect(formFieldsFor(['client_signer_name', 'client_signer_name_gen', 'client_signer_name_dat'])).toEqual([
      'client_signer_name',
    ]);
  });
});
