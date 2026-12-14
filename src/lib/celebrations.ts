/** Today's birthdays / work anniversaries (pure — shared by the cron job and tests). */
export type Emp = { id: string; full_name: string; email: string; profile_id: string | null; date_of_birth: string | null; joining_date: string };
export type Hit = { emp: Emp; kind: 'birthday' | 'anniversary'; years: number };

const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
/** Does the stored date fall on `today` this year? 29 Feb → 28 Feb in non-leap years. */
export function fallsOn(src: string, today: string) {
  const [y, m, d] = today.split('-').map(Number);
  let [, sm, sd] = src.split('-').map(Number);
  if (sm === 2 && sd === 29 && !isLeap(y)) sd = 28;
  return sm === m && sd === d;
}
export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
export const first = (n: string) => n.split(' ')[0] || n;

export function findToday(emps: Emp[], today: string): Hit[] {
  const year = Number(today.slice(0, 4));
  const hits: Hit[] = [];
  for (const e of emps) {
    if (e.date_of_birth && fallsOn(e.date_of_birth, today)) hits.push({ emp: e, kind: 'birthday', years: 0 });
    const yrs = year - Number(e.joining_date.slice(0, 4));
    if (yrs >= 1 && fallsOn(e.joining_date, today)) hits.push({ emp: e, kind: 'anniversary', years: yrs });
  }
  return hits;
}

