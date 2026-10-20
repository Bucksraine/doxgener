import { Router, type RequestHandler } from 'express';
import { config } from '../../config';
import { prisma } from '../../db';
import { badRequest, HttpError, optionalString, requireString } from '../../lib/http';
import { FailureLimiter } from '../../lib/rate-limit';
import { leadMessage, notifyTelegram, VOLUME_LABELS } from './telegram';

// Заявки с маркетингового сайта. Публичный эндпоинт без сессии: данных фирм он не касается,
// только записывает заявку. Читать заявки через API нельзя — их видно в базе и в Telegram.
export const leadsRouter = Router();

// Каждая заявка — «попытка»: больше leadLimit.max с одного IP за окно — 429.
export const leadLimiter = new FailureLimiter(config.leadLimit.max, config.leadLimit.windowMs);

// Сайт может жить на другом домене (doxgener.ru → app.doxgener.ru/api): разрешаем только его.
const siteCors: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');
  if (origin && config.siteOrigins.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
};

const limited = (value: string | undefined, max: number, label: string, field: string) => {
  if (value && value.length > max) throw badRequest(`Слишком длинно: ${label}`, { field });
  return value || null;
};

leadsRouter.use('/leads', siteCors);

leadsRouter.post('/leads', async (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;

  // Ловушка для ботов: поле скрыто от людей. Заполнено — отвечаем «принято», но ничего не делаем.
  if (optionalString(body, 'website')) {
    res.status(201).json({ ok: true });
    return;
  }

  const key = req.ip ?? 'unknown';
  const wait = leadLimiter.retryAfterMs(key);
  if (wait > 0) {
    throw new HttpError(429, 'too_many_requests', 'Слишком много заявок. Попробуйте позже или напишите нам на почту.', {
      retryAfterSec: Math.ceil(wait / 1000),
    });
  }

  const name = limited(requireString(body, 'name', 'Имя'), 100, 'Имя', 'name')!;
  const contact = limited(requireString(body, 'contact', 'Телефон или Telegram'), 200, 'контакт', 'contact')!;
  const company = limited(optionalString(body, 'company'), 200, 'Компания', 'company');
  const volume = optionalString(body, 'volume') || null;
  if (volume && !(volume in VOLUME_LABELS)) throw badRequest('Неизвестный вариант объёма', { field: 'volume' });
  // Согласие — отдельной галочкой, по умолчанию не отмечено (152-ФЗ).
  if (body?.consent !== true) throw badRequest('Нужно согласие на обработку персональных данных', { field: 'consent' });

  leadLimiter.fail(key);
  const lead = await prisma.lead.create({
    data: {
      name,
      contact,
      company,
      volume,
      consentAt: new Date(),
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 500),
    },
  });

  if (await notifyTelegram(leadMessage(lead))) {
    await prisma.lead.update({ where: { id: lead.id }, data: { telegramSent: true } });
  }

  res.status(201).json({ ok: true, number: lead.id.slice(0, 4).toUpperCase() });
});
