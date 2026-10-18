import type { Role, User } from '@prisma/client';
import type { CookieOptions, NextFunction, Request, RequestHandler, Response } from 'express';
import { config } from '../config';
import { prisma } from '../db';
import { forbidden, HttpError } from '../lib/http';
import { randomToken, sha256 } from '../lib/tokens';

export type AuthContext = {
  sessionId: string;
  user: Pick<User, 'id' | 'email' | 'name' | 'role' | 'organizationId'>;
  // Организация, в рамках которой работает запрос: своя или «вход от имени» у суперадмина.
  orgId: string | null;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProd,
  path: '/',
  maxAge: config.sessionTtlMs,
});

export async function startSession(req: Request, res: Response, userId: string) {
  const token = randomToken();
  await prisma.session.create({
    data: {
      id: sha256(token),
      userId,
      expiresAt: new Date(Date.now() + config.sessionTtlMs),
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 500),
    },
  });
  res.cookie(config.sessionCookie, token, cookieOptions());
}

export async function endSession(req: Request, res: Response) {
  if (req.auth) await prisma.session.deleteMany({ where: { id: req.auth.sessionId } });
  res.clearCookie(config.sessionCookie, { ...cookieOptions(), maxAge: undefined });
}

const SLIDE_AFTER_MS = 60 * 60 * 1000;

// Подгружает пользователя по cookie. Отключённый пользователь или истёкшая сессия — как без сессии.
export const loadSession: RequestHandler = async (req, _res, next) => {
  const token = readCookie(req, config.sessionCookie);
  if (!token) return next();

  const id = sha256(token);
  const session = await prisma.session.findUnique({ where: { id }, include: { user: true } });
  if (!session || session.expiresAt < new Date() || session.user.status !== 'active') {
    if (session) await prisma.session.deleteMany({ where: { id } });
    return next();
  }

  // Скользящий срок: продлеваем не чаще раза в час, чтобы не писать в базу на каждый запрос.
  if (Date.now() - session.lastSeenAt.getTime() > SLIDE_AFTER_MS) {
    await prisma.session.update({
      where: { id },
      data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + config.sessionTtlMs) },
    });
  }

  const { user } = session;
  req.auth = {
    sessionId: id,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, organizationId: user.organizationId },
    orgId: user.role === 'superadmin' ? session.actingOrganizationId : user.organizationId,
  };
  next();
};

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) throw new HttpError(401, 'unauthorized', 'Требуется вход');
  next();
}

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) throw new HttpError(401, 'unauthorized', 'Требуется вход');
    if (!roles.includes(req.auth.user.role)) throw forbidden();
    next();
  };

// Данные фирмы доступны только в рамках организации из сессии.
// Суперадмин без «входа от имени» к данным фирм доступа не имеет.
export function orgScope(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) throw new HttpError(401, 'unauthorized', 'Требуется вход');
  if (!req.auth.orgId) throw forbidden('Нет доступа к данным организации');
  next();
}

// organization_id для запросов к базе — только отсюда, никогда из тела или URL.
export function orgIdOf(req: Request): string {
  const orgId = req.auth?.orgId;
  if (!orgId) throw forbidden('Нет доступа к данным организации');
  return orgId;
}

// Мутирующие запросы с чужого сайта отклоняем (вдобавок к SameSite=Lax).
export const sameOriginOnly: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const allowed = [config.appUrl, `${req.protocol}://${req.get('host')}`];
    if (!allowed.includes(origin)) throw forbidden('Запрос с чужого сайта');
  }
  next();
};
