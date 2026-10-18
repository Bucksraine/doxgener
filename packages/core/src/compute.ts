// Вычисляемые переменные документа (F-13): падежи, инициалы, род, сумма прописью, даты текстом.
import { dateText } from './date';
import {
  actingWord,
  declineName,
  declinePosition,
  initials,
  isKnownPosition,
  namedWord,
  surnameInitials,
} from './decline';
import { amountInWords, amountRubles } from './money';
import type { ClientKind } from './validate';

export type ComputeResult = {
  values: Record<string, string | boolean>;
  // Предупреждения не блокируют генерацию: должность не из словаря, ФИО без отчества.
  warnings: string[];
};

const filled = (v: string | undefined): v is string => typeof v === 'string' && v.trim() !== '';

// Дата из формы: 'YYYY-MM-DD' или 'ДД.ММ.ГГГГ'.
function toIsoDate(value: string): string {
  const ru = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
  return ru ? `${ru[3]}-${ru[2]}-${ru[1]}` : value.trim();
}

function signer(prefix: 'client' | 'exec', name: string | undefined, position: string | undefined, out: ComputeResult) {
  const label = prefix === 'client' ? 'клиента' : 'исполнителя';
  if (filled(name)) {
    if (name.trim().split(/\s+/).length < 3) out.warnings.push(`ФИО подписанта ${label} без отчества — склонение не выполнено`);
    out.values[`${prefix}_signer_name_gen`] = declineName(name, 'genitive');
    out.values[`${prefix}_signer_initials`] = initials(name);
    out.values[`${prefix}_signer_surname_initials`] = surnameInitials(name);
    out.values[`${prefix}_signer_acting`] = actingWord(name, 'genitive');
    if (prefix === 'client') {
      out.values.client_signer_name_dat = declineName(name, 'dative');
      out.values.client_signer_name_ins = declineName(name, 'instrumental');
      out.values.client_signer_acting_nom = actingWord(name, 'nominative');
    }
  }
  if (filled(position)) {
    if (!isKnownPosition(position)) out.warnings.push(`Должность «${position}» не из словаря — оставлена без склонения`);
    out.values[`${prefix}_signer_position_gen`] = declinePosition(position, 'genitive');
    out.values[`${prefix}_signer_position_title`] = position.trim().charAt(0).toUpperCase() + position.trim().slice(1);
    if (prefix === 'client') {
      out.values.client_signer_position_dat = declinePosition(position, 'dative');
      out.values.client_signer_position_ins = declinePosition(position, 'instrumental');
    }
  }
}

export function computeFields(input: Record<string, string | undefined>, clientType: ClientKind): ComputeResult {
  const out: ComputeResult = { values: { is_ip: clientType === 'ip' }, warnings: [] };

  signer('client', input.client_signer_name, input.client_signer_position, out);
  signer('exec', input.exec_signer_name, input.exec_signer_position, out);
  out.values.client_named = namedWord(clientType, input.client_signer_name ?? '');

  if (filled(input.doc_amount)) {
    try {
      out.values.doc_amount_words = amountInWords(input.doc_amount);
      out.values.doc_amount_rub = amountRubles(input.doc_amount);
    } catch {
      out.warnings.push('Сумма не распознана — сумма прописью не посчитана');
    }
  }
  for (const [src, dst] of [
    ['doc_date', 'doc_date_text'],
    ['base_contract_date', 'base_contract_date_text'],
  ] as const) {
    const value = input[src];
    if (!filled(value)) continue;
    try {
      out.values[dst] = dateText(toIsoDate(value));
    } catch {
      out.warnings.push(`Дата «${value}» не распознана`);
    }
  }
  return out;
}
