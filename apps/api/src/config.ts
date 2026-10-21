// Настройки из окружения (.env в корне репозитория, см. .env.example).
const env = process.env;

export const config = {
  isProd: env.NODE_ENV === 'production',
  // Кому верить в X-Forwarded-For/Proto: локально — loopback, на сервере за Caddy — uniquelocal.
  trustProxy: env.TRUST_PROXY ?? 'loopback',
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
  // Заявки с сайта: не больше 5 с одного IP за час — от спама и случайных повторов.
  leadLimit: { max: 5, windowMs: 60 * 60 * 1000 },
  // Адреса маркетингового сайта, которым можно слать заявки с другого домена (через запятую).
  get siteOrigins() {
    return (env.SITE_URL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  },
  // Уведомления о заявках в Telegram. Без токена заявки просто сохраняются в базу.
  get telegramBotToken() {
    return env.TELEGRAM_BOT_TOKEN ?? '';
  },
  get telegramChatId() {
    return env.TELEGRAM_CHAT_ID ?? '';
  },
  telegramTimeoutMs: 5000,
  // Уведомления о заявках на почту (SMTP). Пароль — «пароль для внешних приложений» ящика, не основной.
  get smtpHost() {
    return env.SMTP_HOST ?? 'smtp.mail.ru';
  },
  get smtpPort() {
    return Number(env.SMTP_PORT ?? 465);
  },
  get smtpUser() {
    return env.SMTP_USER ?? '';
  },
  get smtpPass() {
    return env.SMTP_PASS ?? '';
  },
  // Куда слать заявки; по умолчанию — в тот же ящик, с которого отправляем.
  get leadEmailTo() {
    return env.LEAD_EMAIL_TO || env.SMTP_USER || '';
  },
  smtpTimeoutMs: 10000,
};
