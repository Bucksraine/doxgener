import { describe, expect, it } from 'vitest';
import {
  actingWord,
  declineName,
  declinePosition,
  genderOf,
  isKnownPosition,
  namedWord,
  surnameInitials,
} from '../src/decline';

describe('declineName — ФИО по падежам', () => {
  it.each([
    ['genitive', 'Иванова Ивана Ивановича', 'Петровой Анны Сергеевны'],
    ['dative', 'Иванову Ивану Ивановичу', 'Петровой Анне Сергеевне'],
    ['instrumental', 'Ивановым Иваном Ивановичем', 'Петровой Анной Сергеевной'],
    ['accusative', 'Иванова Ивана Ивановича', 'Петрову Анну Сергеевну'],
  ] as const)('%s', (gcase, male, female) => {
    expect(declineName('Иванов Иван Иванович', gcase)).toBe(male);
    expect(declineName('Петрова Анна Сергеевна', gcase)).toBe(female);
  });

  it('без отчества — без изменений', () => {
    expect(declineName('Иванов Иван', 'dative')).toBe('Иванов Иван');
  });
});

describe('declinePosition — должность по падежам', () => {
  it.each([
    ['Генеральный директор', 'genitive', 'Генерального директора'],
    ['Генеральный директор', 'dative', 'Генеральному директору'],
    ['Генеральный директор', 'instrumental', 'Генеральным директором'],
    ['Генеральный директор', 'accusative', 'Генерального директора'],
    ['Индивидуальный предприниматель', 'dative', 'Индивидуальному предпринимателю'],
    ['Индивидуальный предприниматель', 'instrumental', 'Индивидуальным предпринимателем'],
    ['Исполняющий обязанности директора', 'genitive', 'Исполняющего обязанности директора'],
    ['Управляющий', 'dative', 'Управляющему'],
    ['Управляющий', 'instrumental', 'Управляющим'],
    ['Председатель правления', 'instrumental', 'Председателем правления'],
    ['Глава', 'genitive', 'Главы'],
    ['Глава', 'accusative', 'Главу'],
    ['Глава', 'instrumental', 'Главой'],
    ['Главный бухгалтер', 'dative', 'Главному бухгалтеру'],
    ['Коммерческий директор', 'genitive', 'Коммерческого директора'],
    ['Коммерческий директор', 'instrumental', 'Коммерческим директором'],
    ['Президент', 'dative', 'Президенту'],
    ['Директор по развитию', 'dative', 'Директору по развитию'],
    ['Управляющий партнёр', 'genitive', 'Управляющего партнёра'],
    ['Временно исполняющий обязанности генерального директора', 'genitive', 'Временно исполняющего обязанности генерального директора'],
  ] as const)('%s → %s → %s', (from, gcase, to) => {
    expect(declinePosition(from, gcase)).toBe(to);
  });

  it('незнакомая должность — без изменений, isKnownPosition = false', () => {
    expect(declinePosition('Шаман', 'dative')).toBe('Шаман');
    expect(isKnownPosition('Шаман')).toBe(false);
    expect(isKnownPosition('Генеральный директор')).toBe(true);
  });
});

describe('род по отчеству', () => {
  it('genderOf', () => {
    expect(genderOf('Иванов Иван Иванович')).toBe('male');
    expect(genderOf('Петрова Анна Сергеевна')).toBe('female');
    expect(genderOf('Иванов Иван')).toBeNull();
    expect(genderOf('Мамедов Рашид Ахмед оглы')).toBe('male');
    expect(genderOf('Алиева Лейла Рашид кызы')).toBe('female');
  });

  it('«действующего/действующей» и «действующий/действующая»', () => {
    expect(actingWord('Иванов Иван Иванович', 'genitive')).toBe('действующего');
    expect(actingWord('Петрова Анна Сергеевна', 'genitive')).toBe('действующей');
    expect(actingWord('Иванов Иван Иванович', 'nominative')).toBe('действующий');
    expect(actingWord('Петрова Анна Сергеевна', 'nominative')).toBe('действующая');
    // Пол не определить — мужской род, как принято в договорах по умолчанию
    expect(actingWord('Иванов Иван', 'genitive')).toBe('действующего');
  });

  it('«именуемое» для организации, «именуемый/именуемая» для ИП', () => {
    expect(namedWord('ooo', 'Иванов Иван Иванович')).toBe('именуемое');
    expect(namedWord('ip', 'Иванов Иван Иванович')).toBe('именуемый');
    expect(namedWord('ip', 'Петрова Анна Сергеевна')).toBe('именуемая');
  });
});

describe('surnameInitials', () => {
  it.each([
    ['Иванов Иван Иванович', 'Иванов И.И.'],
    ['Петрова Анна', 'Петрова А.'],
    ['', ''],
  ])('%s → %s', (from, to) => {
    expect(surnameInitials(from)).toBe(to);
  });
});
