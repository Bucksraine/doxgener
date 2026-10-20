import { defineConfig } from 'tsup';

// Сборка API для сервера: один файл dist/server.js. packages/core — исходники на TS,
// поэтому вшиваем их в сборку; остальные зависимости ставятся в node_modules как есть.
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  clean: true,
  noExternal: ['@doxgener/core'],
});
