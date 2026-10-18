// Сохраняет демо-шаблоны: docs/templates (для людей) и apps/web/public/examples (пример в справочнике).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { demoTemplates } from '../src/modules/templates/demo';

const targets = [path.resolve('../../docs/templates'), path.resolve('../web/public/examples')];

for (const dir of targets) {
  await mkdir(dir, { recursive: true });
  for (const t of demoTemplates()) await writeFile(path.join(dir, t.file), t.buffer);
  console.log(`Шаблоны сохранены в ${dir}`);
}
