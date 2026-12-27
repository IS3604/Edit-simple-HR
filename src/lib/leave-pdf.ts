import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { CATEGORY_LABEL, LEAVE_LABEL, STATUS_LABEL, TXN_LABEL, type EmployeeCategory, type LeaveType, type RequestStatus, type TxnKind } from '@/lib/types';

export type PdfEmployee = { full_name: string; employee_code: string; department: string; designation: string; category: EmployeeCategory; joining_date: string; email: string };
export type PdfRequest = { leave_type: LeaveType; start_date: string; end_date: string; days: number; status: RequestStatus; created_at: string; half_day: boolean; half_day_session: string | null; reason: string };
export type PdfTxn = { leave_type: LeaveType; kind: TxnKind; amount: number; balance_after: number; note: string | null; created_at: string };
export type PdfBalance = { casual: number; earned: number; wfh: number } | null;

const INK = rgb(0.129, 0.106, 0.09);       // #211B17
const MUTED = rgb(0.43, 0.41, 0.4);        // #6E6965
const LINE = rgb(0.914, 0.902, 0.89);      // #E9E6E3
const SUBTLE = rgb(0.98, 0.976, 0.973);    // #FAF9F8
const BRAND = rgb(0.933, 0.416, 0.247);    // #EE6A3F
const GREEN = rgb(0.086, 0.396, 0.204);
const RED = rgb(0.6, 0.106, 0.106);

