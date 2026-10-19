import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, errorText } from '../../api';
import { useAuth } from '../../auth';
import { Alert, Badge, inputClass, PageHeader } from '../../ui';

type TemplateRow = {
  id: string;
  name: string;
  docKind: string;
  clientType: 'ooo' | 'ip' | 'any';
  currentVersion: { uploadedAt: string } | null;
  fieldCount: number;
  documentCount: number;
  _count: { versions: number };
};

export const CLIENT_TYPE_LABELS = { ooo: 'ООО', ip: 'ИП', any: 'ООО и ИП' } as const;

export const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

export const isDocx = (f: File) => /\.docx$/i.test(f.name);

// Миниатюра листа: строки текста и места полей — по ним шаблон узнаётся раньше, чем по названию.
export function PaperThumb({ kind, seed }: { kind: string; seed: string }) {
  const n = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rows = Array.from({ length: 7 }, (_, i) => 55 + ((n * (i + 3)) % 40));
  return (
    <div className="relative h-full w-full overflow-hidden rounded-t-[11px] bg-canvas px-8 pt-5">
      <div className="mx-auto h-full max-w-[220px] rounded-t-md border border-b-0 border-line bg-card px-4 pt-3.5 shadow-[0_2px_8px_rgb(var(--shadow)/0.06)] transition duration-300 group-hover:-translate-y-1">
        <div className="mx-auto mb-2.5 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-ink/70">{kind}</div>
        {rows.map((w, i) => (
          <div key={i} className="mb-[7px] flex h-[3px] gap-1">
            <span className="rounded-full bg-line" style={{ width: `${i === 2 || i === 5 ? w - 30 : w}%` }} />
            {(i === 2 || i === 5) && <span className="w-[22%] rounded-full bg-brand-200" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TemplatesPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [archived, setArchived] = useState(false);
  const [q, setQ] = useState('');
  const [templates, setTemplates] = useState<TemplateRow[] | null>(null);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    setTemplates(null);
    api<{ templates: TemplateRow[] }>(`/templates?archived=${archived}`)
      .then((r) => setTemplates(r.templates))
      .catch((e) => setError(errorText(e)));
  }, [archived]);

  const canEdit = me?.user.role !== 'staff';
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (templates ?? []).filter((t) => !s || `${t.name} ${t.docKind}`.toLowerCase().includes(s));
  }, [templates, q]);
  const docs = (templates ?? []).reduce((n, t) => n + t.documentCount, 0);

  // Файл можно бросить прямо на список — откроется разбор шаблона.
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (!isDocx(file)) return setError('Нужен файл Word в формате .docx');
    navigate('/templates/new', { state: { file } });
  };

  return (
    <div
      className="relative mx-auto max-w-6xl"
      onDragOver={(e) => {
        if (!canEdit || archived) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDrag(false)}
      onDrop={onDrop}
    >
      <PageHeader
        title="Шаблоны"
        subtitle={
          templates
            ? archived
              ? `${templates.length} в архиве`
              : `${templates.length} ${plural(templates.length, 'шаблон', 'шаблона', 'шаблонов')} · ${docs} ${plural(docs, 'документ выпущен', 'документа выпущено', 'документов выпущено')}`
            : ' '
        }
        actions={
          <>
            <Link to="/templates/guide" className="text-[15px] text-muted transition hover:text-ink">
              Как подготовить шаблон
            </Link>
            {canEdit && (
              <Link to="/templates/new" className="rounded-lg bg-brand-600 px-4 py-2 text-[15px] font-medium text-white shadow-sm transition hover:bg-brand-500">
                Загрузить шаблон
              </Link>
            )}
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5L17 17" />
          </svg>
          <input className={`${inputClass} pl-9`} placeholder="Название или вид документа" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
          {(
            [
              [false, 'Рабочие'],
              [true, 'Архив'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={label}
              onClick={() => setArchived(v)}
              className={`rounded-lg px-3.5 py-1.5 text-sm transition ${archived === v ? 'bg-brand-600 text-white' : 'text-muted hover:bg-card hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {templates && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t, i) => (
            <div
              key={t.id}
              style={{ animationDelay: `${i * 40}ms` }}
              onClick={() => navigate(`/templates/${t.id}`)}
              className="group relative flex cursor-pointer animate-[dx-rise_.35s_ease_both] flex-col rounded-xl border border-line bg-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_10px_30px_rgb(var(--shadow)/0.08)]"
            >
              <div className="h-32">
                <PaperThumb kind={t.docKind} seed={t.id} />
              </div>
              <div className="flex flex-1 flex-col border-t border-line p-4">
                <div className="flex items-start gap-2">
                  <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{t.name}</h2>
                  <Badge tone={t.clientType === 'ip' ? 'neutral' : 'brand'}>{CLIENT_TYPE_LABELS[t.clientType]}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {t.fieldCount} {plural(t.fieldCount, 'поле', 'поля', 'полей')} · {t.documentCount} {plural(t.documentCount, 'документ', 'документа', 'документов')}
                  {t._count.versions > 1 && ` · ${t._count.versions} ${plural(t._count.versions, 'версия', 'версии', 'версий')}`}
                </p>
                <div className="mt-auto flex items-center gap-3 pt-4 text-sm">
                  {!archived && (
                    <Link to={`/?template=${t.id}`} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap rounded-lg bg-brand-50 px-3 py-1.5 font-medium text-brand-700 transition hover:bg-brand-100">
                      Создать документ
                    </Link>
                  )}
                  <span className="ml-auto whitespace-nowrap text-xs text-faint">
                    {t.currentVersion && `от ${new Date(t.currentVersion.uploadedAt).toLocaleDateString('ru-RU')}`}
                  </span>
                </div>
              </div>
            </div>
          ))}

          {!archived && canEdit && !q && (
            <Link
              to="/templates/new"
              style={{ animationDelay: `${shown.length * 40}ms` }}
              className="flex min-h-[248px] animate-[dx-rise_.35s_ease_both] flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 text-center transition hover:border-brand-200 hover:bg-card"
            >
              <span className="text-[15px] font-medium">Новый шаблон</span>
              <span className="mt-1 text-sm text-muted">Перетащите сюда свой договор в Word (.docx) или нажмите, чтобы выбрать файл</span>
            </Link>
          )}
        </div>
      )}

      {templates && !shown.length && (archived || q || !canEdit) && (
        <p className="py-16 text-center text-muted">
          {q ? 'Ничего не нашлось — проверьте название' : archived ? 'Архив пуст. Сюда попадают шаблоны, которые больше не нужны, — документы по ним остаются в реестре.' : 'Шаблонов пока нет — их загружает владелец фирмы'}
        </p>
      )}

      {drag && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-brand-600/10 backdrop-blur-[2px]">
          <div className="rounded-2xl border-2 border-dashed border-brand-600 bg-card px-10 py-8 text-center shadow-xl">
            <div className="text-lg font-semibold">Отпустите файл</div>
            <div className="mt-1 text-sm text-muted">Разберём шаблон и покажем, что нашли</div>
          </div>
        </div>
      )}
    </div>
  );
}
