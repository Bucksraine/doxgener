import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Тесты API ходят только в TEST_DATABASE_URL — dev-база не трогается.
if (existsSync('../../.env')) process.loadEnvFile('../../.env');
const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error('TEST_DATABASE_URL не задан (см. .env.example)');
process.env.DATABASE_URL = testDbUrl;

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDbUrl,
      DADATA_API_KEY: '',
      // Тесты никогда не пишут в настоящий Telegram-бот из .env
      TELEGRAM_BOT_TOKEN: '',
      TELEGRAM_CHAT_ID: '',
      SITE_URL: '',
      SMTP_USER: '',
      SMTP_PASS: '',
      LEAD_EMAIL_TO: '',
      STORAGE_DIR: path.join(tmpdir(), 'doxgener-test-storage'),
    },
    globalSetup: ['./test/global-setup.ts'],
    // Одна база на все файлы — гоняем последовательно
    fileParallelism: false,
    testTimeout: 15000,
  },
});
