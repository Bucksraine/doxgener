import { dateText } from '@doxgener/core';

// Даты в примерах договоров — всегда сегодняшние, номер собирается по нумерации «N/ММ-ГГ».
const now = new Date();
const mm = String(now.getMonth() + 1).padStart(2, '0');
const yy = String(now.getFullYear()).slice(-2);

export const todayText = dateText(now);
export const todayShort = now.toLocaleDateString('ru-RU');
export const docNumber = (n: number) => `${n}/${mm}-${yy}`;
