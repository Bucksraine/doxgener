import { prisma } from '../../src/db';
import { demoTemplates } from '../../src/modules/templates/demo';
import { createTemplate } from '../../src/modules/templates/service';

export const EXEC = {
  exec_full_name: 'Общество с ограниченной ответственностью «Демо-Бухгалтерия»',
  exec_short_name: 'ООО «Демо-Бухгалтерия»',
  exec_inn: '7715551111',
  exec_signer_name: 'Орлова Елена Николаевна',
  exec_signer_position: 'Генеральный директор',
  exec_signer_basis: 'Устава',
  exec_address: '127018, г. Москва, ул. Сущёвский Вал, д. 5',
  exec_email: 'info@demo-buh.example',
};

// Полный набор значений формы для демо-договора ООО.
export const OOO_VALUES = {
  doc_city: 'Москва',
  doc_date: '2026-10-18',
  doc_amount: '150000.50',
  doc_term: 'до 31 декабря 2026 г.',
  custom_tax_system: 'упрощенную систему налогообложения с объектом доходы 6%',
  custom_staff_limit: '3',
  custom_accounting_start: '2026-11-01',
  custom_trial_until: '2027-01-31',
  client_ogrn_date: '2002-07-15',
  client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
  client_short_name: 'ООО «Ромашка»',
  client_inn: '7701234560',
  client_kpp: '770101001',
  client_ogrn: '1027700123450',
  client_legal_address: '101000, г. Москва, ул. Мясницкая, д. 10',
  client_signer_name: 'Иванов Иван Иванович',
  client_signer_position: 'Генеральный директор',
  client_signer_basis: 'Устава',
  client_bik: '044525225',
  client_bank_name: 'ПАО Сбербанк',
  client_account: '40702810200000012345',
  client_corr_account: '30101810400000000225',
};

export async function demoTemplateFor(organizationId: string, file: string, userId: string | null = null) {
  await prisma.organization.update({ where: { id: organizationId }, data: { execDetails: EXEC, limits: { users: 3, templates: 10 } } });
  const demo = demoTemplates().find((t) => t.file === file)!;
  const { template } = await createTemplate({
    organizationId,
    userId,
    buffer: demo.buffer,
    name: demo.name,
    docKind: demo.docKind,
    clientType: demo.clientType,
    newFields: demo.newFields,
    optional: demo.optional,
  });
  return template;
}
