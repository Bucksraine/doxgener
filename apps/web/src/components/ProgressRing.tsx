// Кольцо заполнения формы: чернильно-синее, без оранжевых плашек.
export function ProgressRing({ done, total, size = 44 }: { done: number; total: number; size?: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const part = total ? done / total : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" aria-label={`Заполнено ${done} из ${total}`}>
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--line)" strokeWidth="3.5" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke={part >= 1 ? 'var(--ok)' : 'var(--brand-600)'}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - part)}
        transform="rotate(-90 22 22)"
        style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s' }}
      />
      {part >= 1 ? (
        <path d="M15 22.5l4.5 4.5L29 17.5" fill="none" stroke="var(--ok)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <text x="22" y="26" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--ink)">
          {Math.round(part * 100)}%
        </text>
      )}
    </svg>
  );
}
