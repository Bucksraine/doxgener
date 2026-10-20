import { amountInWords, nameGenitive, positionGenitive } from '@doxgener/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clamp, ease, lerp, useStickyProgress } from './motion';
import { docNumber, todayShort, todayText } from './today';
import { Stamp } from './ui';

// Главный «живой» момент сайта: прокрутка ведёт сцену.
// Разрозненные куски карточки клиента → слетаются в поля → поля становятся договором с печатью.
const W = 420;
const H = 480;
const ROW0 = 64;
const ROW = 62;

const ROWS = ['Клиент', 'ИНН', 'КПП', 'Подписант', 'БИК', 'Сумма в месяц'];

// raw — как вставили, clean — как разложил Doxgener; from — где кусок лежит до начала сцены.
const TOKENS: { row: number; raw: string; clean: string; from: [number, number, number] }[] = [
  { row: 0, raw: 'Северный ветер ООО', clean: 'ООО «Северный ветер»', from: [6, 18, -7] },
  { row: 1, raw: 'ИНН 7704123450', clean: '7704123450', from: [210, 96, 5] },
  { row: 2, raw: 'кпп 770401001', clean: '770401001', from: [18, 196, 8] },
  { row: 3, raw: 'ген. дир. Иванов Пётр Сергеевич', clean: 'Генеральный директор Иванов Пётр Сергеевич', from: [96, 286, -4] },
  { row: 5, raw: 'абонплата 45 000 в мес', clean: '45 000 ₽', from: [196, 376, 6] },
  { row: 4, raw: 'БИК 044525111', clean: '044525111', from: [8, 440, -8] },
];

const PHASES = [
  { title: 'Вставьте как есть.', text: 'Карточку из письма, реквизиты из старого договора, подпись из почты.' },
  { title: 'Doxgener разложит.', text: 'Каждое значение — в своё поле. Контрольные цифры проверены.' },
  { title: 'Договор готов.', text: 'По шаблону вашей фирмы. Склонения и сумма прописью — уже на месте.' },
];

