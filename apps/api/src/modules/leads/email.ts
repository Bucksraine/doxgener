import nodemailer from 'nodemailer';
import { config } from '../../config';

// Уведомление о заявке письмом через SMTP почты фирмы (VK WorkSpace: smtp.mail.ru:465).
// Российский сервис — работает с сервера, где Telegram недоступен. Без настроек просто выключено.
export async function notifyEmail(subject: string, text: string): Promise<boolean> {
  const { smtpHost, smtpPort, smtpUser, smtpPass, leadEmailTo } = config;
  if (!smtpUser || !smtpPass || !leadEmailTo) return false;
  try {
    const transport = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: config.smtpTimeoutMs,
      greetingTimeout: config.smtpTimeoutMs,
      socketTimeout: config.smtpTimeoutMs,
    });
    await transport.sendMail({ from: `Doxgener <${smtpUser}>`, to: leadEmailTo, subject, text });
    return true;
  } catch (err) {
    console.error('Почта недоступна:', (err as Error).message);
    return false;
  }
}
