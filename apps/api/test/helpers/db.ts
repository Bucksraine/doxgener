import { prisma } from '../../src/db';

const TABLES = [
  'leads',
  'audit_log',
  'documents',
  'template_versions',
  'templates',
  'custom_fields',
  'clients',
  'invites',
  'sessions',
  'users',
  'organizations',
];

export async function resetDb() {
  if (!process.env.DATABASE_URL?.includes('test')) {
    throw new Error('resetDb разрешён только на тестовой базе');
  }
  await prisma.$executeRawUnsafe(`TRUNCATE ${TABLES.join(', ')} CASCADE`);
}
