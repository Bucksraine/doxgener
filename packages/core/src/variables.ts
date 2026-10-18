// Системный словарь переменных шаблонов (раздел 8 ТЗ).
export type VariableGroup = 'document' | 'client' | 'signer' | 'bank' | 'ip' | 'exec' | 'computed';

// Откуда берётся значение: вводится в каждом документе, из карточки клиента,
// из настроек организации или вычисляется автоматически.
export type VariableSource = 'document' | 'client' | 'exec' | 'computed';

export type ValueType = 'text' | 'number' | 'date' | 'money' | 'boolean';

export type Variable = {
  key: string;
  label: string;
  group: VariableGroup;
  source: VariableSource;
  type: ValueType;
  // Пример значения — для справочника переменных и подсказок при разметке.
  example: string;
  // Для вычисляемых: из каких полей считается. Эти поля должны попасть в форму.
  dependsOn?: readonly string[];
};

export const GROUP_LABELS: Record<VariableGroup, string> = {
  document: 'Документ',
  client: 'Клиент',
  signer: 'Подписант',
  bank: 'Банк',
  ip: 'Только ИП',
  exec: 'Исполнитель',
  computed: 'Вычисляемые',
};

const SOURCE_OF: Record<VariableGroup, VariableSource> = {
  document: 'document',
  client: 'client',
  signer: 'client',
  bank: 'client',
  ip: 'client',
  exec: 'exec',
  computed: 'computed',
};

const v = (
  key: string,
  label: string,
  group: VariableGroup,
  example: string,
  type: ValueType = 'text',
  dependsOn?: readonly string[],
): Variable => ({ key, label, group, source: SOURCE_OF[group], type, example, ...(dependsOn ? { dependsOn } : {}) });

const SIGNER = ['client_signer_name'];
const SIGNER_POS = ['client_signer_position'];
const EXEC_SIGNER = ['exec_signer_name'];
const EXEC_POS = ['exec_signer_position'];

