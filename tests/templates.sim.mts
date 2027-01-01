// Holiday + email templates and leave-history years.
// Usage: npx tsx tests/templates.sim.mts
import assert from 'node:assert/strict';
import { HOLIDAY_TEMPLATES, holidayTemplate } from '../src/lib/holiday-templates';
import { BLANK, EMAIL_TEMPLATES } from '../src/lib/email-templates';
import { historyYears } from '../src/lib/history-years';
import { missingDetails, normalisePrompt } from '../src/lib/profile-prompt';
let n = 0; const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);
const dow = (iso: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${iso}T00:00:00Z`).getUTCDay()];

// Weekdays as printed in the DoPT orders — catches a mistyped date.
const expect: Record<string, string> = {
  '2026-01-26': 'Mon', '2026-03-04': 'Wed', '2026-03-21': 'Sat', '2026-03-26': 'Thu', '2026-03-31': 'Tue', '2026-04-03': 'Fri',
  '2026-05-01': 'Fri', '2026-05-27': 'Wed', '2026-06-26': 'Fri', '2026-08-15': 'Sat', '2026-08-26': 'Wed', '2026-09-04': 'Fri',
  '2026-10-02': 'Fri', '2026-10-20': 'Tue', '2026-11-08': 'Sun', '2026-11-24': 'Tue', '2026-12-25': 'Fri',
  '2027-01-26': 'Tue', '2027-03-10': 'Wed', '2027-03-23': 'Tue', '2027-03-26': 'Fri', '2027-04-15': 'Thu', '2027-04-19': 'Mon',
  '2027-05-17': 'Mon', '2027-05-20': 'Thu', '2027-06-16': 'Wed', '2027-08-15': 'Sun', '2027-08-25': 'Wed', '2027-10-02': 'Sat',
  '2027-10-09': 'Sat', '2027-10-29': 'Fri', '2027-11-14': 'Sun', '2027-12-25': 'Sat',
};
for (const [y, list] of Object.entries(HOLIDAY_TEMPLATES)) {
  const dates = list.map((h) => h.date);
  assert.equal(new Set(dates).size, dates.length, `${y}: duplicate date`);
  assert.deepEqual([...dates].sort(), dates, `${y}: not in date order`);
  for (const h of list) {
    assert.ok(h.date.startsWith(y), `${h.date} in ${y}`);
    assert.equal(dow(h.date), expect[h.date], `${h.name} ${h.date}`);
    assert.ok(h.name.length <= 80);
  }
}
ok('2026 (17) & 2027 (16 dates, 17 holidays) match the DoPT weekdays, no duplicates');
assert.equal(HOLIDAY_TEMPLATES[2026].length, 17); assert.equal(HOLIDAY_TEMPLATES[2027].length, 16);
const f = holidayTemplate(2031); assert.equal(f.full, false); assert.ok(f.list.every((h) => h.date.startsWith('2031')));
ok('other years fall back to fixed national holidays');

for (const t of EMAIL_TEMPLATES) {
  assert.ok(t.subject.length <= 150 && t.body.length <= 20000, t.id);
  assert.ok(t.body.includes('{first_name}'), `${t.id} greets by name`);
  assert.ok([...`${t.subject}\n${t.body}`.matchAll(BLANK)].length >= 1 || t.id === 'new-year', `${t.id} has blanks`);
}
assert.equal(new Set(EMAIL_TEMPLATES.map((t) => t.id)).size, EMAIL_TEMPLATES.length);
assert.equal([...'Hi {first_name}, see [Date] and [Occasion]'.matchAll(BLANK)].length, 2);
assert.equal([...'Plain text [ok] and a [link](/x) stays'.matchAll(BLANK)].length, 0);
ok(`${EMAIL_TEMPLATES.length} email templates valid; blanks detected, normal brackets ignored`);

assert.deepEqual(historyYears('2025-01-02', '2026-12-27'), [2026, 2025]);
assert.deepEqual(historyYears('2026-06-01', '2026-12-27'), [2026]);
assert.deepEqual(historyYears('2026-06-01', '2026-12-27', true), [2027, 2026]);
assert.deepEqual(historyYears('2012-03-01', '2026-12-27').at(-1), 2020);
assert.deepEqual(historyYears('2027-02-01', '2026-12-27'), [2026]);
ok('history years: from joining to now, next year only when booked');
const all = ['date_of_birth', 'phone', 'emergency'] as const;
assert.deepEqual(missingDetails({ phone: '', date_of_birth: null, emergency_name: '', emergency_phone: '' }, [...all]), [...all]);
assert.deepEqual(missingDetails({ phone: ' +91 9 ', date_of_birth: '1990-01-01', emergency_name: 'A', emergency_phone: '' }, [...all]), ['emergency']);
assert.deepEqual(missingDetails({ phone: '', date_of_birth: null, emergency_name: '', emergency_phone: '' }, ['date_of_birth']), ['date_of_birth']);
assert.deepEqual(normalisePrompt(null), { enabled: true, roles: ['employee', 'admin'], fields: [...all] });
assert.deepEqual(normalisePrompt({ enabled: false, roles: ['ceo', 'admin'], fields: ['phone', 'x'] }), { enabled: false, roles: ['admin'], fields: ['phone'] });
ok('profile reminder: missing details per chosen fields; bad settings cleaned up');
console.log(`\n${n} checks passed`);
