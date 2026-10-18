import { existsSync } from 'node:fs';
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
    },
    globalSetup: ['./test/global-setup.ts'],
    // Одна база на все файлы — гоняем последовательно
    fileParallelism: false,
    testTimeout: 15000,
  },
});
