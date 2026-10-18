// Клиент DaData (findById: компания по ИНН, банк по БИК). Ключ только на бэкенде.
import { config } from '../../config';
import { TtlCache } from '../../lib/cache';

const BASE = 'https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById';

type PartyData = {
  inn?: string;
  kpp?: string;
  ogrn?: string;
  type?: 'LEGAL' | 'INDIVIDUAL';
  name?: { full_with_opf?: string; short_with_opf?: string };
  address?: { value?: string; unrestricted_value?: string };
  management?: { name?: string; post?: string };
  state?: { status?: string };
  emails?: { value?: string }[] | null;
  phones?: { value?: string }[] | null;
};

type BankData = {
  bic?: string;
  correspondent_account?: string;
  name?: { payment?: string; short?: string };
};

export type LookupResult<T> =
  | { available: false; message: string }
  | { available: true; found: false }
  | ({ available: true; found: true } & T);

export type PartyLookup = LookupResult<{
  type: 'ooo' | 'ip';
  values: Record<string, string>;
  status: string | null;
  warning: string | null;
}>;

export type BankLookup = LookupResult<{ values: Record<string, string> }>;

const UNAVAILABLE = { available: false as const, message: 'DaData недоступна — заполните поля вручную' };
const NO_KEY = { available: false as const, message: 'DaData не подключена — заполните поля вручную' };

const cache = new TtlCache<PartyLookup | BankLookup>(config.dadataCacheTtlMs);
export const clearDadataCache = () => cache.clear();

async function findById<T>(kind: 'party' | 'bank', query: string): Promise<T[] | null> {
  try {
    const res = await fetch(`${BASE}/${kind}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Token ${config.dadataApiKey}`,
      },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(config.dadataTimeoutMs),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { suggestions?: { data: T }[] };
    return (body.suggestions ?? []).map((s) => s.data);
  } catch {
    // Таймаут, сеть, кривой JSON — для формы это одно и то же: работаем вручную.
    return null;
  }
}

// «ГЕНЕРАЛЬНЫЙ ДИРЕКТОР» → «Генеральный директор».
const sentenceCase = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

const STATUS_WARNINGS: Record<string, string> = {
  LIQUIDATING: 'Компания ликвидируется',
  LIQUIDATED: 'Компания ликвидирована',
  BANKRUPT: 'Компания признана банкротом',
};

function compact(values: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter((e): e is [string, string] => !!e[1]?.trim()));
}

export function mapParty(d: PartyData) {
  const type = d.type === 'INDIVIDUAL' ? ('ip' as const) : ('ooo' as const);
  const fullName = d.name?.full_with_opf;
  const values = compact({
    client_full_name: fullName,
    client_short_name: d.name?.short_with_opf,
    client_inn: d.inn,
    client_kpp: type === 'ooo' ? d.kpp : undefined,
    client_ogrn: d.ogrn,
    client_legal_address: d.address?.unrestricted_value ?? d.address?.value,
    client_email: d.emails?.[0]?.value,
    client_phone: d.phones?.[0]?.value,
    client_signer_name:
      type === 'ip' ? fullName?.replace(/^Индивидуальный предприниматель\s+/i, '') : d.management?.name,
    client_signer_position: type === 'ip' ? 'Индивидуальный предприниматель' : sentenceCase(d.management?.post ?? ''),
  });
  const status = d.state?.status ?? null;
  return { type, values, status, warning: (status && STATUS_WARNINGS[status]) ?? null };
}

export function mapBank(d: BankData) {
  return compact({
    client_bik: d.bic,
    client_bank_name: d.name?.payment ?? d.name?.short,
    client_corr_account: d.correspondent_account,
  });
}

export async function lookupParty(inn: string): Promise<PartyLookup> {
  if (!config.dadataApiKey) return NO_KEY;
  const key = `party:${inn}`;
  const cached = cache.get(key) as PartyLookup | undefined;
  if (cached) return cached;

  const found = await findById<PartyData>('party', inn);
  if (!found) return UNAVAILABLE;
  // У ИНН может быть несколько записей (филиалы) — берём головную, она первая.
  const result: PartyLookup = found[0] ? { available: true, found: true, ...mapParty(found[0]) } : { available: true, found: false };
  cache.set(key, result);
  return result;
}

export async function lookupBank(bik: string): Promise<BankLookup> {
  if (!config.dadataApiKey) return NO_KEY;
  const key = `bank:${bik}`;
  const cached = cache.get(key) as BankLookup | undefined;
  if (cached) return cached;

  const found = await findById<BankData>('bank', bik);
  if (!found) return UNAVAILABLE;
  const result: BankLookup = found[0] ? { available: true, found: true, values: mapBank(found[0]) } : { available: true, found: false };
  cache.set(key, result);
  return result;
}
