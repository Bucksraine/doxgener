import { useAuth } from '../auth';

export function HomePage() {
  const { me } = useAuth();
  return (
    <div>
      <h1 className="mb-2 text-2xl font-semibold">Здравствуйте, {me?.user.name}</h1>
      <p className="text-slate-600">
        {me?.organization
          ? 'Экран «Новый документ» появится на следующем этапе.'
          : 'У суперадмина нет организации: данные фирм открываются только через «вход от имени».'}
      </p>
    </div>
  );
}
