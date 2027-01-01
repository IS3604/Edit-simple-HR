import { Words } from '@/components/motion';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  facts,
}: {
  eyebrow?: React.ReactNode;
  /** Quiet key numbers under the title: [value, label, tone?] */
  facts?: { value: React.ReactNode; label: string; tone?: 'default' | 'warn' | 'bad' | 'good' }[];
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5 flex items-center gap-2 text-xs font-medium text-ink-500">{eyebrow}</p>}
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink"><Words text={title} /></h1>
        {description && <p className="mt-1 max-w-2xl text-[13px] text-ink-500">{description}</p>}
        {facts && facts.length > 0 && (
          <dl className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
            {facts.map((f, i) => (
              <div key={f.label} className="flex items-baseline gap-1.5">
                {i > 0 && <span aria-hidden className="-ml-2 mr-0.5 h-3.5 w-px self-center bg-line" />}
                <dd className={`num font-semibold ${f.tone === 'warn' ? 'text-amber-700' : f.tone === 'bad' ? 'text-red-600' : f.tone === 'good' ? 'text-emerald-700' : 'text-ink'}`}>{f.value}</dd>
                <dt className="text-ink-500">{f.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
