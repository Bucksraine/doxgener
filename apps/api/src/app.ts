import express from 'express';
import { config } from './config';
import { errorHandler } from './lib/http';
import { loadSession, sameOriginOnly } from './middleware/session';
import { authRouter } from './modules/auth/routes';
import { clientsRouter } from './modules/clients/routes';
import { documentsRouter } from './modules/documents/routes';
import { leadsRouter } from './modules/leads/routes';
import { lookupRouter } from './modules/lookup/routes';
import { orgRouter } from './modules/org/routes';
import { templatesRouter } from './modules/templates/routes';
import { usersRouter } from './modules/users/routes';

// Собирает приложение без listen — так его можно гонять в supertest.
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // За Caddy в Docker прокси — во внутренней сети: доверяем ему, чтобы видеть настоящий IP и https.
  app.set('trust proxy', config.trustProxy);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Заявки с сайта — до проверки происхождения и сессии: публичная форма, со своим CORS и лимитом.
  app.use('/api', leadsRouter);

  app.use('/api', sameOriginOnly, loadSession);
  app.use('/api', authRouter);
  app.use('/api', usersRouter);
  app.use('/api', orgRouter);
  app.use('/api', lookupRouter);
  app.use('/api', clientsRouter);
  app.use('/api', templatesRouter);
  app.use('/api', documentsRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });
  app.use(errorHandler);

  return app;
}
