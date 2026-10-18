// Файлы шаблонов и документов на диске сервера. Наружу — только через API, путь в базе относительный.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';

const root = () => path.resolve(config.storageDir);

function resolveSafe(relPath: string): string {
  const full = path.resolve(root(), relPath);
  if (!full.startsWith(root() + path.sep)) throw new Error(`Путь вне хранилища: ${relPath}`);
  return full;
}

export async function saveFile(organizationId: string, kind: 'templates' | 'documents', data: Buffer, ext: string) {
  const rel = path.posix.join(organizationId, kind, `${randomUUID()}.${ext}`);
  const full = resolveSafe(rel);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return rel;
}

export const loadFile = (relPath: string) => readFile(resolveSafe(relPath));
