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

const v = (key: string, label: string, group: VariableGroup, type: ValueType = 'text'): Variable => ({
  key,
  label,
  group,
  type,
  source: group === 'document' ? 'document' : group === 'exec' ? 'exec' : group === 'computed' ? 'computed' : 'client',
});

export const VARIABLES: readonly Variable[] = [
  v('doc_number', 'Номер документа', 'document'),
  v('doc_date', 'Дата документа', 'document', 'date'),
  v('doc_city', 'Город', 'document'),
  v('doc_amount', 'Сумма', 'document', 'money'),
  v('doc_term', 'Срок', 'document'),
  v('base_contract_number', 'Номер основного договора', 'document'),
  v('base_contract_date', 'Дата основного договора', 'document', 'date'),

  v('client_type', 'Тип клиента', 'client'),
  v('client_full_name', 'Полное наименование', 'client'),
  v('client_short_name', 'Краткое наименование', 'client'),
  v('client_inn', 'ИНН', 'client'),
  v('client_kpp', 'КПП', 'client'),
  v('client_ogrn', 'ОГРН / ОГРНИП', 'client'),
  v('client_legal_address', 'Юридический адрес', 'client'),
  v('client_postal_address', 'Почтовый адрес', 'client'),
  v('client_email', 'Email', 'client'),
  v('client_phone', 'Телефон', 'client'),

  v('client_signer_name', 'ФИО подписанта', 'signer'),
  v('client_signer_position', 'Должность подписанта', 'signer'),
  v('client_signer_basis', 'Действует на основании', 'signer'),

  v('client_bik', 'БИК', 'bank'),
  v('client_bank_name', 'Банк', 'bank'),
  v('client_account', 'Расчётный счёт', 'bank'),
  v('client_corr_account', 'Корсчёт', 'bank'),

  v('client_passport_series', 'Серия паспорта', 'ip'),
  v('client_passport_number', 'Номер паспорта', 'ip'),
  v('client_passport_issued_by', 'Кем выдан паспорт', 'ip'),
  v('client_passport_date', 'Дата выдачи паспорта', 'ip', 'date'),
  v('client_registration_address', 'Адрес регистрации', 'ip'),

  v('exec_full_name', 'Полное наименование исполнителя', 'exec'),
  v('exec_short_name', 'Краткое наименование исполнителя', 'exec'),
  v('exec_inn', 'ИНН исполнителя', 'exec'),
  v('exec_kpp', 'КПП исполнителя', 'exec'),
  v('exec_ogrn', 'ОГРН исполнителя', 'exec'),
  v('exec_address', 'Адрес исполнителя', 'exec'),
  v('exec_bik', 'БИК исполнителя', 'exec'),
  v('exec_bank_name', 'Банк исполнителя', 'exec'),
  v('exec_account', 'Расчётный счёт исполнителя', 'exec'),
  v('exec_corr_account', 'Корсчёт исполнителя', 'exec'),
  v('exec_signer_name', 'ФИО подписанта исполнителя', 'exec'),
  v('exec_signer_position', 'Должность подписанта исполнителя', 'exec'),

  v('client_signer_name_gen', 'ФИО подписанта в родительном падеже', 'computed'),
  v('client_signer_position_gen', 'Должность подписанта в родительном падеже', 'computed'),
  v('client_signer_initials', 'Инициалы подписанта', 'computed'),
  v('doc_amount_words', 'Сумма прописью', 'computed'),
  v('doc_date_text', 'Дата текстом', 'computed'),
  v('is_ip', 'Клиент — ИП', 'computed', 'boolean'),
];

const BY_KEY = new Map(VARIABLES.map((x) => [x.key, x]));

export const COMPUTED_KEYS: readonly string[] = VARIABLES.filter((x) => x.source === 'computed').map((x) => x.key);

export const getVariable = (key: string) => BY_KEY.get(key);
export const isSystemVariable = (key: string) => BY_KEY.has(key);

// Переменные, которые показываются в форме: без вычисляемых и без реквизитов исполнителя.
export const formVariables = () => VARIABLES.filter((x) => x.source === 'document' || x.source === 'client');
