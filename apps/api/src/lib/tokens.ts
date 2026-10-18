import { createHash, randomBytes } from 'node:crypto';

// Токен уходит пользователю (cookie, ссылка), в базе хранится только его sha256.
export const randomToken = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
