import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, loginAs, twoFirms } from './helpers/fixtures';

const YEAR = new Date().getFullYear();

describe('реквизиты фирмы F-2', () => {
  beforeEach(freshDb);

  it('владелец сохраняет реквизиты исполнителя и маску; сотрудник видит', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    const res = await owner.put('/api/org').send({
      execDetails: { exec_short_name: 'ООО «А»', exec_inn: '7715551111', exec_bik: '044525225', exec_account: '40702810200000012345' },
      numberingMask: 'БУ-{YY}-{NNN}',
    });
    expect(res.status).toBe(200);
    const staff = await loginAs('staff@a.test');
    const org = await staff.get('/api/org');
    expect(org.body.organization.execDetails.exec_short_name).toBe('ООО «А»');
    expect(org.body.suggestedNumber).toBe(`БУ-${String(YEAR).slice(2)}-001`);
  });

  it('следующий номер можно задать вручную', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    await owner.put('/api/org').send({ nextNumber: 42 });
    expect((await owner.get('/api/org')).body.suggestedNumber).toBe(`${YEAR}/42`);
  });

  it('неверный ИНН — 422, неизвестное поле и маска без {N} — 400', async () => {
    await twoFirms();
    const owner = await loginAs('owner@a.test');
    expect((await owner.put('/api/org').send({ execDetails: { exec_inn: '7715551112' } })).status).toBe(422);
    expect((await owner.put('/api/org').send({ execDetails: { client_inn: '7701234560' } })).status).toBe(400);
    expect((await owner.put('/api/org').send({ numberingMask: '{YYYY}' })).status).toBe(400);
  });

  it('сотрудник не меняет реквизиты — 403', async () => {
    await twoFirms();
    const staff = await loginAs('staff@a.test');
    expect((await staff.put('/api/org').send({ name: 'Взлом' })).status).toBe(403);
  });
});
