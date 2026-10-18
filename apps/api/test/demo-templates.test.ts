import { computeFields } from '@doxgener/core';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';
import { inspectDocx } from '../src/modules/templates/inspect';
import { demoTemplates } from '../src/modules/templates/demo';
import { defaultSettings } from '../src/modules/templates/service';

const demos = Object.fromEntries(demoTemplates().map((d) => [d.file, d]));

function fieldsOf(file: string) {
  const d = demos[file]!;
  const result = inspectDocx(d.buffer, new Map());
  return { result, fields: Object.keys(defaultSettings(result, d.newFields)) };
}

function render(file: string, data: Record<string, string | boolean>) {
  const doc = new Docxtemplater(new PizZip(demos[file]!.buffer), { paragraphLoop: true, linebreaks: true });
  doc.render(data);
  return doc.getFullText();
}

const client = {
  client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
  client_short_name: 'ООО «Ромашка»',
  client_signer_name: 'Иванов Иван Иванович',
  client_signer_position: 'Генеральный директор',
  client_signer_basis: 'Устава',
  exec_full_name: 'Общество с ограниченной ответственностью «Демо-Бухгалтерия»',
  exec_signer_name: 'Орлова Елена Николаевна',
  exec_signer_position: 'Генеральный директор',
  exec_signer_basis: 'Устава',
  doc_amount: '150000.50',
  doc_date: '2026-10-18',
};

describe('демо-шаблоны', () => {
  it.each(Object.keys(demos))('%s разбирается без ошибок', (file) => {
    expect(fieldsOf(file).result.errors).toEqual([]);
  });

  it('договор ООО: КПП и банк есть, паспорта нет', () => {
    const { fields, result } = fieldsOf('dogovor-ooo.docx');
    expect(fields).toEqual(expect.arrayContaining(['client_kpp', 'client_account', 'client_signer_name', 'doc_amount', 'custom_tariff']));
    expect(fields).not.toContain('client_passport_series');
    expect(result.new).toEqual([{ key: 'custom_tariff' }]);
  });

  it('договор ИП: паспорт и адрес регистрации есть, КПП нет', () => {
    const { fields } = fieldsOf('dogovor-ip.docx');
    expect(fields).toEqual(expect.arrayContaining(['client_passport_series', 'client_registration_address', 'client_ogrn']));
    expect(fields).not.toContain('client_kpp');
  });

  it('допсоглашение: номер и дата основного договора, без банковских реквизитов', () => {
    const { fields } = fieldsOf('dopsoglashenie.docx');
    expect(fields).toEqual(expect.arrayContaining(['base_contract_number', 'base_contract_date', 'doc_amount']));
    expect(fields).not.toContain('client_account');
  });

  it('договор ООО после подстановки: «в лице Генерального директора Иванова Ивана Ивановича» (критерий приёмки)', () => {
    const { values } = computeFields(client, 'ooo');
    const text = render('dogovor-ooo.docx', { ...client, ...values });
    expect(text).toContain('именуемое в дальнейшем «Заказчик», в лице Генерального директора Иванова Ивана Ивановича, действующего на основании Устава');
    expect(text).toContain('в лице Генерального директора Орловой Елены Николаевны, действующей на основании Устава');
    expect(text).toContain('150 000 (Сто пятьдесят тысяч) рублей 50 копеек');
    expect(text).toContain('«18» октября 2026 г.');
    expect(text).not.toMatch(/[{}]/);
  });

  it('допсоглашение для ИП: блок ИП, без «в лице»', () => {
    const ip = { ...client, client_signer_name: 'Петрова Анна Сергеевна', client_ogrn: '318774600123452' };
    const { values } = computeFields(ip, 'ip');
    const text = render('dopsoglashenie.docx', { ...ip, ...values });
    expect(text).toContain('Индивидуальный предприниматель Петрова Анна Сергеевна, именуемая в дальнейшем «Заказчик», действующая на основании записи в ЕГРИП');
    expect(text).not.toContain('в лице Генерального директора Петровой');
  });
});
