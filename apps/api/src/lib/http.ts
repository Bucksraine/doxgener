import type { ErrorRequestHandler } from 'express';

// Ошибка с HTTP-статусом и машинным кодом; message — для показа пользователю.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message ?? code);
  }
}

export const notFound = () => new HttpError(404, 'not_found', 'Не найдено');

// id в URL, который не uuid, — такой записи точно нет (иначе Postgres ответит ошибкой типа).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuidParam(value: unknown): string {
  if (typeof value !== 'string' || !UUID_RE.test(value)) throw notFound();
  return value;
}
export const forbidden = (message = 'Недостаточно прав') => new HttpError(403, 'forbidden', message);
export const badRequest = (message: string, details?: Record<string, unknown>) =>
  new HttpError(400, 'bad_request', message, details);

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message, ...err.details });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'bad_request', message: 'Некорректный JSON' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'internal', message: 'Внутренняя ошибка сервера' });
};

// Простые проверки тела запроса без лишних зависимостей.
export function requireString(body: unknown, field: string, label = field): string {
  const value = (body as Record<string, unknown> | undefined)?.[field];
  if (typeof value !== 'string' || !value.trim()) throw badRequest(`Не заполнено: ${label}`, { field });
  return value.trim();
}

export function optionalString(body: unknown, field: string): string | undefined {
  const value = (body as Record<string, unknown> | undefined)?.[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw badRequest(`Поле ${field} должно быть строкой`, { field });
  return value.trim();
}
