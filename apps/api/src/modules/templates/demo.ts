// Демо-шаблоны для показа: договор ООО, договор ИП, допсоглашение (одно на оба типа клиента).
// Реальные шаблоны каждая фирма загружает свои — эти только показывают, как устроена разметка.
import type { TemplateClientType } from '@prisma/client';
import { buildDocx, type Block } from '../../lib/docx-builder';
import type { NewFieldInput } from './service';

export type DemoTemplate = {
  file: string;
  name: string;
  docKind: string;
  clientType: TemplateClientType;
  newFields: Map<string, NewFieldInput>;
  buffer: Buffer;
};

const EXECUTOR =
  ', с одной стороны, и {exec_full_name}, именуемое в дальнейшем «Исполнитель», в лице {exec_signer_position_gen} {exec_signer_name_gen}, {exec_signer_acting} на основании {exec_signer_basis}, с другой стороны, вместе именуемые «Стороны», заключили настоящий ';

const EXEC_REQUISITES = [
  '{exec_short_name}',
  'ИНН {exec_inn}, КПП {exec_kpp}',
  'ОГРН {exec_ogrn}',
  'Адрес: {exec_address}',
  'Р/с {exec_account}',
  'в {exec_bank_name}',
  'К/с {exec_corr_account}, БИК {exec_bik}',
  '',
  '{exec_signer_position}',
  '_______________ / {exec_signer_surname_initials}',
];

const bankLines = ['Р/с {client_account}', 'в {client_bank_name}', 'К/с {client_corr_account}, БИК {client_bik}'];

const SERVICES: Block[] = [
  { type: 'heading', text: '1. Предмет договора' },
  {
    type: 'p',
    runs: [
      '1.1. Исполнитель обязуется оказывать Заказчику услуги по ведению бухгалтерского и налогового учёта, подготовке и сдаче отчётности, а Заказчик обязуется принимать и оплачивать эти услуги.',
    ],
  },
  { type: 'p', runs: ['1.2. Тариф обслуживания: {custom_tariff}. Состав услуг по тарифу приведён в приложении № 1.'] },
  { type: 'heading', text: '2. Стоимость и порядок оплаты' },
  { type: 'p', runs: ['2.1. Стоимость услуг составляет ', { text: '{doc_amount_words}', bold: true }, ' в месяц, НДС не облагается.'] },
  { type: 'p', runs: ['2.2. Оплата производится ежемесячно до 10 числа текущего месяца на расчётный счёт Исполнителя.'] },
  { type: 'heading', text: '3. Срок действия договора' },
  {
    type: 'p',
    runs: ['3.1. Договор вступает в силу с даты подписания и действует {doc_term}. Если ни одна из Сторон не заявит о расторжении за 30 дней до окончания срока, договор продлевается на тот же срок.'],
  },
  { type: 'heading', text: '4. Реквизиты и подписи сторон' },
];

const TARIFF = new Map<string, NewFieldInput>([['custom_tariff', { label: 'Тариф обслуживания', type: 'text' }]]);

function contractOoo(): Block[] {
  return [
    { type: 'title', text: 'ДОГОВОР № {doc_number}' },
    { type: 'subtitle', text: 'на оказание бухгалтерских услуг' },
    { type: 'cityDate', city: 'г. {doc_city}', date: '{doc_date_text}' },
    {
      type: 'p',
      runs: [
        { text: '{client_full_name}', bold: true },
        ', {client_named} в дальнейшем «Заказчик», в лице {client_signer_position_gen} {client_signer_name_gen}, {client_signer_acting} на основании {client_signer_basis}' +
          EXECUTOR +
          'договор о нижеследующем:',
      ],
    },
    ...SERVICES,
    {
      type: 'parties',
      leftTitle: 'Заказчик',
      left: [
        '{client_short_name}',
        'ИНН {client_inn}, КПП {client_kpp}',
        'ОГРН {client_ogrn}',
        'Адрес: {client_legal_address}',
        ...bankLines,
        '',
        '{client_signer_position}',
        '_______________ / {client_signer_surname_initials}',
      ],
      rightTitle: 'Исполнитель',
      right: EXEC_REQUISITES,
    },
  ];
}

