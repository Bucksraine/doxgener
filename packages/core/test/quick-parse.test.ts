import { describe, expect, it } from 'vitest';
import { parseFreeText } from '../src/quick-parse';

describe('parseFreeText — быстрый ввод «вставьте что угодно»', () => {
  it('карточка ООО с подписями полей', () => {
    const r = parseFreeText(`ООО «Ромашка», ген. директор Иванов Иван Иванович
ИНН 7701234560 КПП 770101001 ОГРН 1027700123450
р/с 40702810200000012345 в ПАО Сбербанк БИК 044525225 к/с 30101810400000000225
тел +7 (495) 111-22-33, info@romashka.ru
сумма 15000 в месяц`);
    expect(r.values).toMatchObject({
      client_short_name: 'ООО «Ромашка»',
      client_full_name: 'Общество с ограниченной ответственностью «Ромашка»',
      client_signer_name: 'Иванов Иван Иванович',
      client_signer_position: 'Генеральный директор',
      client_inn: '7701234560',
      client_kpp: '770101001',
      client_ogrn: '1027700123450',
      client_account: '40702810200000012345',
      client_bik: '044525225',
      client_corr_account: '30101810400000000225',
      client_phone: '+7 495 111-22-33',
      client_email: 'info@romashka.ru',
      doc_amount: '15000',
    });
    expect(r.clientType).toBe('ooo');
    expect(r.ambiguous).toEqual([]);
  });

  it('без подписей: поля узнаются по формату и контрольным цифрам', () => {
    const r = parseFreeText('7701234560 / 770101001\n40702810200000012345 044525225 30101810400000000225');
    expect(r.values).toMatchObject({
      client_inn: '7701234560',
      client_kpp: '770101001',
      client_account: '40702810200000012345',
      client_bik: '044525225',
      client_corr_account: '30101810400000000225',
    });
  });

  it('счёт, записанный группами через пробелы', () => {
    const r = parseFreeText('Р/с 40702 810 2 0000 0012345');
    expect(r.values.client_account).toBe('40702810200000012345');
  });

  it('ИП: ФИО, ОГРНИП, тип клиента, краткое наименование и должность', () => {
    const r = parseFreeText('ИП Кузнецова Мария Викторовна, ИНН 770123456703, ОГРНИП 318774600123452');
    expect(r.clientType).toBe('ip');
    expect(r.values).toMatchObject({
      client_signer_name: 'Кузнецова Мария Викторовна',
      client_signer_position: 'Индивидуальный предприниматель',
      client_short_name: 'ИП Кузнецова М.В.',
      client_full_name: 'Индивидуальный предприниматель Кузнецова Мария Викторовна',
      client_inn: '770123456703',
      client_ogrn: '318774600123452',
    });
  });

  it('ИНН с неверной контрольной цифрой без подписи не принимается', () => {
    const r = parseFreeText('7701234561');
    expect(r.values.client_inn).toBeUndefined();
  });

  it('подписанный ИНН берётся как есть — ошибку покажет форма', () => {
    expect(parseFreeText('ИНН: 7701234561').values.client_inn).toBe('7701234561');
  });

  it('спорное число — в список «это …?»', () => {
    const r = parseFreeText('Ромашка 1027700123450');
    expect(r.values.client_ogrn).toBeUndefined();
    expect(r.ambiguous).toEqual([{ value: '1027700123450', options: ['client_ogrn'] }]);
  });

  it('сумма с рублями и копейками', () => {
    expect(parseFreeText('абонентская плата 12 500,50 руб.').values.doc_amount).toBe('12500.50');
    expect(parseFreeText('15 000 ₽').values.doc_amount).toBe('15000');
  });

  it('адрес с индексом и банк', () => {
    const r = parseFreeText('Юр. адрес: 101000, г. Москва, ул. Мясницкая, д. 10\nБанк АО «Альфа-Банк»');
    expect(r.values.client_legal_address).toBe('101000, г. Москва, ул. Мясницкая, д. 10');
    expect(r.values.client_bank_name).toBe('АО «Альфа-Банк»');
  });

  it('должность из словаря перед ФИО', () => {
    const r = parseFreeText('Директор Петрова Анна Сергеевна');
    expect(r.values).toMatchObject({ client_signer_position: 'Директор', client_signer_name: 'Петрова Анна Сергеевна' });
  });

  it('блок реквизитов как в договорах ТОТ', () => {
    const r = parseFreeText(`ООО «ТОТ»
Юр. адрес 185003, г.Петрозаводск, ул.Федосовой, дом № 31, пом.6;
ОГРН 1131001008874 от 07.06.2013г.
ИНН 1001272104 КПП 100101001;
Банковские реквизиты
р/с 40702810025000002465
БИК 048602673
Банк КАРЕЛЬСКОЕ ОТДЕЛЕНИЕ N8628 ПАО СБЕРБАНК
Корр. счёт 30101810600000000673
ОКПО 12869849; ОКОПФ 65; ОКФС 16;
тел: +7-964-319-46-46`);
    expect(r.values).toMatchObject({
      client_short_name: 'ООО «ТОТ»',
      client_legal_address: '185003, г.Петрозаводск, ул.Федосовой, дом № 31, пом.6',
      client_ogrn: '1131001008874',
      client_inn: '1001272104',
      client_kpp: '100101001',
      client_account: '40702810025000002465',
      client_bik: '048602673',
      client_corr_account: '30101810600000000673',
      client_okpo: '12869849',
      client_phone: '+7 964 319-46-46',
    });
  });

  it('строки без подписей капслоком: город, ФИО без отчества, банк', () => {
    const r = parseFreeText('МОСКВА\nШАРИПОВ ХУСЕЙН\nТ БАНК');
    expect(r.values).toEqual({ doc_city: 'Москва', client_signer_name: 'Шарипов Хусейн', client_bank_name: 'АО «ТБанк»' });
    expect(r.unparsed).toBeUndefined();
  });

  it('город с «г.», банк по-разному, имя впереди фамилии, должность отдельной строкой', () => {
    const r = parseFreeText('г. Санкт-Петербург\nсбербанк\nДиректор\nХусейн Шарипов');
    expect(r.values).toMatchObject({
      doc_city: 'Санкт-Петербург',
      client_bank_name: 'ПАО Сбербанк',
      client_signer_position: 'Директор',
      client_signer_name: 'Шарипов Хусейн',
    });
  });

  it('строчными и с подписью в начале строки: «фио …», «банк: …», «должность …», «на основании устава»', () => {
    const r = parseFreeText('москва\nфио Шарипов Хусейн\nт банк');
    expect(r.values).toEqual({ doc_city: 'Москва', client_signer_name: 'Шарипов Хусейн', client_bank_name: 'АО «ТБанк»' });
    expect(r.unparsed).toBeUndefined();
    expect(parseFreeText('шарипов хусейн').values.client_signer_name).toBe('Шарипов Хусейн');
    expect(parseFreeText('подписант: петрова анна сергеевна').values.client_signer_name).toBe('Петрова Анна Сергеевна');
    expect(parseFreeText('банк: втб').values.client_bank_name).toBe('Банк ВТБ (ПАО)');
    expect(parseFreeText('должность: коммерческий директор').values.client_signer_position).toBe('Коммерческий директор');
    expect(parseFreeText('на основании устава').values.client_signer_basis).toBe('Устава');
  });

  it('ИП капслоком без отчества', () => {
    const r = parseFreeText('ИП ШАРИПОВ ХУСЕЙН');
    expect(r.values).toMatchObject({ client_signer_name: 'Шарипов Хусейн', client_short_name: 'ИП Шарипов Х.' });
  });

  it('ФИО с отчеством капслоком и должностью', () => {
    const r = parseFreeText('ГЕНЕРАЛЬНЫЙ ДИРЕКТОР ИВАНОВ ИВАН ИВАНОВИЧ');
    expect(r.values).toMatchObject({ client_signer_name: 'Иванов Иван Иванович', client_signer_position: 'Генеральный директор' });
  });

  it('непонятные строки возвращаются в unparsed, а не теряются молча', () => {
    const r = parseFreeText('ИНН 7707083893\nкакая-то заметка про оплату');
    expect(r.values.client_inn).toBe('7707083893');
    expect(r.unparsed).toEqual(['какая-то заметка про оплату']);
  });

  it('пустой текст — пустой результат', () => {
    expect(parseFreeText('   ')).toEqual({ values: {}, ambiguous: [], clientType: null });
  });
});
