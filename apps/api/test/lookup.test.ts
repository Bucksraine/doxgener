import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../src/config';
import { app, createUser, freshDb, loginAs, twoFirms } from './helpers/fixtures';

const PARTY = {
  inn: '7707083893',
  kpp: '773601001',
  ogrn: '1027700132195',
  type: 'LEGAL',
  name: { full_with_opf: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"', short_with_opf: 'ПАО СБЕРБАНК' },
  address: { value: 'г Москва, ул Вавилова, д 19', unrestricted_value: '117312, г Москва, ул Вавилова, д 19' },
  management: { name: 'Греф Герман Оскарович', post: 'ПРЕЗИДЕНТ, ПРЕДСЕДАТЕЛЬ ПРАВЛЕНИЯ' },
  state: { status: 'ACTIVE' },
};

const IP = {
  inn: '770123456703',
  ogrn: '318774600123452',
  type: 'INDIVIDUAL',
  name: { full_with_opf: 'Индивидуальный предприниматель Кузнецова Мария Викторовна', short_with_opf: 'ИП Кузнецова М.В.' },
  address: { value: 'г Москва' },
  state: { status: 'LIQUIDATED' },
};

const BANK = {
  bic: '044525225',
  correspondent_account: '30101810400000000225',
  name: { payment: 'ПАО СБЕРБАНК', short: 'СБЕРБАНК' },
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('DaData F-19', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(async () => {
    await freshDb();
    await twoFirms();
    process.env.DADATA_API_KEY = 'test-key';
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env.DADATA_API_KEY = '';
    config.dadataTimeoutMs = 3000;
  });

  it('компания по ИНН: поля словаря, ключ в заголовке, а не в ответе', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ suggestions: [{ value: 'ПАО СБЕРБАНК', data: PARTY }] }));
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/inn/7707083893');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      available: true,
      found: true,
      type: 'ooo',
      warning: null,
      values: {
        client_inn: '7707083893',
        client_kpp: '773601001',
        client_ogrn: '1027700132195',
        client_short_name: 'ПАО СБЕРБАНК',
        client_legal_address: '117312, г Москва, ул Вавилова, д 19',
        client_signer_name: 'Греф Герман Оскарович',
        client_signer_position: 'Президент, председатель правления',
      },
    });
    expect(JSON.stringify(res.body)).not.toContain('test-key');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/findById\/party$/);
    expect((init!.headers as Record<string, string>).Authorization).toBe('Token test-key');
    expect(JSON.parse(String(init!.body))).toEqual({ query: '7707083893' });
  });

  it('ИП: подписант — сам предприниматель, ликвидация — предупреждение', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ suggestions: [{ data: IP }] }));
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/inn/770123456703');
    expect(res.body).toMatchObject({
      type: 'ip',
      warning: 'Компания ликвидирована',
      values: {
        client_signer_name: 'Кузнецова Мария Викторовна',
        client_signer_position: 'Индивидуальный предприниматель',
      },
    });
    expect(res.body.values.client_kpp).toBeUndefined();
  });

  it('не найдено — found: false', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ suggestions: [] }));
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/inn/7701234560');
    expect(res.body).toEqual({ available: true, found: false });
  });

  it('банк по БИК', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ suggestions: [{ data: BANK }] }));
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/bik/044525225');
    expect(res.body).toEqual({
      available: true,
      found: true,
      values: { client_bik: '044525225', client_bank_name: 'ПАО СБЕРБАНК', client_corr_account: '30101810400000000225' },
    });
  });

  it('без ключа — available: false, в DaData не ходим', async () => {
    process.env.DADATA_API_KEY = '';
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/inn/7707083893');
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(false);
    expect(res.body.message).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('таймаут — available: false', async () => {
    config.dadataTimeoutMs = 50;
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener('abort', () => reject(new DOMException('timeout', 'TimeoutError')));
        }),
    );
    const staff = await loginAs('staff@a.test');
    const res = await staff.get('/api/lookup/inn/7707083893');
    expect(res.body.available).toBe(false);
  });

  it('ошибка DaData (500, 403) — available: false и не кэшируется', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    fetchMock.mockResolvedValueOnce(jsonResponse({ suggestions: [{ data: PARTY }] }));
    const staff = await loginAs('staff@a.test');
    expect((await staff.get('/api/lookup/inn/7707083893')).body.available).toBe(false);
    expect((await staff.get('/api/lookup/inn/7707083893')).body.found).toBe(true);
  });

  it('повторный запрос берётся из кэша', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ suggestions: [{ data: PARTY }] }));
    const staff = await loginAs('staff@a.test');
    await staff.get('/api/lookup/inn/7707083893');
    await staff.get('/api/lookup/inn/7707083893');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('некорректный ИНН или БИК — 400 без запроса в DaData', async () => {
    const staff = await loginAs('staff@a.test');
    expect((await staff.get('/api/lookup/inn/7707083890')).status).toBe(400);
    expect((await staff.get('/api/lookup/bik/12345')).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('без входа — 401, суперадмин без организации — 403', async () => {
    expect((await request(app).get('/api/lookup/inn/7707083893')).status).toBe(401);
    await createUser(null, 'superadmin', 'root@doxgener.test');
    const root = await loginAs('root@doxgener.test');
    expect((await root.get('/api/lookup/inn/7707083893')).status).toBe(403);
  });
});
