import type { CSSProperties } from 'react';
import type { TeamDay } from '@/components/TeamWeekStrip';

/**
 * Next 7 days as a small bar chart: people on leave (orange) and working from home
 * (grey) per day, with weekends and holidays marked. Bars grow in on load.
 */
export function AvailabilityChart({ days, today, headcount }: { days: TeamDay[]; today: string; headcount: number }) {
  const peak = Math.max(4, ...days.map((d) => d.away + d.wfh));
  return (
    <div>
      <div className="grid grid-cols-7 gap-2 sm:gap-3" role="list" aria-label="Team availability, next 7 days">
        {days.map((d, k) => {
          const date = new Date(`${d.date}T00:00:00Z`);
          const dow = date.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
          const isToday = d.date === today;
          const off = d.weekend || !!d.holiday;
          const total = d.away + d.wfh;
          const inOffice = Math.max(0, headcount - total);
          const label = off
            ? `${dow} ${date.getUTCDate()}: ${d.holiday ?? 'weekend'}`
            : `${dow} ${date.getUTCDate()}: ${d.away} on leave, ${d.wfh} working from home, ${inOffice} in the office`;
          return (
            <div key={d.date} role="listitem" aria-label={label} className="min-w-0">
              <div className={`relative flex h-32 flex-col justify-end overflow-hidden rounded-md ${off
                ? d.holiday ? 'bg-amber-50' : 'bg-[repeating-linear-gradient(135deg,#F7F6F5_0,#F7F6F5_5px,#EFEDEA_5px,#EFEDEA_6px)]'
                : 'bg-[#F7F6F5]'}`}>
                {off ? (
                  <span className={`absolute inset-x-1 top-2 truncate text-center text-2xs font-medium ${d.holiday ? 'text-amber-800' : 'text-ink-500'}`}>
                    {d.holiday ?? 'Weekend'}
                  </span>
                ) : (
                  <>
                    <span className={`num absolute inset-x-0 top-2 text-center text-xs ${total ? 'font-semibold text-ink' : 'text-ink-500'}`}>{total || 'All in'}</span>
                    <div className="bar-grow mx-auto flex w-[56%] max-w-8 flex-col overflow-hidden rounded-t-[4px]" style={{ '--k': k } as CSSProperties}>
                      <div className="bg-ink-300" style={{ height: `${(d.wfh / peak) * 96}px` }} />
                      <div className="bg-brand" style={{ height: `${(d.away / peak) * 96}px` }} />
                    </div>
                  </>
                )}
              </div>
              <p className={`mt-2 text-center text-2xs uppercase tracking-[0.06em] ${isToday ? 'font-semibold text-ink' : 'text-ink-500'}`}>{isToday ? 'Today' : dow}</p>
              <p className={`num text-center text-sm ${isToday ? 'font-semibold text-ink' : off ? 'text-ink-500' : 'text-ink-700'}`}>{date.getUTCDate()}</p>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5"><span className="dot bg-brand" />On leave</span>
        <span className="inline-flex items-center gap-1.5"><span className="dot bg-ink-300" />Working from home</span>
        <span className="ml-auto">{headcount} in the office team</span>
      </div>
    </div>
  );
}
