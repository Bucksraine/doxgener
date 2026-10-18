import { computeFields } from '@doxgener/core';
import { describe, expect, it } from 'vitest';
import { docxText, renderDocx } from '../src/modules/documents/render';
import { inspectDocx } from '../src/modules/templates/inspect';
import { demoTemplates } from '../src/modules/templates/demo';
import { defaultSettings } from '../src/modules/templates/service';

// Демо-шаблоны собраны по реальным договорам бухфирмы ТОТ (ООО, ИП, допсоглашение).
const demos = Object.fromEntries(demoTemplates().map((d) => [d.file, d]));

function fieldsOf(file: string) {
  const d = demos[file]!;
  const result = inspectDocx(d.buffer, new Map());
  return { result, fields: Object.keys(defaultSettings(result, d.newFields)) };
}

const render = (file: string, data: Record<string, string | boolean>) => docxText(renderDocx(demos[file]!.buffer, data));

const exec = {
  exec_full_name: 'Общество с ограниченной ответственностью «Демо-Бухгалтерия»',
  exec_signer_name: 'Орлова Елена Николаевна',
  exec_signer_position: 'директор',
  exec_signer_basis: 'Устава',
};

const ooo = {
  ...exec,
  doc_number: '01/07-1',
  client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
  client_short_name: 'ООО «Ромашка»',
  client_signer_name: 'Иванов Иван Иванович',
  client_signer_position: 'Генеральный директор',
  client_signer_basis: 'Устава',
  doc_amount: '150000.50',
  doc_date: '2026-10-18',
  custom_accounting_start: '2026-11-01',
};

describe('демо-шаблоны по договорам ТОТ', () => {
  it.each(Object.keys(demos))('%s разбирается без ошибок', (file) => {
    expect(fieldsOf(file).result.errors).toEqual([]);
  });

  it('договор ООО: КПП, банк и условия фирмы есть, паспорта нет', () => {
    const { fields, result } = fieldsOf('dogovor-ooo.docx');
    expect(fields).toEqual(
      expect.arrayContaining(['client_kpp', 'client_account', 'client_signer_name', 'doc_amount', 'client_ogrn_date', 'doc_term']),
    );
    expect(fields).not.toContain('client_passport_series');
    expect(result.new.map((t) => t.key)).toEqual([
      'custom_tax_system',
      'custom_accounting_start',
      'custom_trial_until',
      'custom_staff_limit',
    ]);
  });

  it('договор ИП: паспорт, ЕГРИП и адрес регистрации есть, КПП нет', () => {
    const { fields } = fieldsOf('dogovor-ip.docx');
    expect(fields).toEqual(
      expect.arrayContaining(['client_passport_series', 'client_passport_code', 'client_snils', 'client_registration_address', 'client_ogrn']),
    );
    expect(fields).not.toContain('client_kpp');
  });

  it('допсоглашение: номер основного договора, новая сумма и дата начала действия', () => {
    const { fields } = fieldsOf('dopsoglashenie.docx');
    expect(fields).toEqual(expect.arrayContaining(['base_contract_number', 'doc_amount', 'custom_effective_date', 'custom_change_reason']));
    expect(fields).not.toContain('client_passport_series');
  });

  it('договор ООО: падежи, род и сумма как в договорах ТОТ (критерий приёмки)', () => {
    const { values } = computeFields(ooo, 'ooo');
    const text = render('dogovor-ooo.docx', { ...ooo, ...values });
    expect(text).toContain('именуемое в дальнейшем "Исполнитель", в лице директора Орловой Елены Николаевны, действующей на основании Устава');
    expect(text).toContain('именуемое в дальнейшем "Заказчик", в лице Генерального директора Иванова Ивана Ивановича, действующего на основании Устава');
    expect(text).toContain('150 000 (сто пятьдесят тысяч) рублей 50 копеек в месяц');
    expect(text).toContain('«18» октября 2026 г.');
    expect(text).toContain('Дата начала ведения учета 01.11.2026г.');
    expect(text).toContain('Директор____________________Е.Н. Орлова');
  });

  it('договор ИП: «именуемая … действующая» по полу предпринимателя', () => {
    const ip = { ...exec, client_signer_name: 'Петрова Анна Сергеевна', client_ogrn: '318774600123452', client_ogrn_date: '2025-12-29' };
    const { values } = computeFields(ip, 'ip');
    const text = render('dogovor-ip.docx', { ...ip, ...values });
    expect(text).toContain(
      'Индивидуальный предприниматель Петрова Анна Сергеевна, именуемая в дальнейшем "Заказчик", действующая на основании записи ЕГРИП № 318774600123452 от 29.12.2025г.',
    );
  });

  it('допсоглашение: у ООО — «в лице», у ИП — без «в лице»', () => {
    const ip = { ...exec, client_signer_name: 'Петрова Анна Сергеевна', client_ogrn: '318774600123452' };
    const ipText = render('dopsoglashenie.docx', { ...ip, ...computeFields(ip, 'ip').values });
    expect(ipText).toContain('Индивидуальный предприниматель Петрова Анна Сергеевна, именуемая в дальнейшем «Заказчик», действующая');
    expect(ipText).not.toContain('в лице Генерального');

    const oooText = render('dopsoglashenie.docx', { ...ooo, ...computeFields(ooo, 'ooo').values });
    expect(oooText).toContain('в лице Генерального директора Иванова Ивана Ивановича');
    expect(oooText).not.toContain('Индивидуальный предприниматель Иванов');
  });
});
