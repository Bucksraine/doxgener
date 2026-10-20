// Адреса CRM и установщика задаются при сборке; по умолчанию — локальная CRM.
export const APP_URL = import.meta.env.VITE_APP_URL ?? 'http://127.0.0.1:5173';
export const DOWNLOAD_URL = import.meta.env.VITE_DOWNLOAD_URL ?? `${APP_URL}/login`;
// Почта для заявок — заменить, когда будет домен doxgener.ru.
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL ?? 'hello@doxgener.ru';
// API для заявок: в разработке — тот же адрес (vite проксирует /api), на проде — домен CRM.
export const API_URL = import.meta.env.VITE_API_URL ?? '';
