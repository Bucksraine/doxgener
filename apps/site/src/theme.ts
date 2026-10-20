import { useEffect, useState } from 'react';

// Тот же ключ, что в CRM: выбор темы на сайте и в приложении совпадает. Светлая — по умолчанию.
export type Theme = 'light' | 'dark';
const KEY = 'dx-theme';

function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Приватный режим — тема просто не запомнится.
    }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}
