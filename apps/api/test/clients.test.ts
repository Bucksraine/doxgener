import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { app, freshDb, loginAs, twoFirms } from './helpers/fixtures';

export const ROMASHKA = {
  client_inn: '7701234560',
  client_short_name: 'ООО «Ромашка»',
  client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
  client_kpp: '770101001',
  client_ogrn: '1027700123450',
  client_bik: '044525225',
  client_account: '40702810200000012345',
  client_corr_account: '30101810400000000225',
};

const IP = {
  client_inn: '770123456703',
  client_short_name: 'ИП Кузнецова М.В.',
  client_ogrn: '318774600123452',
};

describe('клиенты F-4/F-5/F-6', () => {
  beforeEach(freshDb);

  it('сотрудник создаёт клиента; источники полей сохраняются', async () => {
    const { a } = await twoFirms();
    const staff = await loginAs('staff@a.test');
    const res = await staff.post('/api/clients').send({
      type: 'ooo',
      data: { ...ROMASHKA, client_phone: '  ' },
      sources: { client_inn: 'dadata', client_kpp: 'dadata' },
    });
    expect(res.status).toBe(201);
    expect(res.body.client).toMatchObject({ organizationId: a.id, inn: '7701234560', name: 'ООО «Ромашка»' });
    expect(res.body.client.data.client_phone).toBeUndefined();
    expect(res.body.client.sources).toMatchObject({ client_inn: 'dadata', client_kpp: 'dadata', client_bik: 'manual' });
    expect(await prisma.auditLog.count({ where: { action: 'client_created' } })).toBe(1);
  });

  it('organizationId в теле игнорируется — клиент создаётся в своей фирме', async () => {
    const { a, b } = await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.post('/api/clients').send({ type: 'ooo', organizationId: b.id, data: ROMASHKA });
    expect(res.body.client.organizationId).toBe(a.id);
  });

  it('повторный ИНН — 409 с id существующего клиента (F-6)', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const first = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const dup = await staff.post('/api/clients').send({ type: 'ooo', data: { ...ROMASHKA, client_short_name: 'Другое' } });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({ error: 'duplicate_inn', existingClientId: first.body.client.id });
    expect(await prisma.client.count()).toBe(1);
  });

  it('тот же ИНН в другой фирме — не дубль', async () => {
    await twoFirms();
    await (await loginAs('owner@a.test')).post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const res = await (await loginAs('owner@b.test')).post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    expect(res.status).toBe(201);
  });

  it('проверка по ИНН перед созданием: ?inn=', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const res = await staff.get('/api/clients?inn=7701234560');
    expect(res.body.clients).toHaveLength(1);
  });

  it('неверные реквизиты — 422 с ошибками по полям', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const res = await staff.post('/api/clients').send({
      type: 'ooo',
      data: { ...ROMASHKA, client_inn: '7701234561', client_account: '40702810300000012345' },
    });
    expect(res.status).toBe(422);
    expect(Object.keys(res.body.fields).sort()).toEqual(['client_account', 'client_inn']);
  });

  it('неизвестное поле и неверный тип — 400', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    expect((await staff.post('/api/clients').send({ type: 'ooo', data: { ...ROMASHKA, hack: 'x' } })).status).toBe(400);
    expect((await staff.post('/api/clients').send({ type: 'zao', data: ROMASHKA })).status).toBe(400);
    expect((await staff.post('/api/clients').send({ type: 'ooo', data: { ...ROMASHKA, doc_number: '1' } })).status).toBe(400);
  });

  it('переменная фирмы (custom_fields) допустима в карточке', async () => {
    const { a } = await twoFirms();
    await prisma.customField.create({ data: { organizationId: a.id, key: 'custom_tariff', label: 'Тариф' } });
    const staff = await loginAs('staff@a.test');
    const res = await staff.post('/api/clients').send({ type: 'ooo', data: { ...ROMASHKA, custom_tariff: 'Базовый' } });
    expect(res.status).toBe(201);
    expect(res.body.client.data.custom_tariff).toBe('Базовый');
  });

  it('список: поиск по названию и ИНН, фильтр ООО/ИП (F-4)', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    await staff.post('/api/clients').send({ type: 'ip', data: IP });

    expect((await staff.get('/api/clients')).body.total).toBe(2);
    expect((await staff.get('/api/clients?q=ромаш')).body.clients.map((c: { inn: string }) => c.inn)).toEqual(['7701234560']);
    expect((await staff.get('/api/clients?q=770123')).body.total).toBe(2);
    expect((await staff.get('/api/clients?type=ip')).body.clients.map((c: { inn: string }) => c.inn)).toEqual([
      '770123456703',
    ]);
  });

  it('карточка: поля, источники и история документов (F-5)', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const { body } = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const card = await staff.get(`/api/clients/${body.client.id}`);
    expect(card.status).toBe(200);
    expect(card.body.client.data).toMatchObject(ROMASHKA);
    expect(card.body.documents).toEqual([]);
  });

  it('DaData не перезаписывает поле, отредактированное вручную (критерий приёмки)', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const { body } = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });

    const res = await staff.patch(`/api/clients/${body.client.id}`).send({
      data: { client_kpp: '770199001', client_legal_address: 'г. Москва, ул. Новая, 1' },
      sources: { client_kpp: 'dadata', client_legal_address: 'dadata' },
    });
    expect(res.status).toBe(200);
    expect(res.body.client.data.client_kpp).toBe('770101001');
    expect(res.body.client.sources.client_kpp).toBe('manual');
    // Пустое поле DaData заполнила
    expect(res.body.client.data.client_legal_address).toBe('г. Москва, ул. Новая, 1');
    expect(res.body.client.sources.client_legal_address).toBe('dadata');
  });

  it('«Обновить из DaData»: выбранные поля принимаются', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const { body } = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const res = await staff.patch(`/api/clients/${body.client.id}`).send({
      data: { client_kpp: '770199001' },
      sources: { client_kpp: 'dadata' },
      acceptDadata: ['client_kpp'],
    });
    expect(res.body.client.data.client_kpp).toBe('770199001');
    expect(res.body.client.sources.client_kpp).toBe('dadata');
  });

  it('ручная правка меняет поле, null удаляет', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const { body } = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA, sources: { client_kpp: 'dadata' } });
    const res = await staff.patch(`/api/clients/${body.client.id}`).send({
      data: { client_kpp: '770102002', client_ogrn: null },
    });
    expect(res.body.client.data.client_kpp).toBe('770102002');
    expect(res.body.client.sources.client_kpp).toBe('manual');
    expect(res.body.client.data.client_ogrn).toBeUndefined();
    expect(res.body.client.sources.client_ogrn).toBeUndefined();
  });

  it('смена ИНН на занятый — 409', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    const other = await staff.post('/api/clients').send({
      type: 'ooo',
      data: { client_inn: '7729876543', client_short_name: 'ООО «Вектор»' },
    });
    const res = await staff.patch(`/api/clients/${other.body.client.id}`).send({ data: { client_inn: '7701234560' } });
    expect(res.status).toBe(409);
  });

  it('удаляет только владелец; документы клиента остаются', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    const owner = await loginAs('owner@a.test');
    const { body } = await staff.post('/api/clients').send({ type: 'ooo', data: ROMASHKA });
    expect((await staff.delete(`/api/clients/${body.client.id}`)).status).toBe(403);
    expect((await owner.delete(`/api/clients/${body.client.id}`)).status).toBe(200);
    expect(await prisma.client.count()).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'client_deleted' } })).toBe(1);
  });

  it('несуществующий или кривой id — 404', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    expect((await staff.get('/api/clients/not-a-uuid')).status).toBe(404);
    expect((await staff.get('/api/clients/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });

  it('без входа — 401', async () => {
    expect((await request(app).get('/api/clients')).status).toBe(401);
  });
});