export const VARIABLES: readonly Variable[] = [
  v('doc_number', 'Номер документа', 'document', '2026/15'),
  v('doc_date', 'Дата документа', 'document', '18.10.2026', 'date'),
  v('doc_city', 'Город', 'document', 'Москва'),
  v('doc_amount', 'Сумма', 'document', '150 000,50', 'money'),
  v('doc_term', 'Срок', 'document', '12 месяцев'),
  v('base_contract_number', 'Номер основного договора', 'document', '2025/7'),
  v('base_contract_date', 'Дата основного договора', 'document', '01.02.2025', 'date'),

  v('client_type', 'Тип клиента', 'client', 'ООО'),
  v('client_full_name', 'Полное наименование', 'client', 'Общество с ограниченной ответственностью «Ромашка»'),
  v('client_short_name', 'Краткое наименование', 'client', 'ООО «Ромашка»'),
  v('client_inn', 'ИНН', 'client', '7701234560'),
  v('client_kpp', 'КПП', 'client', '770101001'),
  v('client_ogrn', 'ОГРН / ОГРНИП', 'client', '1027700123450'),
  v('client_legal_address', 'Юридический адрес', 'client', '101000, г. Москва, ул. Мясницкая, д. 10'),
  v('client_postal_address', 'Почтовый адрес', 'client', '101000, г. Москва, а/я 15'),
  v('client_email', 'Email', 'client', 'info@romashka.ru'),
  v('client_phone', 'Телефон', 'client', '+7 495 111-22-33'),
  v('client_ogrn_date', 'Дата присвоения ОГРН / записи ЕГРИП', 'client', '12.03.2021', 'date'),
  v('client_okpo', 'ОКПО', 'client', '47560568'),
  v('client_okved', 'ОКВЭД', 'client', '69.20'),

  v('client_signer_name', 'ФИО подписанта', 'signer', 'Иванов Иван Иванович'),
  v('client_signer_position', 'Должность подписанта', 'signer', 'Генеральный директор'),
  v('client_signer_basis', 'Действует на основании', 'signer', 'Устава'),

  v('client_bik', 'БИК', 'bank', '044525225'),
  v('client_bank_name', 'Банк', 'bank', 'ПАО Сбербанк'),
  v('client_account', 'Расчётный счёт', 'bank', '40702810200000012345'),
  v('client_corr_account', 'Корсчёт', 'bank', '30101810400000000225'),

  v('client_passport_series', 'Серия паспорта', 'ip', '4510'),
  v('client_passport_number', 'Номер паспорта', 'ip', '123456'),
  v('client_passport_issued_by', 'Кем выдан паспорт', 'ip', 'ОВД района Тверской г. Москвы'),
  v('client_passport_date', 'Дата выдачи паспорта', 'ip', '15.03.2010', 'date'),
  v('client_registration_address', 'Адрес регистрации', 'ip', 'г. Москва, ул. Тверская, д. 7, кв. 12'),
  v('client_passport_code', 'Код подразделения', 'ip', '770-001'),
  v('client_birth_date', 'Дата рождения', 'ip', '28.10.1987', 'date'),
  v('client_snils', 'СНИЛС', 'ip', '123-456-789 01'),

  v('exec_full_name', 'Полное наименование исполнителя', 'exec', 'Общество с ограниченной ответственностью «Демо-Бухгалтерия»'),
  v('exec_short_name', 'Краткое наименование исполнителя', 'exec', 'ООО «Демо-Бухгалтерия»'),
  v('exec_inn', 'ИНН исполнителя', 'exec', '7715551111'),
  v('exec_kpp', 'КПП исполнителя', 'exec', '771501001'),
  v('exec_ogrn', 'ОГРН исполнителя', 'exec', '1177746555117'),
  v('exec_ogrn_date', 'Дата присвоения ОГРН исполнителя', 'exec', '07.06.2013'),
  v('exec_okpo', 'ОКПО исполнителя', 'exec', '12869849'),
  v('exec_okopf', 'ОКОПФ исполнителя', 'exec', '65'),
  v('exec_okfs', 'ОКФС исполнителя', 'exec', '16'),
  v('exec_okved', 'ОКВЭД исполнителя', 'exec', '69.20 «Деятельность по оказанию услуг в области бухгалтерского учёта…»'),
  v('exec_phone', 'Телефон исполнителя', 'exec', '+7 964 319-46-46'),
  v('exec_email', 'Email исполнителя', 'exec', 'info@buh.ru'),
  v('exec_address', 'Адрес исполнителя', 'exec', '127018, г. Москва, ул. Сущёвский Вал, д. 5'),
  v('exec_bik', 'БИК исполнителя', 'exec', '044525225'),
  v('exec_bank_name', 'Банк исполнителя', 'exec', 'ПАО Сбербанк'),
  v('exec_account', 'Расчётный счёт исполнителя', 'exec', '40702810200000012345'),
  v('exec_corr_account', 'Корсчёт исполнителя', 'exec', '30101810400000000225'),
  v('exec_signer_name', 'ФИО подписанта исполнителя', 'exec', 'Орлова Елена Николаевна'),
  v('exec_signer_position', 'Должность подписанта исполнителя', 'exec', 'Генеральный директор'),
  v('exec_signer_basis', 'Исполнитель действует на основании', 'exec', 'Устава'),

  // Подписант клиента в падежах: «в лице …», «… Иванову И.И.», «подписан …»
  v('client_signer_name_gen', 'ФИО подписанта, родительный («в лице кого»)', 'computed', 'Иванова Ивана Ивановича', 'text', SIGNER),
  v('client_signer_name_dat', 'ФИО подписанта, дательный («кому»)', 'computed', 'Иванову Ивану Ивановичу', 'text', SIGNER),
  v('client_signer_name_ins', 'ФИО подписанта, творительный («кем»)', 'computed', 'Ивановым Иваном Ивановичем', 'text', SIGNER),
  v('client_signer_position_gen', 'Должность подписанта, родительный', 'computed', 'Генерального директора', 'text', SIGNER_POS),
  v('client_signer_position_dat', 'Должность подписанта, дательный', 'computed', 'Генеральному директору', 'text', SIGNER_POS),
  v('client_signer_position_ins', 'Должность подписанта, творительный', 'computed', 'Генеральным директором', 'text', SIGNER_POS),
  v('client_signer_position_title', 'Должность подписанта с заглавной (для блока подписи)', 'computed', 'Генеральный директор', 'text', SIGNER_POS),
  v('client_signer_initials', 'Инициалы и фамилия подписанта', 'computed', 'И.И. Иванов', 'text', SIGNER),
  v('client_signer_surname_initials', 'Фамилия и инициалы подписанта', 'computed', 'Иванов И.И.', 'text', SIGNER),
  v('client_signer_acting', '«действующего / действующей» по полу подписанта', 'computed', 'действующего', 'text', SIGNER),
  v('client_signer_acting_nom', '«действующий / действующая» по полу подписанта', 'computed', 'действующий', 'text', SIGNER),
  v('client_named', '«именуемое / именуемый / именуемая» по типу клиента', 'computed', 'именуемое', 'text', SIGNER),

  v('exec_signer_name_gen', 'ФИО подписанта исполнителя, родительный', 'computed', 'Орловой Елены Николаевны', 'text', EXEC_SIGNER),
  v('exec_signer_position_gen', 'Должность подписанта исполнителя, родительный', 'computed', 'Генерального директора', 'text', EXEC_POS),
  v('exec_signer_position_title', 'Должность подписанта исполнителя с заглавной', 'computed', 'Генеральный директор', 'text', EXEC_POS),
  v('exec_signer_initials', 'Инициалы и фамилия подписанта исполнителя', 'computed', 'Е.Н. Орлова', 'text', EXEC_SIGNER),
  v('exec_signer_surname_initials', 'Фамилия и инициалы подписанта исполнителя', 'computed', 'Орлова Е.Н.', 'text', EXEC_SIGNER),
  v('exec_signer_acting', '«действующего / действующей» по полу подписанта исполнителя', 'computed', 'действующей', 'text', EXEC_SIGNER),

  v('doc_amount_words', 'Сумма цифрами и прописью', 'computed', '150 000 (Сто пятьдесят тысяч) рублей 50 копеек', 'text', ['doc_amount']),
  v('doc_amount_rub', 'Сумма в рублях, без нулевых копеек', 'computed', '15 000 (пятнадцать тысяч) рублей', 'text', ['doc_amount']),
  v('doc_date_text', 'Дата документа текстом', 'computed', '«18» октября 2026 г.', 'text', ['doc_date']),
  v('base_contract_date_text', 'Дата основного договора текстом', 'computed', '«01» февраля 2025 г.', 'text', ['base_contract_date']),
  v('is_ip', 'Клиент — ИП (для блоков {#is_ip}…{/is_ip})', 'computed', 'да / нет', 'boolean'),
];

const BY_KEY = new Map(VARIABLES.map((x) => [x.key, x]));

export const COMPUTED_KEYS: readonly string[] = VARIABLES.filter((x) => x.source === 'computed').map((x) => x.key);

export const getVariable = (key: string) => BY_KEY.get(key);
export const isSystemVariable = (key: string) => BY_KEY.has(key);

// Переменные, которые показываются в форме: без вычисляемых и без реквизитов исполнителя.
export const formVariables = () => VARIABLES.filter((x) => x.source === 'document' || x.source === 'client');

// Поля формы, которые нужны шаблону: сами теги плюс исходные поля вычисляемых тегов.
// Реквизиты исполнителя берутся из настроек организации и в форму не попадают.
export function formFieldsFor(tags: readonly string[]): string[] {
  const result: string[] = [];
  const add = (key: string) => {
    if (!result.includes(key)) result.push(key);
  };
  for (const tag of tags) {
    const variable = getVariable(tag);
    if (!variable) add(tag);
    else if (variable.source === 'document' || variable.source === 'client') add(tag);
    else if (variable.source === 'computed') {
      for (const dep of variable.dependsOn ?? []) if (getVariable(dep)?.source !== 'exec') add(dep);
    }
  }
  return result;
}
