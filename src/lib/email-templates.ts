/** Ready-made announcements. Words in [Square Brackets] are blanks to fill before sending. */
export type EmailTemplate = { id: string; label: string; group: 'Office' | 'People' | 'Leave' | 'Greetings'; subject: string; body: string };

export const BLANK = /\[[A-Z][^\]\n]{0,40}\]/g;

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'office-closed', label: 'Office closed', group: 'Office',
    subject: 'Office closed on [Date] for [Occasion]',
    body: 'Hi {first_name},\n\nThe office will be closed on [Date] for [Occasion]. It is a paid holiday and will not be counted as leave.\n\nWe reopen on [Reopening date]. If you have anything urgent planned for that day, please let your manager know in advance.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'policy-update', label: 'Policy update', group: 'Office',
    subject: 'Update to our [Policy name] policy',
    body: 'Hi {first_name},\n\nWe have updated our [Policy name] policy, effective [Effective date].\n\nWhat is changing:\n- [Change 1]\n- [Change 2]\n\nNothing else changes. If you have questions, reply to this email and we will help.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'meeting', label: 'Team meeting', group: 'Office',
    subject: 'All-hands meeting on [Date]',
    body: 'Hi {first_name},\n\nWe are holding an all-hands meeting on [Date] at [Time] IST.\n\nWhere: [Meeting room or video link]\nAgenda: [Agenda]\n\nPlease keep the slot free. If you cannot attend, let your manager know.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'welcome', label: 'Welcome new joiner', group: 'People',
    subject: 'Please welcome [Name] to the team',
    body: 'Hi {first_name},\n\nPlease join us in welcoming [Name], who joins us as [Role] in the [Department] team from [Joining date].\n\n[One line about their background.]\n\nDo say hello and help them settle in.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'farewell', label: 'Farewell', group: 'People',
    subject: 'Farewell to [Name]',
    body: 'Hi {first_name},\n\n[Name] will be moving on from EditSimple, with [Last working day] as their last working day.\n\nThank you, [Name], for everything you have contributed. We wish you the very best.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'payroll', label: 'Salary credited', group: 'People',
    subject: 'Salary for [Month] has been credited',
    body: 'Hi {first_name},\n\nYour salary for [Month] has been credited to your registered bank account. Payslips will be shared by [Payslip date].\n\nIf anything looks wrong, reply to this email within 5 working days.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'year-end-leave', label: 'Plan your leave', group: 'Leave',
    subject: 'Plan your remaining leave for [Year]',
    body: 'Hi {first_name},\n\nA quick reminder to plan any leave you still have for [Year]. You can see your balance and apply under My leave in the HR portal.\n\nPlease apply at least [Notice days] days ahead so your team can plan cover.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'holiday-list', label: 'Holiday list out', group: 'Leave',
    subject: 'Holiday list for [Year] is out',
    body: 'Hi {first_name},\n\nThe holiday list for [Year] is now in the HR portal under Holidays. These days are not counted as leave.\n\nWe recommend checking it before you plan time off.\n\nRegards,\nHR, EditSimple',
  },
  {
    id: 'festival', label: 'Festival greetings', group: 'Greetings',
    subject: 'Happy [Festival] from EditSimple',
    body: 'Hi {first_name},\n\nWishing you and your family a very happy [Festival]. Thank you for all your hard work.\n\nEnjoy the celebrations!\n\nWarm wishes,\nTeam EditSimple',
  },
  {
    id: 'new-year', label: 'New Year', group: 'Greetings',
    subject: 'Happy New Year, {first_name}!',
    body: 'Hi {first_name},\n\nThank you for everything you brought to EditSimple this year. Here is to a healthy, happy and successful [Year].\n\nHappy New Year!\n\nWarm wishes,\nTeam EditSimple',
  },
];
