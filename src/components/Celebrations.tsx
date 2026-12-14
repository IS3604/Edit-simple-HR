import { Cake, PartyPopper } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Card, CardHeader } from '@/components/ui/Card';
import { PersonCell } from '@/components/ui/Avatar';
import { formatDayMonth } from '@/lib/format';

type Row = { employee_id: string; full_name: string; department: string; kind: 'birthday' | 'anniversary'; on_date: string; years: number | null };

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

/** Birthdays & work anniversaries in the next 14 days (day + month only, never the birth year). */
export async function Celebrations({ today, linkPeople = false }: { today: string; linkPeople?: boolean }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('upcoming_celebrations', { p_days: 14 });
  const rows = (data ?? []) as Row[];
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const when = (d: string) => (d === today ? 'Today' : d === tomorrow ? 'Tomorrow' : formatDayMonth(d));

  return (
    <Card className="overflow-hidden">
      <CardHeader title="Birthdays & anniversaries" description="Next 14 days" />
      {rows.length === 0 ? (
        <p className="px-5 py-4 text-sm text-ink-500">Nothing coming up.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.slice(0, 8).map((r) => {
            const isToday = r.on_date === today;
            const label = r.kind === 'birthday' ? 'Birthday' : `${ordinal(r.years ?? 1)} work anniversary`;
            const Icon = r.kind === 'birthday' ? Cake : PartyPopper;
            return (
              <li key={r.employee_id + r.kind} className={`flex items-center justify-between gap-3 px-5 py-2.5 ${isToday ? 'bg-brand-50/60' : ''}`}>
                <PersonCell name={r.full_name} sub={label} href={linkPeople ? `/employees/${r.employee_id}` : undefined} />
                <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${isToday ? 'font-semibold text-brand-700' : 'text-ink-500'}`}>
                  <Icon className="h-3.5 w-3.5" aria-hidden />{when(r.on_date)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
