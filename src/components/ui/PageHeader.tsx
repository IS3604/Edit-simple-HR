import { Words } from '@/components/motion';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  eyebrow?: React.ReactNode;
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
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
