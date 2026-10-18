export type InspectResult = {
  known: { key: string; label: string; group: string; source: 'system' | 'custom' }[];
  new: { key: string }[];
  errors: { code: string; message: string; fragment: string; tag?: string }[];
};

// Результат разбора шаблона: ошибки, знакомые и новые переменные.
export function InspectView({ result }: { result: InspectResult }) {
  return (
    <div className="mb-6 space-y-4">
      {result.errors.length > 0 && (
        <div className="rounded-xl border border-danger/30 bg-danger-bg p-4">
          <h3 className="mb-2 font-medium text-danger">Ошибки разметки — шаблон нельзя сохранить</h3>
          <ul className="space-y-2">
            {result.errors.map((e, i) => (
              <li key={i} className="text-sm">
                <div className="text-danger">{e.message}</div>
                {e.fragment && (
                  <code className="mt-1 block rounded bg-card px-2 py-1 text-muted">{e.fragment}</code>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.known.length > 0 && (
        <div>
          <h3 className="mb-2 font-medium">Знакомые переменные ({result.known.length})</h3>
          <div className="flex flex-wrap gap-2">
            {result.known.map((t) => (
              <span key={t.key} className="rounded-lg border border-line bg-card px-2 py-1 text-sm" title={t.key}>
                {t.label} <span className="text-faint">· {t.group}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
