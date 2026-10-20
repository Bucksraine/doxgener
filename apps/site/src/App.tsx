import { CookieBanner } from './Cookies';
import { Demo } from './Demo';
import { Features } from './Features';
import { Header } from './Header';
import { LeadModal } from './LeadForm';
import { clamp, ease, useEnterProgress } from './motion';
import { ProductShot } from './ProductShot';
import { Contact, Faq, Footer, Pricing } from './Sections';
import { Story } from './Story';
import { System } from './System';
import { LiveGuilloche } from './ui';

// Заголовок первого экрана (выбран владельцем 2026-10-21). Слова появляются по одному.
const HEADLINE = ['Договор для клиента', 'за минуту.'];
const LEAD =
  'CRM для договоров: база клиентов, шаблоны вашей фирмы и реестр документов. Реквизиты подставляются сами, номер и печать ставятся сами.';

export function App() {
  // Снимок продукта лежит «наклонённым» и выпрямляется, пока его докручивают до середины экрана.
  const [shotRef, shot] = useEnterProgress<HTMLDivElement>(0.45);
  const t = ease(clamp(shot));

  return (
    <>
      <Header />
      <main id="top">
        <section className="relative overflow-hidden px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          {/* Гильош тает книзу, чтобы не спорить со снимком продукта */}
          <LiveGuilloche className="opacity-80 [mask-image:linear-gradient(to_bottom,black_0%,black_40%,transparent_80%)] dark:opacity-50" />

          <div className="relative mx-auto max-w-4xl text-center">
            <h1 className="dx-display text-[34px] font-semibold sm:text-[60px] lg:text-[76px]">
              <Words lines={HEADLINE} />
            </h1>
            <p className="dx-rise mx-auto mt-6 max-w-2xl text-[17px] leading-relaxed text-muted sm:text-[21px]" style={{ animationDelay: '650ms' }}>
              {LEAD}
            </p>
            <div className="dx-rise mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-3" style={{ animationDelay: '800ms' }}>
              <a href="#demo" className="rounded-full bg-brand-600 px-7 py-3 text-[17px] font-medium text-white shadow-sm transition hover:bg-brand-500">
                Попробовать
              </a>
              <a href="#pricing" className="group text-[17px] font-medium text-brand-700">
                Тарифы <span className="inline-block transition group-hover:translate-x-0.5">›</span>
              </a>
            </div>
            <p className="dx-rise mt-4 text-[13px] text-faint" style={{ animationDelay: '900ms' }}>
              Без регистрации и установки. Прямо в браузере.
            </p>
          </div>

          <div ref={shotRef} className="relative mt-12 [perspective:1800px] sm:mt-20">
            <div style={{ transform: `rotateX(${(1 - t) * 18}deg) scale(${0.92 + t * 0.08})`, transformOrigin: 'center top' }}>
              <ProductShot />
            </div>
          </div>
        </section>

        <Story />
        <System />
        <Features />
        <Demo />
        <Pricing />
        <Faq />
        <Contact />
      </main>
      <Footer />
      <CookieBanner />
      <LeadModal />

    </>
  );
}

// Слова заголовка проявляются по одному: из размытия и чуть снизу, как у Apple.
function Words({ lines }: { lines: string[] }) {
  let n = 0;
  return (
    <>
      {lines.map((line, li) => (
        <span key={li} className="block">
          {line.split(' ').map((w, wi) => (
            <span key={wi} className="dx-word inline-block whitespace-pre" style={{ animationDelay: `${n++ * 90}ms` }}>
              {wi > 0 ? ' ' : ''}
              {w}
            </span>
          ))}
        </span>
      ))}
    </>
  );
}
