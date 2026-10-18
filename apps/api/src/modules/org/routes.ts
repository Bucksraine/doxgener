import {
  counterFor,
  formatDocNumber,
  getVariable,
  validateAccount,
  validateBik,
  validateCorrAccount,
  validateInn,
  validateKpp,
  validateNumberingMask,
  validateOgrn,
} from '@doxgener/core';
import { Router } from 'express';
import { prisma } from '../../db';
import { audit } from '../../lib/audit';
import { badRequest, HttpError } from '../../lib/http';
import { orgIdOf, orgScope, requireRole } from '../../middleware/session';

// F-2: реквизиты своей фирмы (переменные exec_*) и маска нумерации.
export const orgRouter = Router();
orgRouter.use('/org', orgScope);

const orgSelect = {
  id: true,
  name: true,
  plan: true,
  limits: true,
  execDetails: true,
  numberingMask: true,
  nextNumber: true,
  numberingYear: true,
};

// Проверки реквизитов исполнителя — те же, что для клиента-ООО.
function validateExec(d: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  const check = (key: string, fn: (v: string) => string | null) => {
    const v = d[key]?.trim();
    if (!v) return;
    const e = fn(v);
    if (e) errors[key] = e;
  };
  check('exec_inn', (v) => validateInn(v));
  check('exec_kpp', validateKpp);
  check('exec_ogrn', (v) => validateOgrn(v, v.length === 15 ? 'ip' : 'ooo'));
  check('exec_bik', validateBik);
  check('exec_account', (v) => validateAccount(v, d.exec_bik ?? ''));
  check('exec_corr_account', (v) => validateCorrAccount(v, d.exec_bik ?? ''));
  return errors;
}

orgRouter.get('/org', async (req, res) => {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgIdOf(req) }, select: orgSelect });
  const now = new Date();
  res.json({
    organization: org,
    suggestedNumber: formatDocNumber(org.numberingMask, counterFor(org.nextNumber, org.numberingYear, now), now),
  });
});

orgRouter.put('/org', requireRole('owner', 'superadmin'), async (req, res) => {
  const organizationId = orgIdOf(req);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const data: { name?: string; execDetails?: Record<string, string>; numberingMask?: string; nextNumber?: number; numberingYear?: number } = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw badRequest('Укажите название фирмы', { field: 'name' });
    data.name = body.name.trim();
  }
  if (body.execDetails !== undefined) {
    if (!body.execDetails || typeof body.execDetails !== 'object') throw badRequest('execDetails — объект');
    const details: Record<string, string> = {};
    for (const [key, value] of Object.entries(body.execDetails as Record<string, unknown>)) {
      if (getVariable(key)?.source !== 'exec') throw badRequest(`Неизвестное поле исполнителя: ${key}`, { field: key });
      if (typeof value !== 'string') throw badRequest(`Поле ${key} должно быть строкой`, { field: key });
      if (value.trim()) details[key] = value.trim().slice(0, 2000);
    }
    const errors = validateExec(details);
    if (Object.keys(errors).length) {
      throw new HttpError(422, 'validation', 'Проверьте реквизиты фирмы', { fields: errors });
    }
    data.execDetails = details;
  }
  if (body.numberingMask !== undefined) {
    if (typeof body.numberingMask !== 'string') throw badRequest('Маска — строка', { field: 'numberingMask' });
    const error = validateNumberingMask(body.numberingMask);
    if (error) throw badRequest(error, { field: 'numberingMask' });
    data.numberingMask = body.numberingMask.trim();
  }
  // Ручная установка следующего номера — например, при переходе с бумажного учёта посреди года.
  if (body.nextNumber !== undefined) {
    if (!Number.isInteger(body.nextNumber) || (body.nextNumber as number) < 1) {
      throw badRequest('Следующий номер — целое число от 1', { field: 'nextNumber' });
    }
    data.nextNumber = body.nextNumber as number;
    data.numberingYear = new Date().getFullYear();
  }

  const org = await prisma.organization.update({ where: { id: organizationId }, data, select: orgSelect });
  await audit({ organizationId, userId: req.auth!.user.id, action: 'org_updated', meta: { fields: Object.keys(data) } });
  res.json({ organization: org });
});
