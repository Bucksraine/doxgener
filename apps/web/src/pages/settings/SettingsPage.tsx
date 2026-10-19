import { useSearchParams } from 'react-router';
import { PageHeader } from '../../ui';
import { NumberingTab } from './NumberingTab';
import { RequisitesTab } from './RequisitesTab';
import { UsersTab } from './UsersTab';

const TABS = [
  { id: 'requisites', label: 'Реквизиты фирмы' },
  { id: 'numbering', label: 'Нумерация' },
  { id: 'users', label: 'Сотрудники' },
] as const;

// F-2 и F-3: настройки фирмы. Вкладка — в адресе (?tab=), чтобы ссылкой можно было открыть нужную.
export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'requisites';

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Настройки" subtitle="Данные вашей фирмы подставляются во все документы" />
      <div className="mb-6 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setParams({ tab: t.id })}
            className={`-mb-px border-b-2 px-3 py-2 text-[15px] font-medium transition ${
              tab === t.id ? 'border-brand-600 text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'requisites' && <RequisitesTab />}
      {tab === 'numbering' && <NumberingTab />}
      {tab === 'users' && <UsersTab />}
    </div>
  );
}
