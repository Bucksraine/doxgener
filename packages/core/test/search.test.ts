import { describe, expect, it } from 'vitest';
import { clientSearchText, normalizeSearch } from '../src/search';

describe('поиск', () => {
  it('нижний регистр, ё → е, без кавычек', () => {
    expect(normalizeSearch('ООО «Ёлка»  Плюс')).toBe('ооо елка плюс');
  });

  it('строка клиента — названия и ИНН', () => {
    expect(clientSearchText({ client_short_name: 'ООО «Ромашка»', client_inn: '7701234560' })).toBe(
      'ооо ромашка 7701234560',
    );
  });
});
