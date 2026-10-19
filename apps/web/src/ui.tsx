import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import logoDark from './assets/doxgener-logo-dark.svg';
import logoLight from './assets/doxgener-logo.svg';

export const inputClass =
  'w-full rounded-lg border border-line bg-card px-3 py-2 text-[15px] text-ink placeholder:text-faint outline-none transition focus:border-brand-500 focus:ring-3 focus:ring-brand-100 disabled:bg-canvas disabled:text-muted';

export function Field({
  label,
  error,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <input {...props} className={`${inputClass} ${error ? 'border-danger/60 focus:border-danger/60 focus:ring-danger/20' : ''}`} />
      {error ? (
        <span className="mt-1 block text-sm text-danger">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-sm text-muted">{hint}</span>
      )}
    </label>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg' }) {
  const styles = {
    primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-500 active:bg-brand-800',
    secondary: 'border border-line bg-card text-ink shadow-sm hover:bg-canvas',
    ghost: 'text-brand-700 hover:bg-brand-50',
    danger: 'border border-danger/30 bg-card text-danger hover:bg-danger-bg',
  }[variant];
  const sizes = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2 text-[15px]', lg: 'px-5 py-2.5 text-base' }[size];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${sizes} ${className}`}
    />
  );
}

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' | 'warning' | 'success' }) {
  const styles = {
    error: 'border-danger/30 bg-danger-bg text-danger',
    info: 'border-brand-200 bg-brand-50 text-brand-800',
    warning: 'border-brand-200 bg-brand-50 text-brand-800',
    success: 'border-ok/30 bg-ok-bg text-ok',
  }[tone];
  return <div className={`mb-4 rounded-lg border px-3.5 py-2.5 text-sm ${styles}`}>{children}</div>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-card shadow-[0_1px_2px_rgb(16_24_40/0.04)] ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-4">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="ml-auto flex items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'ok' | 'danger' }) {
  const styles = {
    neutral: 'bg-canvas text-muted',
    brand: 'bg-brand-50 text-brand-700',
    ok: 'bg-ok-bg text-ok',
    danger: 'bg-danger-bg text-danger',
  }[tone];
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${styles}`}>{children}</span>;
}

// Экран входа и ссылок-приглашений: единственное рабочее место с гильошем (docs/BRAND.md).
export function CenteredCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4">
      <Guilloche />
      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex justify-center">
          <Logo height={46} />
        </div>
        <div className="rounded-2xl border border-line/60 bg-card/85 p-8 shadow-[0_1px_2px_rgb(16_24_40/0.05),0_12px_40px_rgb(19_35_63/0.10)] backdrop-blur-xl">
          <h1 className="mb-1 text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mb-6 text-muted">{subtitle}</p>}
          {children}
        </div>
      </div>
    </main>
  );
}

// Логотип D1: файлы в docs/brand, буквы в кривых.
// Логотип D1 сам выбирает версию под текущую тему.
export function Logo({ height = 28 }: { height?: number }) {
  return (
    <>
      <img src={logoLight} alt="Doxgener" style={{ height }} className="block w-auto select-none dark:hidden" draggable={false} />
      <img src={logoDark} alt="Doxgener" style={{ height }} className="hidden w-auto select-none dark:block" draggable={false} />
    </>
  );
}

// Гильош: розетки-спирографы и волнистые линии, как на гербовых бланках. Строится один раз.
const guillocheSvg = (() => {
  const W = 1440;
  const H = 900;
  const rosette = (cx: number, cy: number, R: number, r: number, d: number, color: string, opacity: number) => {
    let p = '';
    for (let t = 0; t <= Math.PI * 2 * 7; t += 0.015) {
      const x = cx + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
      const y = cy + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
      p += `${p ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return `<path d="${p}" fill="none" stroke="${color}" stroke-width="0.7" opacity="${opacity}"/>`;
  };
  let waves = '';
  for (let i = 0; i < 40; i++) {
    let p = '';
    for (let x = 0; x <= W; x += 8) {
      const y = 30 + i * 22 + Math.sin(x / 70 + i * 0.5) * 12;
      p += `${p ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
    }
    waves += `<path d="${p}" fill="none" stroke="#2b4c7e" stroke-width="0.5" opacity="0.07"/>`;
  }
  const body =
    waves +
    rosette(250, 450, 240, 83, 135, '#2b4c7e', 0.22) +
    rosette(250, 450, 196, 57, 104, '#8fa9d1', 0.28) +
    rosette(1190, 450, 240, 83, 135, '#2b4c7e', 0.22) +
    rosette(1190, 450, 196, 57, 104, '#8fa9d1', 0.28);
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${body}</svg>`,
  )}`;
})();

export function Guilloche() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-cover bg-center"
      style={{ backgroundImage: `url("${guillocheSvg}")` }}
    />
  );
}

// Таблица-список в едином стиле для реестра, клиентов и шаблонов.
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-left text-[15px]">
        <thead className="border-b border-line bg-canvas/60 text-[13px] text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:hover]:bg-canvas/60 [&>tr+tr]:border-t [&>tr+tr]:border-line">{children}</tbody>
      </table>
    </Card>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-muted">
        {children}
      </td>
    </tr>
  );
}
