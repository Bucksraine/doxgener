import type { ReactNode } from 'react';
import { CookieBanner, reopenCookieChoice } from './Cookies';
import { Header } from './Header';
import { LeadModal } from './LeadForm';
import { CONTACT_EMAIL } from './links';
import { Footer } from './Sections';
import { Guilloche } from './ui';

// Политика обработки персональных данных и cookie (152-ФЗ). Оператор — владелец сервиса как самозанятый
// (плательщик НПД); ФИО и ИНН — заглушки, их заполняет владелец. Перед запуском текст стоит показать юристу.
const OPERATOR = {
  name: '[Фамилия Имя Отчество]',
  inn: '[ИНН — 12 цифр]',
};
const UPDATED = '21 октября 2026 г.';

export function PrivacyPage() {
  return (
    <>
      <Header />
      <main>
        <section className="relative overflow-hidden border-b border-line/60 px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-28">
          <Guilloche className="opacity-60 [mask-image:linear-gradient(to_bottom,black_0%,transparent_90%)] dark:opacity-35" />
          <div className="relative">
            <h1 className="dx-display dx-rise text-[34px] font-semibold sm:text-[56px]">Конфиденциальность.</h1>
            <p className="dx-rise mx-auto mt-4 max-w-xl text-[17px] text-muted sm:text-[21px]" style={{ animationDelay: '120ms' }}>
              Какие данные мы получаем, зачем и как вы можете ими управлять.
            </p>
            <p className="dx-rise mt-4 text-[13px] text-faint" style={{ animationDelay: '200ms' }}>
              Редакция от {UPDATED}
            </p>
          </div>
        </section>

        <article className="mx-auto max-w-3xl px-4 py-16 text-[16px] leading-[1.75] text-ink sm:px-6 sm:py-20 sm:text-[17px]">
          <Summary />

          <H>1. Кто обрабатывает данные</H>
          <P>
            Оператор персональных данных — {OPERATOR.name}, самозанятый (плательщик налога на профессиональный доход), ИНН {OPERATOR.inn} (далее — «мы»). Связаться с нами можно по адресу {CONTACT_EMAIL}. Политика
            действует для сайта doxgener.ru и составлена по Федеральному закону от 27.07.2006 № 152-ФЗ «О персональных данных».
          </P>

          <H>2. Какие данные мы получаем</H>
          <List
            items={[
              <>
                <b>Технические данные</b>: cookie и данные браузера, нужные для работы сайта, — например, выбранная тема оформления и ваш выбор по
                cookie.
              </>,
              <>
                <b>Статистика посещений</b> — только если вы разрешили: обезличенные данные о том, как используется сайт (страницы, время на сайте,
                тип устройства, примерное местоположение по IP-адресу).
              </>,
              <>
                <b>Данные из заявки</b>: имя, телефон или ник в Telegram, название компании, примерное число договоров в месяц — то, что вы
                указываете в форме заявки или в письме. Вместе с заявкой сохраняются дата согласия, IP-адрес и тип браузера.
              </>,
            ]}
          />
          <P>
            Демо на сайте работает прямо в вашем браузере: реквизиты, которые вы вставляете в демо, никуда не отправляются и нами не сохраняются.
          </P>

          <H>3. Зачем</H>
          <List
            items={[
              'чтобы сайт работал и запоминал ваши настройки;',
              'чтобы понимать, какие разделы сайта полезны, и улучшать его — только с вашего согласия;',
              'чтобы ответить на заявку, показать сервис и обсудить подключение.',
            ]}
          />

          <H>4. Cookie</H>
          <P>Cookie — небольшие файлы, которые сайт сохраняет в браузере. Мы делим их на две группы:</P>
          <div className="my-6 grid gap-3 sm:grid-cols-2">
            <CookieKind title="Необходимые" note="Всегда включены">
              Тема оформления и ваш выбор по cookie. Без них сайт не запомнит настройки.
            </CookieKind>
            <CookieKind title="Статистика" note="Только с согласия">
              Обезличенная статистика посещений, например через Яндекс Метрику. Помогает понять, что на сайте работает, а что нет.
            </CookieKind>
          </div>
          <P>
            Изменить решение можно в любой момент:{' '}
            <button type="button" onClick={reopenCookieChoice} className="font-medium text-brand-700 underline-offset-4 hover:underline">
              настройки cookie
            </button>
            . Также cookie можно удалить или запретить в настройках браузера — сайт при этом продолжит работать.
          </P>

          <H>5. Основания и сроки</H>
          <P>
            Статистику мы собираем на основании вашего согласия, данные из заявки — чтобы ответить на ваш запрос и, при желании, заключить договор.
            Храним данные не дольше, чем нужно для этих целей, или до отзыва согласия.
          </P>

          <H>6. Кому передаём</H>
          <P>
            Мы не продаём данные. Передаём их только сервисам, без которых сайт и связь не работают (хостинг, почта, сервис статистики), и
            государственным органам — если этого требует закон. Данные хранятся на серверах в России. Уведомление о новой заявке (имя, контакт,
            компания) приходит нам через мессенджер Telegram — это трансграничная передача данных, и она возможна только с вашего согласия.
          </P>

          <H>7. Ваши права</H>
          <P>
            Вы можете узнать, какие ваши данные у нас есть, попросить их уточнить или удалить, отозвать согласие. Напишите на{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-brand-700 underline-offset-4 hover:underline">
              {CONTACT_EMAIL}
            </a>{' '}
            — ответим в срок, установленный законом.
          </P>

          <div id="consent" className="scroll-mt-20">
            <H>8. Согласие на обработку персональных данных</H>
          </div>
          <P>
            Отмечая галочку в форме заявки, вы свободно, своей волей и в своём интересе даёте оператору ({OPERATOR.name}, ИНН {OPERATOR.inn})
            согласие на обработку указанных в заявке данных: имени, телефона или ника в Telegram, названия компании и числа договоров в месяц.
          </P>
          <List
            items={[
              'цель — связаться с вами по заявке, показать сервис и обсудить подключение;',
              'действия — сбор, запись, хранение, уточнение, использование, удаление, а также передача через Telegram для уведомления о заявке;',
              'срок — до достижения цели, но не дольше 3 лет, или до отзыва согласия;',
              `отозвать согласие можно в любой момент письмом на ${CONTACT_EMAIL}.`,
            ]}
          />

          <H>9. Изменения</H>
          <P>Мы можем обновлять эту политику. Актуальная редакция всегда на этой странице, дата редакции указана вверху.</P>
        </article>
      </main>
      <Footer />
      <CookieBanner />
      <LeadModal />
    </>
  );
}

// Короткая выжимка сверху — как у Apple: главное за 10 секунд.
function Summary() {
  const points = [
    ['Демо не отправляет данные', 'Всё, что вы вставляете в демо, остаётся в вашем браузере.'],
    ['Статистика — по согласию', 'Без вашего «да» включены только необходимые cookie.'],
    ['Данные в России', 'Не продаём и не передаём без необходимости.'],
  ];
  return (
    <div className="mb-14 grid gap-3 sm:grid-cols-3">
      {points.map(([t, d]) => (
        <div key={t} className="rounded-2xl border border-line/70 bg-card p-5">
          <div className="text-[15px] font-semibold tracking-tight">{t}</div>
          <div className="mt-1 text-[14px] leading-relaxed text-muted">{d}</div>
        </div>
      ))}
    </div>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 mt-12 text-[22px] font-semibold tracking-tight sm:text-[26px]">{children}</h2>;
}

function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-muted">{children}</p>;
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-3 space-y-2 text-muted">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
          <span className="[&_b]:font-medium [&_b]:text-ink">{it}</span>
        </li>
      ))}
    </ul>
  );
}

function CookieKind({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line/70 bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[16px] font-semibold tracking-tight">{title}</span>
        <span className="text-[12px] text-faint">{note}</span>
      </div>
      <p className="mt-2 text-[14px] leading-relaxed text-muted">{children}</p>
    </div>
  );
}
