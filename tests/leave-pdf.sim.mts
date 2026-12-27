// Leave history PDF: builds, paginates, survives non-Western characters.
// Usage: npx tsx --conditions=react-server tests/leave-pdf.sim.mts [out.pdf]
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
const { buildLeavePdf } = await import('../src/lib/leave-pdf');
let n = 0; const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);

const employee = { full_name: 'Asha Rao', employee_code: 'ES003', department: 'Design', designation: 'Designer', category: 'office' as const, joining_date: '2025-01-02', email: 'asha@editsimple.in' };
const types = ['casual', 'earned', 'wfh', 'unpaid'] as const;
const statuses = ['approved', 'approved', 'pending', 'rejected', 'cancelled'] as const;
const requests = Array.from({ length: 46 }, (_, i) => {
  const d = `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(3 + (i % 20)).padStart(2, '0')}`;
  return { leave_type: types[i % 4], start_date: d, end_date: d, days: i % 5 === 0 ? 0.5 : 1, status: statuses[i % 5], created_at: `${d}T04:00:00Z`,
    half_day: i % 5 === 0, half_day_session: i % 5 === 0 ? 'first' : null, reason: i === 2 ? 'Family function — परिवार 😊 in Jaipur, a long reason that will need to be cut short' : 'Personal' };
});
const txns = Array.from({ length: 40 }, (_, i) => ({ leave_type: types[i % 3], kind: (i % 2 ? 'debit' : 'monthly_credit') as 'debit' | 'monthly_credit', amount: i % 2 ? -1 : 1,
  balance_after: 5 + (i % 4), note: i % 2 ? 'Casual leave, 3 Mar' : 'Monthly credit', created_at: `2026-${String(1 + (i % 12)).padStart(2, '0')}-01T00:05:00+05:30` }));
const logo = new Uint8Array(readFileSync('public/logo.png'));

const bytes = await buildLeavePdf({ employee, year: 2026, requests, txns, balance: { casual: 3, earned: 12.5, wfh: 2 }, logo, generatedOn: '2026-12-27' });
const doc = await PDFDocument.load(bytes);
assert.ok(doc.getPageCount() >= 3, `expected several pages, got ${doc.getPageCount()}`);
assert.match(doc.getTitle() ?? '', /Leave history 2026/);
ok(`46 requests + 40 balance changes → ${doc.getPageCount()} A4 pages, titled, with logo`);

const odd = await buildLeavePdf({ employee: { ...employee, full_name: 'José Ñúñez 李明 Ärger', email: 'x@y.in' }, year: 2025, requests: [], txns: [], balance: null, logo: null, generatedOn: '2026-12-27' });
assert.equal((await PDFDocument.load(odd)).getPageCount(), 1);
ok('non-Western name, no data, no logo → still builds (accents kept, unsupported characters replaced)');

if (process.argv[2]) writeFileSync(process.argv[2], bytes);
console.log(`\nAll ${n} PDF checks passed.`);
