import { useEffect, useRef, useState } from 'react';
import logoDark from './assets/doxgener-logo-dark.svg';
import logoLight from './assets/doxgener-logo.svg';

// Логотип D1 (docs/brand) сам выбирает версию под тему.
export function Logo({ height = 24 }: { height?: number }) {
  return (
    <>
      <img src={logoLight} alt="Doxgener" style={{ height }} className="block w-auto select-none dark:hidden" draggable={false} />
      <img src={logoDark} alt="Doxgener" style={{ height }} className="hidden w-auto select-none dark:block" draggable={false} />
    </>
  );
}

// Гильош как на гербовых бланках — тот же, что на экране входа в CRM. На сайте — только фоном первого экрана.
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

export function Guilloche({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 bg-cover bg-center ${className}`}
      style={{ backgroundImage: `url("${guillocheSvg}")` }}
    />
  );
}

// Живой гильош первого экрана: линии прорисовываются при загрузке, волны медленно текут,
// розетки вращаются и чуть смещаются вслед за мышью — фон «дышит», но не отвлекает.
const LIVE = (() => {
  const W = 1440;
  const PERIOD = 440; // ≈ 2π·70 — период волны, на столько их и сдвигаем по кругу без шва
  const rosette = (cx: number, cy: number, R: number, r: number, d: number) => {
    let p = '';
    for (let t = 0; t <= Math.PI * 2 * 7; t += 0.015) {
      const x = cx + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
      const y = cy + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
      p += `${p ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return p;
  };
  const waves: string[] = [];
  for (let i = 0; i < 40; i++) {
    let p = '';
    for (let x = 0; x <= W + PERIOD * 2; x += 8) {
      const y = 30 + i * 22 + Math.sin(x / 70 + i * 0.5) * 12;
      p += `${p ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
    }
    waves.push(p);
  }
  return {
    waves,
    rosettes: [
      { cx: 250, d: rosette(250, 450, 240, 83, 135), color: 'var(--guil-ink)', opacity: 0.22, depth: 18, rev: false },
      { cx: 250, d: rosette(250, 450, 196, 57, 104), color: 'var(--guil-soft)', opacity: 0.3, depth: 10, rev: true },
      { cx: 1190, d: rosette(1190, 450, 240, 83, 135), color: 'var(--guil-ink)', opacity: 0.22, depth: 18, rev: true },
      { cx: 1190, d: rosette(1190, 450, 196, 57, 104), color: 'var(--guil-soft)', opacity: 0.3, depth: 10, rev: false },
    ],
  };
})();

export function LiveGuilloche({ className = '' }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  // На телефоне узор целиком и мельче: обе розетки видны по краям у заголовка, а не уходят за экран.
  const [narrow, setNarrow] = useState(() => typeof innerWidth !== 'undefined' && innerWidth < 640);
  useEffect(() => {
    const mq = matchMedia('(max-width: 639px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;
    let frame = 0;
    let mx = 0;
    let my = 0;
    const onMove = (e: MouseEvent) => {
      mx = e.clientX / innerWidth - 0.5;
      my = e.clientY / innerHeight - 0.5;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          ref.current?.style.setProperty('--mx', mx.toFixed(3));
          ref.current?.style.setProperty('--my', my.toFixed(3));
        });
    };
    addEventListener('mousemove', onMove, { passive: true });
    return () => {
      removeEventListener('mousemove', onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      viewBox={narrow ? '100 0 1240 900' : '0 0 1440 900'}
      preserveAspectRatio={narrow ? 'xMidYMin meet' : 'xMidYMid slice'}
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <g className="dx-guil-flow">
        {LIVE.waves.map((d, i) => (
          <path
            key={i}
            d={d}
            pathLength={1}
            className="dx-guil-draw"
            style={{ animationDelay: `${i * 35}ms` }}
            fill="none"
            stroke="var(--guil-ink)"
            strokeWidth="0.5"
            opacity="0.08"
          />
        ))}
      </g>
      {LIVE.rosettes.map((r, i) => (
        <g
          key={i}
          style={{
            transform: `translate(calc(var(--mx, 0) * ${r.depth * (r.cx < 720 ? 1 : -1)}px), calc(var(--my, 0) * ${r.depth}px))`,
            transition: 'transform 1.2s cubic-bezier(0.2, 0.7, 0.2, 1)',
          }}
        >
          <g className={`dx-guil-spin ${r.rev ? 'rev' : ''}`}>
            <path
              d={r.d}
              pathLength={1}
              className="dx-guil-draw"
              style={{ animationDelay: `${300 + i * 150}ms`, animationDuration: '3.6s' }}
              fill="none"
              stroke={r.color}
              strokeWidth="0.7"
              opacity={narrow ? r.opacity * 1.8 : r.opacity}
            />
          </g>
        </g>
      ))}
    </svg>
  );
}

// Печать «Готово» с номером — как в CRM после сборки документа.
export function Stamp({ number, date, className = '' }: { number: string; date: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`opacity-90 mix-blend-multiply ${className}`} aria-label={`Готово, № ${number}`}>
      <defs>
        <path id="dx-site-stamp-arc" d="M 60 60 m -46 0 a 46 46 0 1 1 92 0" />
      </defs>
      <circle cx="60" cy="60" r="55" fill="none" stroke="#2b4c7e" strokeWidth="3" />
      <circle cx="60" cy="60" r="44" fill="none" stroke="#2b4c7e" strokeWidth="1.2" />
      <text fontSize="10" fill="#2b4c7e" letterSpacing="2.4" fontWeight="600">
        <textPath href="#dx-site-stamp-arc" startOffset="50%" textAnchor="middle">
          DOXGENER · ГОТОВО
        </textPath>
      </text>
      <text x="60" y="66" textAnchor="middle" fontSize={number.length > 8 ? 12 : 15} fontWeight="700" fill="#2b4c7e">
        № {number}
      </text>
      <text x="60" y="81" textAnchor="middle" fontSize="8.5" fill="#2b4c7e">
        {date}
      </text>
    </svg>
  );
}

// Крестик «подпись здесь» из логотипа: два прямых штриха от руки.
export function SignCross({ className = '', delay = 0 }: { className?: string; delay?: number }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <path d="M 12 10 L 48 50" pathLength={1} className="dx-draw" style={{ animationDelay: `${delay}ms` }}
        fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <path d="M 50 8 L 10 52" pathLength={1} className="dx-draw" style={{ animationDelay: `${delay + 350}ms` }}
        fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
