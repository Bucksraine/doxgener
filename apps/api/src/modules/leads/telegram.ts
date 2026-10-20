import type { Lead } from '@prisma/client';
import { config } from '../../config';

export const VOLUME_LABELS: Record<string, string> = {
  under10: 'до 10',
  '10to50': '10–50',
  '50to200': '50–200',
  over200: 'больше 200',
};

// Текст уведомления — обычный, без разметки: не нужно экранировать то, что прислал человек.
export function leadMessage(lead: Pick<Lead, 'name' | 'contact' | 'company' | 'volume'>): string {
  return [
    'Новая заявка с сайта Doxgener',
    '',
    `Имя: ${lead.name}`,
    `Связь: ${lead.contact}`,
    lead.company ? `Компания: ${lead.company}` : null,
    lead.volume ? `Договоров в месяц: ${VOLUME_LABELS[lead.volume] ?? lead.volume}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

// true — сообщение дошло. Ошибки не пробрасываем: заявка уже в базе, Telegram — только уведомление.
export async function notifyTelegram(text: string): Promise<boolean> {
  const token = config.telegramBotToken;
  const chatId = config.telegramChatId;
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(config.telegramTimeoutMs),
    });
    if (!res.ok) console.error(`Telegram: ответ ${res.status}`);
    return res.ok;
  } catch (err) {
    console.error('Telegram недоступен:', (err as Error).message);
    return false;
  }
}
