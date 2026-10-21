// Управление на сервере, пока нет админки в интерфейсе. Запуск в контейнере API:
//   docker compose -f docker-compose.prod.yml exec api npx tsx scripts/admin.ts create-admin --email you@mail.ru
//   docker compose -f docker-compose.prod.yml exec api npx tsx scripts/admin.ts create-firm --org "ООО «Баланс»" --owner anna@balans.ru --plan start
//   docker compose -f docker-compose.prod.yml exec api npx tsx scripts/admin.ts leads   — последние 20 заявок с сайта
// create-admin печатает пароль суперадмина один раз. create-firm печатает ссылку-приглашение владельцу фирмы:
// по ней он сам задаёт пароль (ссылка живёт 7 дней).
import { randomBytes } from 'node:crypto';
import type { Plan } from '@prisma/client';
import { prisma } from '../src/db';
import { createInviteLink } from '../src/modules/auth/invites';
import { hashPassword } from '../src/modules/auth/passwords';

// Лимиты тарифов — как на сайте (apps/site/src/Sections.tsx).
const LIMITS: Record<Plan, { users: number; templates: number }> = {
  start: { users: 3, templates: 5 },
  business: { users: 10, templates: 20 },
  own: { users: 1000, templates: 1000 },
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function need(name: string): string {
  const v = arg(name);
  if (!v) throw new Error(`Не задан --${name}`);
  return v.trim();
}

async function createAdmin() {
  const email = need('email').toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw new Error(`Пользователь ${email} уже есть`);
  const password = randomBytes(9).toString('base64url');
  await prisma.user.create({
    data: { email, name: arg('name') ?? 'Администратор', role: 'superadmin', organizationId: null, passwordHash: await hashPassword(password) },
  });
  console.log(`Суперадмин создан: ${email}\nПароль (покажется один раз, сохраните): ${password}`);
}

async function createFirm() {
  const name = need('org');
  const owner = need('owner').toLowerCase();
  const plan = (arg('plan') ?? 'start') as Plan;
  if (!(plan in LIMITS)) throw new Error('--plan: start, business или own');

  const admin = await prisma.user.findFirst({ where: { role: 'superadmin' }, orderBy: { createdAt: 'asc' } });
  if (!admin) throw new Error('Сначала создайте суперадмина: create-admin --email ...');
  if (await prisma.user.findUnique({ where: { email: owner } })) throw new Error(`Пользователь ${owner} уже есть`);
  const pending = await prisma.invite.findFirst({ where: { email: owner, usedAt: null, expiresAt: { gt: new Date() } } });
  if (pending) throw new Error(`На ${owner} уже есть действующее приглашение`);

  const org = await prisma.organization.create({ data: { name, plan, limits: LIMITS[plan] } });
  const { url } = await createInviteLink({ organizationId: org.id, email: owner, role: 'owner', kind: 'invite', createdById: admin.id });
  console.log(`Фирма «${name}» создана (тариф ${plan}).\nОтправьте владельцу ссылку — по ней он задаст пароль:\n${url}`);
}

async function leads() {
  const rows = await prisma.lead.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
  if (!rows.length) return console.log('Заявок пока нет');
  for (const l of rows) {
    const sent = [l.emailSent && 'почта', l.telegramSent && 'telegram'].filter(Boolean).join(', ') || 'уведомление не ушло';
    console.log(`${l.createdAt.toLocaleString('ru-RU')} · ${l.name} · ${l.contact}${l.company ? ` · ${l.company}` : ''}${l.volume ? ` · ${l.volume}` : ''} · ${sent}`);
  }
}

const commands: Record<string, () => Promise<void>> = { 'create-admin': createAdmin, 'create-firm': createFirm, leads };
const command = commands[process.argv[2] ?? ''];

try {
  if (!command) throw new Error('Команды: create-admin, create-firm, leads (см. начало файла)');
  await command();
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