export function Story() {
  const [ref, p] = useStickyProgress<HTMLElement>();
  const phase = p < 0.4 ? 0 : p < 0.7 ? 1 : 2;
  const toDoc = ease(clamp((p - 0.66) / 0.14));
  const cardIn = clamp((p - 0.18) / 0.2);
  const stamped = p > 0.84;

  return (
    <section id="how" ref={ref} className="relative h-[320vh] border-t border-line/60">
      <div className="sticky top-14 flex h-[calc(100vh-3.5rem)] items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-6 px-4 sm:px-6 md:grid-cols-2 md:gap-12">
          {/* Текст: три фразы сменяют друг друга */}
          <div className="relative h-[150px] text-center md:h-[220px] md:text-left">
            {PHASES.map((ph, i) => (
              <div
                key={ph.title}
                className="absolute inset-0 ease-out"
                // Старая фраза уходит быстро, новая появляется после паузы — они не наслаиваются.
                style={{
                  opacity: phase === i ? 1 : 0,
                  transform: `translateY(${phase === i ? 0 : phase > i ? -24 : 24}px)`,
                  transition: phase === i ? 'opacity 500ms ease-out 250ms, transform 600ms ease-out 250ms' : 'opacity 180ms ease-in, transform 180ms ease-in',
                }}
                aria-hidden={phase !== i}
              >
                <h2 className="dx-display text-[34px] font-semibold sm:text-[52px]">{ph.title}</h2>
                <p className="mx-auto mt-4 max-w-md text-[17px] leading-relaxed text-muted sm:text-[20px] md:mx-0">{ph.text}</p>
              </div>
            ))}
            <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 gap-2 md:left-0 md:translate-x-0">
              {PHASES.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${phase === i ? 'w-6 bg-brand-600' : 'w-1.5 bg-line'}`} />
              ))}
            </div>
          </div>

          <Stage>
            {/* Карточка формы проявляется, пока куски летят в поля */}
            <div
              className="absolute rounded-2xl border border-line bg-card shadow-[0_30px_80px_-30px_rgb(var(--shadow)/0.35)]"
              style={{ left: 10, top: 0, width: W - 20, height: H, opacity: cardIn * (1 - toDoc), transform: `scale(${lerp(0.96, 1, cardIn)})` }}
            >
              <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-[12.5px] text-muted">
                <span className="h-2 w-2 rounded-full bg-line" />
                <span className="h-2 w-2 rounded-full bg-line" />
                <span className="h-2 w-2 rounded-full bg-line" />
                <span className="ml-2">Новый документ</span>
              </div>
              {ROWS.map((label, i) => (
                <div key={label} className="absolute left-4 right-4" style={{ top: ROW0 + i * ROW - 6 }}>
                  <div className="text-[11.5px] font-medium text-muted">{label}</div>
                  <div className="mt-1 h-9 rounded-lg border border-line bg-canvas/50" />
                </div>
              ))}
            </div>

            {TOKENS.map((tk, i) => {
              const t = ease(clamp((p - 0.16 - i * 0.035) / 0.24));
              const landed = t > 0.97;
              const clean = clamp((t - 0.85) / 0.15);
              const [fx, fy, fr] = tk.from;
              // Пока кусок лежит, он чуть дрейфует вместе с прокруткой — сцена не застывшая.
              const drift = Math.sin(p * 9 + i) * 6 * (1 - t);
              const x = lerp(fx, 26, t);
              const y = lerp(fy + drift, ROW0 + tk.row * ROW + 18, t);
              return (
                <div
                  key={tk.raw}
                  className={`absolute whitespace-nowrap rounded-lg px-3 py-1.5 text-[14px] transition-[background-color,box-shadow,border-color] duration-300 ${
                    landed ? 'border border-transparent text-ink' : 'border border-brand-200 bg-card text-brand-800 shadow-[0_8px_24px_-8px_rgb(var(--shadow)/0.3)]'
                  }`}
                  style={{ left: 0, top: 0, transform: `translate(${x}px, ${y}px) rotate(${lerp(fr, 0, t)}deg)`, opacity: 1 - toDoc }}
                >
                  <span className="grid">
                    <span className="col-start-1 row-start-1" style={{ opacity: 1 - clean }}>{tk.raw}</span>
                    <span className="col-start-1 row-start-1 flex items-center gap-1.5" style={{ opacity: clean }}>
                      {tk.clean}
                      {tk.row === 1 && <Check />}
                    </span>
                  </span>
                </div>
              );
            })}

            {/* Договор: проявляется на месте формы */}
            <div
              className="absolute rounded-md bg-white px-7 py-8 font-serif text-[12.5px] leading-[1.75] text-[#1a1a1a] shadow-[0_2px_4px_rgb(0_0_0/0.06),0_30px_80px_-24px_rgb(19_35_63/0.4)]"
              style={{
                left: 10,
                top: 0,
                width: W - 20,
                height: H,
                opacity: toDoc,
                transform: `translateY(${lerp(30, 0, toDoc)}px) scale(${lerp(0.97, 1, toDoc)})`,
              }}
              aria-hidden={toDoc < 0.5}
            >
              <StoryDocument />
              {stamped && (
                <div className="dx-stamp pointer-events-none absolute bottom-3 right-3 font-sans sm:bottom-5 sm:right-5">
                  <Stamp number={docNumber(24)} date={todayShort} className="h-28 w-28" />
                </div>
              )}
            </div>
          </Stage>
        </div>
      </div>
    </section>
  );
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function StoryDocument() {
  const signer = `${lowerFirst(positionGenitive('Генеральный директор'))} ${nameGenitive('Иванов Пётр Сергеевич')}`;
  return (
    <>
      <div className="text-center font-bold tracking-wide">ДОГОВОР № {docNumber(24)}</div>
      <div className="mb-4 text-center">на бухгалтерское обслуживание</div>
      <div className="mb-4 flex justify-between">
        <span>г. Москва</span>
        <span>{todayText}</span>
      </div>
      <p className="indent-6">
        <Hl>ООО «Северный ветер»</Hl>, именуемое в дальнейшем «Заказчик», в лице <Hl>{signer}</Hl>, действующего на основании Устава, с одной стороны, и ООО «Баланс», именуемое в дальнейшем «Исполнитель», с другой стороны, заключили настоящий договор.
      </p>
      <p className="mt-2 indent-6">
        4.1. Стоимость услуг — <Hl>{amountInWords(45000)}</Hl> в месяц.
      </p>
      <div className="mt-6 text-[11px] text-[#555]">
        Заказчик: ИНН <Hl>7704123450</Hl>, КПП <Hl>770401001</Hl>
        <br />
        БИК <Hl>044525111</Hl>
      </div>
      <div className="mt-8 flex items-end gap-3 text-[11px] text-[#555]">
        <span>Заказчик</span>
        <span className="relative mb-1 h-px w-32 bg-[#bbb]">
          <span className="absolute -top-5 left-1 font-sans text-[18px] font-semibold text-[#2b4c7e]">x</span>
        </span>
        <span>П. С. Иванов</span>
      </div>
    </>
  );
}

function Hl({ children }: { children: string }) {
  return <span className="rounded-[3px] bg-[#eef3fb] px-0.5">{children}</span>;
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-ok" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-label="Контрольная цифра сошлась">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}

// Сцена фиксированного размера, которая масштабируется под ширину и высоту экрана.
function Stage({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => {
      const w = box.current?.clientWidth ?? W;
      const maxH = innerHeight - 56 - (innerWidth < 768 ? 220 : 80);
      setScale(Math.min(1.1, w / W, maxH / H));
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  return (
    <div ref={box} className="flex w-full min-w-0 justify-center">
      <div style={{ width: W * scale, height: H * scale }}>
        <div className="relative origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}
