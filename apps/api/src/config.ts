// Настройки из окружения (.env в корне репозитория, см. .env.example).
const env = process.env;

export const config = {
  isProd: env.NODE_ENV === 'production',
  appUrl: env.APP_URL ?? 'http://localhost:5173',
  storageDir: env.STORAGE_DIR ?? './storage',
  // Читается при каждом запросе: ключ можно добавить в окружение без пересборки.
  get dadataApiKey() {
    return env.DADATA_API_KEY ?? '';
  },
  dadataTimeoutMs: 3000,
  dadataCacheTtlMs: 24 * 60 * 60 * 1000,
  sessionCookie: 'dx_session',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  inviteTtlMs: 7 * 24 * 60 * 60 * 1000,
  passwordResetTtlMs: 24 * 60 * 60 * 1000,
  loginLimit: { maxFailures: 5, windowMs: 15 * 60 * 1000 },
};
