import { GROUP_LABELS, VARIABLES, normalizeSearch, type VariableGroup } from '@doxgener/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { inputClass } from '../../ui';

type CustomField = { key: string; label: string; type: string };

// Готовые фрагменты договоров: копируешь в Word целиком.
const PHRASES: { title: string; text: string }[] = [
  {
    title: 'Преамбула, ООО',
    text: '{client_full_name}, {client_named} в дальнейшем «Заказчик», в лице {client_signer_position_gen} {client_signer_name_gen}, {client_signer_acting} на основании {client_signer_basis}',
  },
  {
    title: 'Преамбула, ИП',
    text: 'Индивидуальный предприниматель {client_signer_name}, {client_named} в дальнейшем «Заказчик», {client_signer_acting_nom} на основании записи в ЕГРИП ОГРНИП {client_ogrn}',
  },
  {
    title: 'Одна преамбула для ООО и ИП',
    text: '{^is_ip}{client_full_name}, {client_named} в дальнейшем «Заказчик», в лице {client_signer_position_gen} {client_signer_name_gen}, {client_signer_acting} на основании {client_signer_basis}{/is_ip}{#is_ip}Индивидуальный предприниматель {client_signer_name}, {client_named} в дальнейшем «Заказчик»{/is_ip}',
  },
  {
    title: 'Исполнитель',
    text: '{exec_full_name}, именуемое в дальнейшем «Исполнитель», в лице {exec_signer_position_gen} {exec_signer_name_gen}, {exec_signer_acting} на основании {exec_signer_basis}',
  },
  { title: 'Шапка договора', text: 'Договор № {doc_number}\nг. {doc_city}    {doc_date_text}' },
  { title: 'Стоимость', text: 'Стоимость услуг составляет {doc_amount_words} в месяц.' },
  {
    title: 'Допсоглашение',
    text: 'Дополнительное соглашение № {doc_number} к договору № {base_contract_number} от {base_contract_date_text}',
  },
  { title: 'Подпись', text: '_______________ / {client_signer_surname_initials}' },
];

const GROUPS: VariableGroup[] = ['document', 'client', 'signer', 'bank', 'ip', 'exec', 'computed'];

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
      className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
    >
      {done ? 'Скопировано' : 'Копировать'}
    </button>
  );
}

