/**
 * Years someone has leave history for, newest first: the year they joined up to this year,
 * plus next year once they have leave booked in it.
 */
export function historyYears(joiningDate: string | null | undefined, today: string, bookedNextYear = false) {
  const now = Number(today.slice(0, 4));
  const from = Math.min(now, Math.max(2020, Number((joiningDate ?? today).slice(0, 4)) || now));
  const years = Array.from({ length: now - from + 1 }, (_, i) => now - i);
  return bookedNextYear ? [now + 1, ...years] : years;
}

/** First day of next year (IST), for checking whether anything is booked in it. */
export const nextYearStart = (today: string) => `${Number(today.slice(0, 4)) + 1}-01-01`;
