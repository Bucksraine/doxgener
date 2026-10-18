import { ProgressRing } from '../../components/ProgressRing';

export type GroupState = { g: string; done: number; total: number };

// Ярлыки групп над формой: сколько заполнено, клик — к группе, текущая подсвечена.
export function GroupTabs({
  groups,
  active,
  onJump,
  done,
  total,
}: {
  groups: GroupState[];
  active: string | null;
  onJump: (g: string) => void;
  done: number;
  total: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <div title={`Обязательные поля: ${done} из ${total}`}>
        <ProgressRing done={done} total={total} size={36} />
      </div>
      <nav className="-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {groups.map((x) => {
          const full = x.done === x.total;
          return (
            <button
              key={x.g}
              onClick={() => onJump(x.g)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition ${
                active === x.g ? 'bg-card font-medium text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
              }`}
            >
              {x.g}
              {full ? (
                <svg className="text-ok" width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 10.5l3.2 3.2L15 7" />
                </svg>
              ) : (
                <span className="text-xs tabular-nums text-faint">
                  {x.done}/{x.total}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
