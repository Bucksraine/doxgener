import { execSync } from 'node:child_process';

// Накатывает миграции на тестовую базу один раз перед всеми тестами.
export default function setup() {
  execSync('prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
  });
}
