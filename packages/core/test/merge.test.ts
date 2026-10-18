import { describe, expect, it } from 'vitest';
import { mergeSources } from '../src/merge';

describe('mergeSources: manual > client_db > dadata', () => {
  it('ручной ввод главнее базы и DaData', () => {
    const r = mergeSources({
      dadata: { client_kpp: '770101001' },
      client_db: { client_kpp: '770102002' },
      manual: { client_kpp: '770103003' },
    });
    expect(r.values.client_kpp).toBe('770103003');
    expect(r.sources.client_kpp).toBe('manual');
  });

  it('база главнее DaData', () => {
    const r = mergeSources({ dadata: { client_kpp: '1' }, client_db: { client_kpp: '2' } });
    expect(r.values.client_kpp).toBe('2');
    expect(r.sources.client_kpp).toBe('client_db');
  });

  it('DaData заполняет только пустое', () => {
    const r = mergeSources({
      dadata: { client_kpp: '770101001', client_ogrn: '1027700123450' },
      manual: { client_kpp: '770103003' },
    });
    expect(r.values).toEqual({ client_kpp: '770103003', client_ogrn: '1027700123450' });
    expect(r.sources).toEqual({ client_kpp: 'manual', client_ogrn: 'dadata' });
  });

  it('пустая строка и null в ручном вводе — «не введено»', () => {
    const r = mergeSources({
      dadata: { client_kpp: '770101001' },
      manual: { client_kpp: '  ', client_ogrn: null },
      client_db: { client_ogrn: '1027700123450' },
    });
    expect(r.values.client_kpp).toBe('770101001');
    expect(r.sources.client_kpp).toBe('dadata');
    expect(r.values.client_ogrn).toBe('1027700123450');
  });

  it('пустые источники — пустой результат', () => {
    expect(mergeSources({})).toEqual({ values: {}, sources: {} });
  });
});
