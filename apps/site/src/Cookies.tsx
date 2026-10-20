import { useEffect, useState } from 'react';
import { SignCross } from './ui';

// Согласие на cookie: «необходимые» работают всегда, статистика — только после «Принять».
// Выбор хранится в браузере; analyticsAllowed() — проверка перед подключением Яндекс Метрики.
const KEY = 'dx-cookies';
const OPEN_EVENT = 'dx-cookies-open';
type Choice = 'all' | 'necessary';

function readChoice(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'all' || v === 'necessary' ? v : null;
  } catch {
    return null;
  }
}

export const analyticsAllowed = () => readChoice() === 'all';

// Открыть плашку снова — со страницы политики или из подвала.
export const reopenCookieChoice = () => dispatchEvent(new Event(OPEN_EVENT));

export function CookieBanner() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // Небольшая пауза: плашка не должна перебивать первое впечатление от сайта.
    const id = setTimeout(() => setOpen(readChoice() === null), 1800);
    const reopen = () => setOpen(true);
    addEventListener(OPEN_EVENT, reopen);
    return () => {
      clearTimeout(id);
      removeEventListener(OPEN_EVENT, reopen);
    };
  }, []);

  const choose = (c: Choice) => {
    try {
      localStorage.setItem(KEY, c);
    } catch {
      // Приватный режим — спросим ещё раз в следующий визит.
    }
    setOpen(false);
  };

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label="Cookie"
      className="dx-rise fixed inset-x-3 bottom-3 z-[60] sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[400px]"
    >
      <div className="relative overflow-hidden rounded-3xl border border-line/80 bg-card/90 p-5 shadow-[0_24px_60px_-20px_rgb(var(--shadow)/0.45)] backdrop-blur-xl sm:p-6">
        {/* Фирменный знак: крестик «подпись здесь» в углу */}
        <SignCross className="pointer-events-none absolute -right-3 -top-3 h-24 w-24 text-brand-600 opacity-[0.12] dark:opacity-25" />
        <div className="relative">
          <div className="text-[17px] font-semibold tracking-tight">Мы используем cookie</div>
          <p className="mt-2 text-[14px] leading-relaxed text-muted">
            Необходимые — чтобы сайт работал. С вашего согласия — ещё и для обезличенной статистики посещений.{' '}
            <a href="/privacy.html" className="font-medium text-brand-700 underline-offset-4 hover:underline">
              Подробнее
            </a>
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => choose('all')}
              className="flex-1 whitespace-nowrap rounded-full bg-brand-600 px-4 py-2.5 text-[14px] font-medium text-white transition hover:bg-brand-500"
            >
              Принять
            </button>
            <button
              type="button"
              onClick={() => choose('necessary')}
              className="flex-1 whitespace-nowrap rounded-full bg-brand-50 px-4 py-2.5 text-[14px] font-medium text-brand-700 transition hover:bg-brand-100"
            >
              Только необходимые
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
