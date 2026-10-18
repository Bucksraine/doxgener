import { describe, expect, it } from 'vitest';
import { counterFor, formatDocNumber, validateNumberingMask } from '../src/numbering';

const d = new Date(2026, 9, 18);

describe('formatDocNumber', () => {
  it.each([
    ['{YYYY}/{N}', 15, '2026/15'],
    ['{N}', 7, '7'],
    ['БУ-{YY}-{NNN}', 7, 'БУ-26-007'],
    ['{DD}.{MM}.{YYYY}-{N}', 3, '18.10.2026-3'],
    ['{NNN}', 1234, '1234'],
  ])('%s, %d → %s', (mask, n, out) => {
    expect(formatDocNumber(mask, n, d)).toBe(out);
  });
});

describe('validateNumberingMask', () => {
  it('нужен счётчик, неизвестные маркеры — ошибка', () => {
    expect(validateNumberingMask('{YYYY}/{N}')).toBeNull();
    expect(validateNumberingMask('{YYYY}')).toMatch(/\{N\}/);
    expect(validateNumberingMask('{YYYY}/{X}/{N}')).toMatch(/\{X\}/);
    expect(validateNumberingMask(' ')).not.toBeNull();
  });
});

describe('counterFor — сброс счётчика по году', () => {
  it('тот же год — продолжаем, новый год или первый документ — с 1', () => {
    expect(counterFor(15, 2026, d)).toBe(15);
    expect(counterFor(15, 2025, d)).toBe(1);
    expect(counterFor(1, null, d)).toBe(1);
  });
});