function contractIp(): Block[] {
  return [
    { type: 'title', text: 'ДОГОВОР № {doc_number}' },
    { type: 'subtitle', text: 'на оказание бухгалтерских услуг' },
    { type: 'cityDate', city: 'г. {doc_city}', date: '{doc_date_text}' },
    {
      type: 'p',
      runs: [
        'Индивидуальный предприниматель ',
        { text: '{client_signer_name}', bold: true },
        ', {client_named} в дальнейшем «Заказчик», {client_signer_acting_nom} на основании записи в ЕГРИП (ОГРНИП {client_ogrn}), паспорт {client_passport_series} {client_passport_number}, выдан {client_passport_issued_by} {client_passport_date}' +
          EXECUTOR +
          'договор о нижеследующем:',
      ],
    },
    ...SERVICES,
    {
      type: 'parties',
      leftTitle: 'Заказчик',
      left: [
        'ИП {client_signer_name}',
        'ИНН {client_inn}',
        'ОГРНИП {client_ogrn}',
        'Адрес регистрации: {client_registration_address}',
        ...bankLines,
        '',
        '_______________ / {client_signer_surname_initials}',
      ],
      rightTitle: 'Исполнитель',
      right: EXEC_REQUISITES,
    },
  ];
}

// Одно допсоглашение на оба типа клиента: блоки {#is_ip} / {^is_ip}.
function supplement(): Block[] {
  return [
    { type: 'title', text: 'ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ № {doc_number}' },
    { type: 'subtitle', text: 'к договору № {base_contract_number} от {base_contract_date_text}' },
    { type: 'cityDate', city: 'г. {doc_city}', date: '{doc_date_text}' },
    {
      type: 'p',
      runs: [
        '{^is_ip}',
        { text: '{client_full_name}', bold: true },
        ', {client_named} в дальнейшем «Заказчик», в лице {client_signer_position_gen} {client_signer_name_gen}, {client_signer_acting} на основании {client_signer_basis}{/is_ip}{#is_ip}Индивидуальный предприниматель ',
        { text: '{client_signer_name}', bold: true },
        ', {client_named} в дальнейшем «Заказчик», {client_signer_acting_nom} на основании записи в ЕГРИП (ОГРНИП {client_ogrn}){/is_ip}' +
          EXECUTOR +
          'дополнительное соглашение о нижеследующем:',
      ],
    },
    {
      type: 'p',
      runs: ['1. С {doc_date_text} стоимость услуг по договору составляет ', { text: '{doc_amount_words}', bold: true }, ' в месяц.'],
    },
    { type: 'p', runs: ['2. Остальные условия договора остаются без изменений.'] },
    { type: 'p', runs: ['3. Соглашение составлено в двух экземплярах, по одному для каждой из Сторон, и является неотъемлемой частью договора.'] },
    { type: 'heading', text: 'Подписи сторон' },
    {
      type: 'parties',
      leftTitle: 'Заказчик',
      left: ['{client_short_name}', '', '{^is_ip}{client_signer_position}{/is_ip}', '_______________ / {client_signer_surname_initials}'],
      rightTitle: 'Исполнитель',
      right: ['{exec_short_name}', '', '{exec_signer_position}', '_______________ / {exec_signer_surname_initials}'],
    },
  ];
}

export function demoTemplates(): DemoTemplate[] {
  return [
    {
      file: 'dogovor-ooo.docx',
      name: 'Договор на бухобслуживание (ООО)',
      docKind: 'Договор',
      clientType: 'ooo',
      newFields: TARIFF,
      buffer: buildDocx('Договор на бухобслуживание (ООО)', contractOoo()),
    },
    {
      file: 'dogovor-ip.docx',
      name: 'Договор на бухобслуживание (ИП)',
      docKind: 'Договор',
      clientType: 'ip',
      newFields: TARIFF,
      buffer: buildDocx('Договор на бухобслуживание (ИП)', contractIp()),
    },
    {
      file: 'dopsoglashenie.docx',
      name: 'Допсоглашение об изменении стоимости',
      docKind: 'Дополнительное соглашение',
      clientType: 'any',
      newFields: new Map(),
      buffer: buildDocx('Допсоглашение об изменении стоимости', supplement()),
    },
  ];
}
