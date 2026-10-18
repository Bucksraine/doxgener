import argon2 from 'argon2';
import { badRequest } from '../../lib/http';

export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });

// Хэш для неизвестного email: проверка занимает столько же времени, сколько для настоящего пользователя.
let dummyHash: Promise<string> | undefined;
export async function verifyPassword(hash: string | null, password: string): Promise<boolean> {
  dummyHash ??= hashPassword('dummy-password-for-timing');
  return argon2.verify(hash ?? (await dummyHash), password).then((ok) => ok && hash !== null);
}

export function checkPasswordPolicy(password: string) {
  if (password.length < 8) throw badRequest('Пароль — не короче 8 символов', { field: 'password' });
  if (password.length > 200) throw badRequest('Слишком длинный пароль', { field: 'password' });
}
