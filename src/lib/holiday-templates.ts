/**
 * Central Government gazetted holidays (Delhi / New Delhi), per DoPT orders.
 * `moon` marks dates that depend on moon sighting and may shift by a day.
 */
export type TemplateHoliday = { date: string; name: string; moon?: boolean };

export const HOLIDAY_TEMPLATES: Record<number, TemplateHoliday[]> = {
  2026: [
    { date: '2026-01-26', name: 'Republic Day' },
    { date: '2026-03-04', name: 'Holi' },
    { date: '2026-03-21', name: 'Id-ul-Fitr', moon: true },
    { date: '2026-03-26', name: 'Ram Navami' },
    { date: '2026-03-31', name: 'Mahavir Jayanti' },
    { date: '2026-04-03', name: 'Good Friday' },
    { date: '2026-05-01', name: 'Buddha Purnima' },
    { date: '2026-05-27', name: 'Id-ul-Zuha (Bakrid)', moon: true },
    { date: '2026-06-26', name: 'Muharram', moon: true },
    { date: '2026-08-15', name: 'Independence Day' },
    { date: '2026-08-26', name: 'Milad-un-Nabi', moon: true },
    { date: '2026-09-04', name: 'Janmashtami' },
    { date: '2026-10-02', name: 'Gandhi Jayanti' },
    { date: '2026-10-20', name: 'Dussehra' },
    { date: '2026-11-08', name: 'Diwali' },
    { date: '2026-11-24', name: "Guru Nanak's Birthday" },
    { date: '2026-12-25', name: 'Christmas' },
  ],
  2027: [
    { date: '2027-01-26', name: 'Republic Day' },
    { date: '2027-03-10', name: 'Id-ul-Fitr', moon: true },
    { date: '2027-03-23', name: 'Holi' },
    { date: '2027-03-26', name: 'Good Friday' },
    { date: '2027-04-15', name: 'Ram Navami' },
    { date: '2027-04-19', name: 'Mahavir Jayanti' },
    { date: '2027-05-17', name: 'Id-ul-Zuha (Bakrid)', moon: true },
    { date: '2027-05-20', name: 'Buddha Purnima' },
    { date: '2027-06-16', name: 'Muharram', moon: true },
    { date: '2027-08-15', name: 'Independence Day & Milad-un-Nabi' },
    { date: '2027-08-25', name: 'Janmashtami' },
    { date: '2027-10-02', name: 'Gandhi Jayanti' },
    { date: '2027-10-09', name: 'Dussehra' },
    { date: '2027-10-29', name: 'Diwali' },
    { date: '2027-11-14', name: "Guru Nanak's Birthday" },
    { date: '2027-12-25', name: 'Christmas' },
  ],
};

/** The three national holidays every year has, for years without a full list. */
export function holidayTemplate(year: number): { list: TemplateHoliday[]; full: boolean } {
  const full = HOLIDAY_TEMPLATES[year];
  if (full) return { list: full, full: true };
  return {
    full: false,
    list: [
      { date: `${year}-01-26`, name: 'Republic Day' },
      { date: `${year}-08-15`, name: 'Independence Day' },
      { date: `${year}-10-02`, name: 'Gandhi Jayanti' },
      { date: `${year}-12-25`, name: 'Christmas' },
    ],
  };
}