export function GuidePage() {
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState<CustomField[]>([]);

  useEffect(() => {
    api<{ fields: CustomField[] }>('/custom-fields')
      .then((r) => setCustom(r.fields))
      .catch(() => setCustom([]));
  }, []);

  const query = normalizeSearch(q);
  const matches = (key: string, label: string) => !query || normalizeSearch(`${key} ${label}`).includes(query);

  return (
    <div className="max-w-5xl">
      <div className="mb-1 flex items-center gap-3">
        <Link to="/templates" className="text-blue-700 hover:underline">
          ← Шаблоны
        </Link>
      </div>
      <h1 className="mb-2 text-2xl font-semibold">Как подготовить шаблон</h1>
      <p className="mb-6 max-w-3xl text-slate-600">
        Шаблон — обычный договор фирмы в Word. Там, где меняются данные клиента или документа, вместо текста ставится
        переменная в фигурных скобках. Форма в Doxgener строится из переменных, найденных в файле, поэтому у каждого
        шаблона свой набор полей.
      </p>

      <section className="mb-8 grid gap-4 md:grid-cols-3">
        {[
          ['1. Разметьте договор', 'Замените данные на переменные: «ИНН 7701234560» → «ИНН {client_inn}». Ниже — готовые фразы и все переменные.'],
          ['2. Загрузите .docx', 'Система покажет знакомые переменные, новые переменные фирмы и ошибки разметки с фрагментом текста.'],
          ['3. Настройте поля', 'Подпишите новые поля, отметьте обязательные. Падежи, сумма прописью и даты считаются сами.'],
        ].map(([title, text]) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-1 font-medium">{title}</h2>
            <p className="text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </section>

      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-1 text-lg font-semibold">Примеры размеченных шаблонов</h2>
        <p className="mb-3 text-sm text-slate-600">Откройте в Word и посмотрите, как стоят переменные. Можно взять за основу.</p>
        <div className="flex flex-wrap gap-3">
          {[
            ['dogovor-ooo.docx', 'Договор с ООО'],
            ['dogovor-ip.docx', 'Договор с ИП'],
            ['dopsoglashenie.docx', 'Допсоглашение (ООО и ИП в одном)'],
          ].map(([file, title]) => (
            <a
              key={file}
              href={`/examples/${file}`}
              download
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-blue-700 hover:bg-slate-50"
            >
              ⬇ {title}
            </a>
          ))}
        </div>
      </section>

      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-lg font-semibold">Правила разметки</h2>
        <ul className="space-y-2 text-slate-700">
          <li>
            <code className="rounded bg-slate-100 px-1">{'{client_inn}'}</code> — значение. Имя: латинские строчные буквы,
            цифры и «_», без пробелов.
          </li>
          <li>
            <code className="rounded bg-slate-100 px-1">{'{#is_ip}…{/is_ip}'}</code> — текст только для ИП,{' '}
            <code className="rounded bg-slate-100 px-1">{'{^is_ip}…{/is_ip}'}</code> — только для ООО. Так один шаблон
            подходит обоим.
          </li>
          <li>
            Своя переменная фирмы — любое новое имя, лучше с приставкой <code className="rounded bg-slate-100 px-1">custom_</code>:{' '}
            <code className="rounded bg-slate-100 px-1">{'{custom_tariff}'}</code>. При загрузке система попросит подпись и
            тип, и переменная станет доступна во всех шаблонах фирмы.
          </li>
          <li>
            Падежи не нужно писать руками: <code className="rounded bg-slate-100 px-1">{'{client_signer_name_gen}'}</code>{' '}
            даст «Иванова Ивана Ивановича», <code className="rounded bg-slate-100 px-1">{'{client_signer_acting}'}</code> —
            «действующего» или «действующей» по отчеству.
          </li>
          <li>Если Word разбил переменную на куски форматирования — ничего страшного, система соберёт её обратно.</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">Готовые фразы</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {PHRASES.map((p) => (
            <div key={p.title} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-medium">{p.title}</h3>
                <CopyButton text={p.text} />
              </div>
              <p className="whitespace-pre-line font-mono text-sm leading-relaxed text-slate-700">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-4">
          <h2 className="text-lg font-semibold">Все переменные</h2>
          <input
            className={`${inputClass} max-w-xs`}
            placeholder="Поиск: инн, подписант, сумма…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {GROUPS.map((g) => {
          const vars = VARIABLES.filter((v) => v.group === g && matches(v.key, v.label));
          if (!vars.length) return null;
          return (
            <div key={g} className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <h3 className="bg-slate-50 px-4 py-2 font-medium">
                {GROUP_LABELS[g]}
                {g === 'exec' && <span className="ml-2 text-sm font-normal text-slate-500">берутся из настроек фирмы</span>}
                {g === 'computed' && <span className="ml-2 text-sm font-normal text-slate-500">считаются сами, в форме не показываются</span>}
              </h3>
              <table className="w-full text-left text-sm">
                <tbody>
                  {vars.map((v) => (
                    <tr key={v.key} className="border-t border-slate-100">
                      <td className="w-72 px-4 py-2 font-mono">{`{${v.key}}`}</td>
                      <td className="px-4 py-2">{v.label}</td>
                      <td className="px-4 py-2 text-slate-500">{v.example}</td>
                      <td className="w-28 px-4 py-2 text-right">
                        <CopyButton text={`{${v.key}}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
        {custom.some((f) => matches(f.key, f.label)) && (
          <div className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <h3 className="bg-slate-50 px-4 py-2 font-medium">Переменные вашей фирмы</h3>
            <table className="w-full text-left text-sm">
              <tbody>
                {custom
                  .filter((f) => matches(f.key, f.label))
                  .map((f) => (
                    <tr key={f.key} className="border-t border-slate-100">
                      <td className="w-72 px-4 py-2 font-mono">{`{${f.key}}`}</td>
                      <td className="px-4 py-2">{f.label}</td>
                      <td className="px-4 py-2 text-slate-500" />
                      <td className="w-28 px-4 py-2 text-right">
                        <CopyButton text={`{${f.key}}`} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
