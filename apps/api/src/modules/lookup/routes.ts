import { validateBik, validateInn } from '@doxgener/core';
import { Router } from 'express';
import { badRequest } from '../../lib/http';
import { orgScope } from '../../middleware/session';
import { lookupBank, lookupParty } from './dadata';

// F-19 и поиск по ИНН. Ответ всегда 200: недоступность DaData — штатный режим, а не ошибка.
export const lookupRouter = Router();
lookupRouter.use('/lookup', orgScope);

lookupRouter.get('/lookup/inn/:inn', async (req, res) => {
  const error = validateInn(req.params.inn);
  if (error) throw badRequest(error, { field: 'inn' });
  res.json(await lookupParty(req.params.inn));
});

lookupRouter.get('/lookup/bik/:bik', async (req, res) => {
  const error = validateBik(req.params.bik);
  if (error) throw badRequest(error, { field: 'bik' });
  res.json(await lookupBank(req.params.bik));
});
