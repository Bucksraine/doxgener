import { describe, expect, it } from 'vitest';
import { CORE_VERSION } from '../src/index';

describe('core', () => {
  it('экспортируется', () => {
    expect(CORE_VERSION).toBeTypeOf('string');
  });
});
