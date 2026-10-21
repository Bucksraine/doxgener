import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../src/db';
import { app, freshDb, loginAs, twoFirms } from './helpers/fixtures';

// Почта — подмена nodemailer: письма никуда не уходят, запоминаем, что отправили бы.
const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport } }));

const LEAD = { name: 'Анна', contact: '+7 900 123-45-67', company: 'ООО «Баланс»', volume: '10to50', consent: true };

const post = (body: object, origin?: string) => {
  const req = request(app).post('/api/leads');
  if (origin) req.set('Origin', origin);
  return req.send(body);
};

describe('заявки с сайта', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(async () => {
    await freshDb();
    fetchMock.mockReset();
    sendMail.mockReset();
    createTransport.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env.TELEGRAM_BOT_TOKEN = '';
    process.env.TELEGRAM_CHAT_ID = '';
    process.env.SITE_URL = '';
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';
    process.env.LEAD_EMAIL_TO = '';
  });

  it('сохраняет заявку без сессии; без токена Telegram не вызывается', async () => {
    const res = await post(LEAD);
    expect(res.status).toBe(201);
    expect(res.body.number).toMatch(/^[0-9A-F]{4}$/);

    const leads = await prisma.lead.findMany();
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ name: 'Анна', contact: '+7 900 123-45-67', volume: '10to50', telegramSent: false });
    expect(leads[0]!.consentAt).toBeInstanceOf(Date);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('отправляет уведомление в Telegram и отмечает это', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'bot-token';
    process.env.TELEGRAM_CHAT_ID = '42';
    fetchMock.mockResolvedValue(new Response('{"ok":true}', { status: 200 }));

    expect((await post(LEAD)).status).toBe(201);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://api.telegram.org/botbot-token/sendMessage');
    const sent = JSON.parse(String(init?.body));
    expect(sent.chat_id).toBe('42');
    expect(sent.text).toContain('Анна');
    expect(sent.text).toContain('10–50');
    expect((await prisma.lead.findFirstOrThrow()).telegramSent).toBe(true);
  });

  it('Telegram недоступен — заявка всё равно сохранена, человеку 201', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'bot-token';
    process.env.TELEGRAM_CHAT_ID = '42';
    fetchMock.mockRejectedValue(new Error('network down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await post(LEAD)).status).toBe(201);
    expect(await prisma.lead.findFirstOrThrow()).toMatchObject({ name: 'Анна', telegramSent: false });
  });

  it('отправляет заявку на почту через SMTP ящика и отмечает это', async () => {
    process.env.SMTP_USER = 'hello@doxgener.test';
    process.env.SMTP_PASS = 'app-password';
    sendMail.mockResolvedValue({ messageId: '1' });

    expect((await post(LEAD)).status).toBe(201);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.mail.ru', port: 465, secure: true, auth: { user: 'hello@doxgener.test', pass: 'app-password' } }),
    );
    const mail = sendMail.mock.calls[0]![0];
    expect(mail.to).toBe('hello@doxgener.test');
    expect(mail.subject).toBe('Заявка с сайта: Анна');
    expect(mail.text).toContain('+7 900 123-45-67');
    expect(await prisma.lead.findFirstOrThrow()).toMatchObject({ emailSent: true, telegramSent: false });
  });

  it('почта недоступна — заявка всё равно сохранена, человеку 201', async () => {
    process.env.SMTP_USER = 'hello@doxgener.test';
    process.env.SMTP_PASS = 'app-password';
    process.env.LEAD_EMAIL_TO = 'owner@doxgener.test';
    sendMail.mockRejectedValue(new Error('smtp down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await post(LEAD)).status).toBe(201);
    expect(sendMail.mock.calls[0]![0].to).toBe('owner@doxgener.test');
    expect(await prisma.lead.findFirstOrThrow()).toMatchObject({ emailSent: false });
  });

  it('без согласия на обработку данных — 400, ничего не сохраняется', async () => {
    for (const consent of [undefined, false, 'true']) {
      const res = await post({ ...LEAD, consent });
      expect(res.status).toBe(400);
      expect(res.body.field).toBe('consent');
    }
    expect(await prisma.lead.count()).toBe(0);
  });

  it('проверяет обязательные поля, длину и вариант объёма', async () => {
    expect((await post({ ...LEAD, name: '  ' })).body.field).toBe('name');
    expect((await post({ ...LEAD, contact: undefined })).body.field).toBe('contact');
    expect((await post({ ...LEAD, company: 'x'.repeat(201) })).body.field).toBe('company');
    expect((await post({ ...LEAD, volume: 'миллион' })).body.field).toBe('volume');
    expect(await prisma.lead.count()).toBe(0);
  });

  it('ловушка для ботов: заполненное скрытое поле — «принято», но в базу не пишем', async () => {
    const res = await post({ ...LEAD, website: 'http://spam.example' });
    expect(res.status).toBe(201);
    expect(await prisma.lead.count()).toBe(0);
  });

  it('не больше 5 заявок с одного IP за час', async () => {
    for (let i = 0; i < 5; i++) expect((await post(LEAD)).status).toBe(201);
    const res = await post(LEAD);
    expect(res.status).toBe(429);
    expect(res.body.retryAfterSec).toBeGreaterThan(0);
    expect(await prisma.lead.count()).toBe(5);
  });

  it('CORS только для адреса сайта из SITE_URL', async () => {
    process.env.SITE_URL = 'https://doxgener.ru';
    const ok = await request(app).options('/api/leads').set('Origin', 'https://doxgener.ru');
    expect(ok.status).toBe(204);
    expect(ok.headers['access-control-allow-origin']).toBe('https://doxgener.ru');

    const evil = await request(app).options('/api/leads').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('заявки нельзя прочитать через API — ни без входа, ни сотрудником фирмы', async () => {
    await post(LEAD);
    await twoFirms();
    expect((await request(app).get('/api/leads')).status).toBe(404);
    const owner = await loginAs('owner@a.test');
    expect((await owner.get('/api/leads')).status).toBe(404);
  });
});
