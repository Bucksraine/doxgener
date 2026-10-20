import type { Plan, Role } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db';
import { loginLimiter } from '../../src/lib/rate-limit';
import { hashPassword } from '../../src/modules/auth/passwords';
import { leadLimiter } from '../../src/modules/leads/routes';
import { clearDadataCache } from '../../src/modules/lookup/dadata';
import { resetDb } from './db';

export const PASSWORD = 'test-pass-123';
export const app = createApp();

let cachedHash: Promise<string> | undefined;
const passwordHash = () => (cachedHash ??= hashPassword(PASSWORD));

export async function freshDb() {
  await resetDb();
  loginLimiter.clear();
  leadLimiter.clear();
  clearDadataCache();
}

export async function createOrg(name: string, plan: Plan = 'start', limits = { users: 3, templates: 5 }) {
  return prisma.organization.create({ data: { name, plan, limits } });
}

export async function createUser(organizationId: string | null, role: Role, email: string) {
  return prisma.user.create({
    data: { organizationId, role, email, name: email.split('@')[0]!, passwordHash: await passwordHash() },
  });
}

// Агент supertest с cookie сессии.
export async function loginAs(email: string, password = PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

// Две фирмы с владельцем и сотрудником в каждой — основа тестов ролей и изоляции.
export async function twoFirms() {
  const a = await createOrg('Фирма А');
  const b = await createOrg('Фирма Б');
  const ownerA = await createUser(a.id, 'owner', 'owner@a.test');
  const staffA = await createUser(a.id, 'staff', 'staff@a.test');
  const ownerB = await createUser(b.id, 'owner', 'owner@b.test');
  return { a, b, ownerA, staffA, ownerB };
}