const W = 595.28, H = 841.89, M = 42; // A4 portrait, margins
const fmt = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const short = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const n = (v: number) => (Number.isInteger(Number(v)) ? String(Number(v)) : Number(v).toFixed(1));
const istDate = (ts: string) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Leave history for one employee and one year, as an A4 PDF. */
export async function buildLeavePdf(opts: {
  employee: PdfEmployee; year: number; requests: PdfRequest[]; txns: PdfTxn[]; balance: PdfBalance; logo?: Uint8Array | null; generatedOn: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Leave history ${opts.year} — ${opts.employee.full_name}`);
  doc.setAuthor('EditSimple HR');
  doc.setCreator('EditSimple HR');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  try { if (opts.logo) logo = await doc.embedPng(opts.logo); } catch { logo = null; }

  // Standard PDF fonts only cover Western characters: replace anything else so the file always builds.
  const safeCache = new Map<string, boolean>();
  const safe = (s: string, f: PDFFont = font) => [...String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')].map((ch) => {
    if (ch === '₹') return 'Rs ';
    if (!safeCache.has(ch)) { try { f.widthOfTextAtSize(ch, 10); safeCache.set(ch, true); } catch { safeCache.set(ch, false); } }
    return safeCache.get(ch) ? ch : '';
  }).join('').replace(/\s{2,}/g, ' ').trim() || (String(s ?? '').trim() ? '—' : '');
  const fit = (s: string, f: PDFFont, size: number, max: number) => {
    let t = safe(s, f);
    if (f.widthOfTextAtSize(t, size) <= max) return t;
    while (t.length > 1 && f.widthOfTextAtSize(`${t}…`, size) > max) t = t.slice(0, -1);
    return `${t}…`;
  };

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;
  const text = (s: string, x: number, yy: number, size = 9, f: PDFFont = font, color = INK) => page.drawText(safe(s, f), { x, y: yy, size, font: f, color });
  const right = (s: string, xr: number, yy: number, size = 9, f: PDFFont = font, color = INK) => {
    const t = safe(s, f); page.drawText(t, { x: xr - f.widthOfTextAtSize(t, size), y: yy, size, font: f, color });
  };
  const newPage = () => {
    page = doc.addPage([W, H]); pages.push(page); y = H - M;
    if (pages.length > 1) {
      text(`${opts.employee.full_name} · Leave history ${opts.year}`, M, y - 4, 8, font, MUTED);
      y -= 22;
    }
  };

  // ---- Page 1 header
  newPage();
  if (logo) {
    const lw = 64, lh = (logo.height / logo.width) * lw;
    page.drawImage(logo, { x: M, y: y - lh + 4, width: lw, height: lh });
  } else {
    text('EDIT', M, y - 14, 14, bold, BRAND); text('SIMPLE', M + bold.widthOfTextAtSize('EDIT ', 14), y - 14, 14, bold);
  }
  right('Leave history', W - M, y - 8, 18, bold);
  right(`January – December ${opts.year}`, W - M, y - 24, 9, font, MUTED);
  y -= 58;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: LINE });
  y -= 22;

  // ---- Employee block
  const e = opts.employee;
  text(e.full_name, M, y, 14, bold);
  y -= 15;
  text([e.designation, e.department].filter(Boolean).join(' · ') || '—', M, y, 9, font, MUTED);
  const facts: [string, string][] = [
    ['Employee code', e.employee_code], ['Category', CATEGORY_LABEL[e.category] ?? e.category],
    ['Joined', fmt(e.joining_date)], ['Email', e.email],
  ];
  y -= 22;
  const colW = (W - 2 * M) / 4;
  facts.forEach(([k, v], i) => {
    text(k, M + i * colW, y, 7.5, font, MUTED);
    page.drawText(fit(v, font, 9, colW - 8), { x: M + i * colW, y: y - 12, size: 9, font, color: INK });
  });
  y -= 36;

  // ---- Summary tiles
  const approved = opts.requests.filter((r) => r.status === 'approved');
  const taken = (t: LeaveType) => approved.filter((r) => r.leave_type === t).reduce((s, r) => s + Number(r.days), 0);
  const tiles: [string, string, string][] = [
    ['Casual leave', opts.balance ? `${n(opts.balance.casual)} left` : '—', `${n(taken('casual'))} taken in ${opts.year}`],
    ['Earned leave', opts.balance ? `${n(opts.balance.earned)} left` : '—', `${n(taken('earned'))} taken in ${opts.year}`],
    ['WFH', opts.balance ? `${n(opts.balance.wfh)} left` : '—', `${n(taken('wfh'))} used in ${opts.year}`],
    ['Unpaid leave', `${n(taken('unpaid'))} days`, 'salary deducted per day'],
  ];
  const tw = (W - 2 * M - 3 * 8) / 4, th = 54;
  tiles.forEach(([label, big, sub], i) => {
    const x = M + i * (tw + 8);
    page.drawRectangle({ x, y: y - th, width: tw, height: th, color: SUBTLE, borderColor: LINE, borderWidth: 0.8 });
    text(label, x + 10, y - 15, 7.5, font, MUTED);
    text(big, x + 10, y - 32, 13, bold);
    page.drawText(fit(sub, font, 7.5, tw - 20), { x: x + 10, y: y - 45, size: 7.5, font, color: MUTED });
  });
  y -= th + 10;
  text(`Balances as on ${fmt(opts.generatedOn)}.`, M, y, 7.5, font, MUTED);
  y -= 26;

  // ---- Tables
  type Col = { label: string; w: number; align?: 'right' };
  const table = (title: string, cols: Col[], rows: { cells: string[]; color?: (i: number) => ReturnType<typeof rgb> | undefined }[], empty: string) => {
    const head = () => {
      page.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 18, color: SUBTLE });
      let x = M + 8;
      cols.forEach((c) => { c.align === 'right' ? right(c.label, x + c.w - 8, y - 12, 7.5, bold, MUTED) : text(c.label, x, y - 12, 7.5, bold, MUTED); x += c.w; });
      y -= 18;
    };
    if (y < M + 90) newPage();
    text(title, M, y, 11, bold);
    y -= 12;
    head();
    if (rows.length === 0) {
      y -= 18; text(empty, M + 8, y, 9, font, MUTED); y -= 14; return;
    }
    rows.forEach((r) => {
      if (y < M + 30) { newPage(); head(); }
      y -= 17;
      let x = M + 8;
      r.cells.forEach((c, i) => {
        const col = cols[i]; const color = r.color?.(i) ?? INK;
        const t = fit(c, font, 8.5, col.w - 10);
        if (col.align === 'right') page.drawText(t, { x: x + col.w - 8 - font.widthOfTextAtSize(t, 8.5), y, size: 8.5, font, color });
        else page.drawText(t, { x, y, size: 8.5, font, color });
        x += col.w;
      });
      page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 0.5, color: LINE });
    });
    y -= 26;
  };

  const full = W - 2 * M;
  table('Requests', [
    { label: 'Applied', w: full * 0.13 }, { label: 'Type', w: full * 0.16 }, { label: 'Dates', w: full * 0.22 },
    { label: 'Days', w: full * 0.08, align: 'right' }, { label: 'Status', w: full * 0.13 }, { label: 'Reason', w: full * 0.28 },
  ], opts.requests.map((r) => ({
    cells: [
      short(istDate(r.created_at)), LEAVE_LABEL[r.leave_type] ?? r.leave_type,
      r.start_date === r.end_date ? `${fmt(r.start_date)}${r.half_day ? ` (${r.half_day_session === 'first' ? 'first' : 'second'} half)` : ''}` : `${short(r.start_date)} – ${fmt(r.end_date)}`,
      n(r.days), STATUS_LABEL[r.status] ?? r.status, r.reason || '—',
    ],
    color: (i) => (i === 4 ? (r.status === 'approved' ? GREEN : r.status === 'rejected' ? RED : MUTED) : undefined),
  })), `No requests in ${opts.year}.`);

  table('Balance changes', [
    { label: 'Date', w: full * 0.14 }, { label: 'Type', w: full * 0.16 }, { label: 'What happened', w: full * 0.44 },
    { label: 'Change', w: full * 0.12, align: 'right' }, { label: 'Balance', w: full * 0.14, align: 'right' },
  ], opts.txns.map((t) => ({
    cells: [short(istDate(t.created_at)), LEAVE_LABEL[t.leave_type] ?? t.leave_type, [TXN_LABEL[t.kind] ?? t.kind, t.note].filter(Boolean).join(' · '),
      `${Number(t.amount) > 0 ? '+' : ''}${n(t.amount)}`, n(t.balance_after)],
    color: (i) => (i === 3 ? (Number(t.amount) > 0 ? GREEN : Number(t.amount) < 0 ? RED : undefined) : undefined),
  })), `No balance changes in ${opts.year}.`);

  // ---- Footer on every page
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 8 }, end: { x: W - M, y: M - 8 }, thickness: 0.5, color: LINE });
    p.drawText(safe(`Generated from EditSimple HR on ${fmt(opts.generatedOn)}`), { x: M, y: M - 22, size: 7.5, font, color: MUTED });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, { x: W - M - font.widthOfTextAtSize(label, 7.5), y: M - 22, size: 7.5, font, color: MUTED });
  });

  return doc.save();
}
