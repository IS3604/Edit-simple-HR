type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'muted' | 'info';

const tones: Record<Tone, string> = {
  neutral: 'bg-zinc-100 text-ink-600',
  brand: 'bg-[#FFF1EA] text-[#9A3412]',
  success: 'bg-[#ECFDF3] text-[#166534]',
  warning: 'bg-[#FEF9C3] text-[#854D0E]',
  danger: 'bg-[#FEF2F2] text-[#991B1B]',
  muted: 'bg-zinc-100 text-ink-500',
  info: 'bg-[#EEF2FF] text-[#1E40AF]',
};

export function Badge({ tone = 'neutral', dot = false, children }: { tone?: Tone; dot?: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />}
      {children}
    </span>
  );
}
