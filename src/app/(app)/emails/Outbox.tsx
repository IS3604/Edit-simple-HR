'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, CalendarClock, CheckCheck, ChevronRight, Download, Eye, Inbox, MailOpen, Paperclip, Send, Users } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toaster';
import { attachmentLink, cancelAnnouncement, getEmailDetail, type EmailDetail } from './actions';

export type OutboxItem = {
  id: string; created_at: string; subject: string; from_address: string; label: string; recipients: number; delivered: number; failed: number;
  status: 'sent' | 'scheduled' | 'cancelled' | 'failed'; scheduled_for: string | null; cc: number; files: number; opened: number; tracked: number;
};

const nice = (s: string) => s.replace(/\{\s*first_name\s*\}/gi, '‹first name›').replace(/\{\s*name\s*\}/gi, '‹name›');
const dt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const day = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

function rel(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) {
    const m = -s / 60;
    return m < 60 ? `in ${Math.max(1, Math.round(m))} min` : m < 1440 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} d`;
  }
  return s < 3600 ? `${Math.max(1, Math.round(s / 60))} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : dt.format(new Date(iso));
}

export function Outbox({ items }: { items: OutboxItem[] }) {
  const sent = items.filter((i) => i.status !== 'scheduled');
  const scheduled = items.filter((i) => i.status === 'scheduled');
  const [tab, setTab] = useState<'sent' | 'scheduled'>(scheduled.length && !sent.length ? 'scheduled' : 'sent');
  const [open, setOpen] = useState<OutboxItem | null>(null);
  const list = tab === 'sent' ? sent : scheduled;

  return (
    <section className="mt-6 overflow-hidden rounded-xl border border-line bg-white shadow-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5">
        <div className="mr-auto">
          <h2 className="text-[15px] font-semibold text-ink">Outbox</h2>
          <p className="text-xs text-ink-500">Opens are approximate: some mail apps block or pre-load images.</p>
        </div>
        <div role="tablist" aria-label="Outbox" className="flex rounded-lg bg-subtle p-0.5 text-[13px] font-medium">
          {([['sent', 'Sent', sent.length], ['scheduled', 'Scheduled', scheduled.length]] as const).map(([k, l, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-all ${tab === k ? 'bg-white text-ink shadow-xs' : 'text-ink-500 hover:text-ink'}`}>
              {l} <span className={`num rounded-full px-1.5 text-2xs ${tab === k ? 'bg-brand-50 text-brand-800' : 'bg-line-soft text-ink-500'}`}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
          <span className="float-y flex h-11 w-11 items-center justify-center rounded-full bg-subtle text-ink-400">
            {tab === 'sent' ? <Inbox className="h-5 w-5" aria-hidden /> : <CalendarClock className="h-5 w-5" aria-hidden />}
          </span>
          <p className="text-sm font-medium text-ink">{tab === 'sent' ? 'Nothing sent yet' : 'Nothing scheduled'}</p>
          <p className="text-xs text-ink-500">{tab === 'sent' ? 'Emails you send appear here with who opened them.' : 'Use Schedule in the composer to send later.'}</p>
        </div>
      ) : (
        <ul key={tab} className="rows divide-y divide-line-soft">
          {list.map((i) => {
            const rate = i.tracked ? Math.round((i.opened / i.tracked) * 100) : null;
            return (
              <li key={i.id}>
                <button type="button" onClick={() => setOpen(i)} className="group flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-subtle">
                  <StatusDot status={i.status} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-medium text-ink">{nice(i.subject)}</span>
                      {i.status === 'cancelled' && <span className="shrink-0 rounded bg-line-soft px-1.5 py-0.5 text-2xs font-medium text-ink-600">Cancelled</span>}
                      {i.status === 'failed' && <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-2xs font-medium text-red-700">Failed</span>}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-500">
                      <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" aria-hidden />{i.label}{i.cc ? ` + ${i.cc} CC` : ''}</span>
                      {i.files > 0 && <span className="inline-flex items-center gap-1"><Paperclip className="h-3 w-3" aria-hidden />{i.files}</span>}
                      <span>{i.status === 'scheduled' && i.scheduled_for ? <>Sends {day.format(new Date(i.scheduled_for))} · {rel(i.scheduled_for)}</> : rel(i.status === 'sent' ? (i.scheduled_for ?? i.created_at) : i.created_at)}</span>
                    </p>
                  </div>
                  {i.status === 'sent' && rate !== null && (
                    <div className="hidden w-40 shrink-0 sm:block" aria-label={`${i.opened} of ${i.tracked} opened`}>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-ink-500"><span className="num font-semibold text-ink">{i.opened}</span>/{i.tracked} opened</span>
                        <span className="num font-semibold text-ink">{rate}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-soft">
                        <div className="bar-grow h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-600" style={{ width: `${rate}%` }} />
                      </div>
                    </div>
                  )}
                  {i.status === 'sent' && rate !== null && <span className="num shrink-0 rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-ink sm:hidden">{rate}%</span>}
                  {i.status === 'sent' && i.failed > 0 && <span className="hidden text-xs font-medium text-red-600 sm:inline">{i.failed} failed</span>}
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Detail item={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function StatusDot({ status }: { status: OutboxItem['status'] }) {
  const map = {
    sent: ['bg-emerald-50 text-emerald-700', <CheckCheck key="i" className="h-4 w-4" aria-hidden />],
    scheduled: ['bg-brand-50 text-brand-700', <CalendarClock key="i" className="h-4 w-4" aria-hidden />],
    cancelled: ['bg-line-soft text-ink-500', <Ban key="i" className="h-4 w-4" aria-hidden />],
    failed: ['bg-red-50 text-red-600', <Send key="i" className="h-4 w-4" aria-hidden />],
  } as const;
  const [cls, icon] = map[status];
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${cls}`}>{icon}</span>;
}

function Detail({ item, onClose }: { item: OutboxItem | null; onClose: () => void }) {
  const router = useRouter();
  const [data, setData] = useState<EmailDetail | null>(null);
  const [filter, setFilter] = useState<'all' | 'opened' | 'not'>('all');
  const [cancelAsk, setCancelAsk] = useState(false);
  const [busy, start] = useTransition();
  const id = item?.id;

  useEffect(() => {
    if (!id) return;
    let live = true;
    setData(null); setFilter('all'); setCancelAsk(false);
    void getEmailDetail(id).then((r) => { if (!live) return; if ('error' in r) toast(r.error, 'error'); else setData(r); });
    return () => { live = false; };
  }, [id]);
  const recips = data?.recipients ?? [];
  const opened = recips.filter((r) => r.opened_at);
  const shown = recips.filter((r) => (filter === 'opened' ? r.opened_at : filter === 'not' ? !r.opened_at : true));
  const isSent = item?.status === 'sent';

  return (
    <Modal open={!!item} onClose={onClose} title={nice(item?.subject ?? '')} size="lg">
      {item && (
        <div className="space-y-5">
          <p className="-mt-2 text-[13px] text-ink-500">
            From {item.from_address} · {item.status === 'scheduled' && item.scheduled_for ? `scheduled for ${day.format(new Date(item.scheduled_for))}` : day.format(new Date(item.scheduled_for ?? item.created_at))}
          </p>
          <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-line">
            <Stat label={isSent ? 'Delivered' : 'Recipients'} value={isSent ? `${item.delivered}/${item.recipients}` : `${item.recipients}`} />
            <Stat label="Opened" value={isSent ? String(opened.filter((r) => r.kind === 'to').length) : '–'} border />
            <Stat label="Open rate" value={isSent && item.tracked ? `${Math.round((item.opened / item.tracked) * 100)}%` : '–'} border />
          </div>

          <details className="group rounded-lg border border-line">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-[13px] font-medium text-ink [&::-webkit-details-marker]:hidden">
              <Eye className="h-4 w-4 text-ink-500" aria-hidden /> Message
              <ChevronRight className="ml-auto h-4 w-4 text-ink-400 transition-transform group-open:rotate-90" aria-hidden />
            </summary>
            <div className="border-t border-line px-4 py-3">
              {data ? <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink-700">{data.body}</p> : <div className="shimmer h-16 rounded-md" />}
              {data && data.cc.length > 0 && <p className="mt-3 text-xs text-ink-500">CC: {data.cc.join(', ')}</p>}
              {data?.reply_to && <p className="mt-1 text-xs text-ink-500">Reply-to: {data.reply_to}</p>}
            </div>
          </details>

          {data && data.attachments.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {data.attachments.map((a) => (
                <li key={a.path}>
                  <button type="button" onClick={async () => { const r = await attachmentLink(a.path); if (r.url) window.location.href = r.url; else toast(r.error ?? 'Not available.', 'error'); }}
                    className="inline-flex items-center gap-2 rounded-lg border border-line bg-subtle px-3 py-1.5 text-[13px] text-ink transition-colors hover:border-line-strong">
                    <Paperclip className="h-3.5 w-3.5 text-ink-500" aria-hidden /> {a.name} <Download className="h-3.5 w-3.5 text-ink-500" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="mr-auto text-[13px] font-semibold text-ink">Recipients</h3>
              {isSent && (
                <div className="flex rounded-lg bg-subtle p-0.5 text-xs font-medium">
                  {([['all', `All ${recips.length}`], ['opened', `Opened ${opened.length}`], ['not', `Not yet ${recips.length - opened.length}`]] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
                      className={`rounded-md px-2.5 py-1 transition-all ${filter === k ? 'bg-white text-ink shadow-xs' : 'text-ink-500 hover:text-ink'}`}>{l}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="max-h-[300px] overflow-y-auto rounded-lg border border-line">
              {!data ? (
                <div className="space-y-2 p-3">{[0, 1, 2].map((k) => <div key={k} className="shimmer h-8 rounded-md" />)}</div>
              ) : shown.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-ink-500">{recips.length ? 'Nobody here.' : 'No recipient details for this email (sent before tracking).'}</p>
              ) : (
                <ul className="rows divide-y divide-line-soft">
                  {shown.map((r) => (
                    <li key={r.email + r.kind} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-2xs font-semibold ${r.opened_at ? 'bg-emerald-50 text-emerald-700' : 'bg-line-soft text-ink-500'}`}>
                        {r.opened_at ? <MailOpen className="h-3.5 w-3.5" aria-hidden /> : (r.name || r.email).slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink">{r.name || r.email}{r.kind === 'cc' && <span className="ml-1.5 rounded bg-line-soft px-1 py-px text-2xs font-medium text-ink-600">CC</span>}</p>
                        {r.name && <p className="truncate text-xs text-ink-500">{r.email}</p>}
                      </div>
                      <span className="shrink-0 text-right text-xs">
                        {!r.delivered ? <span className="font-medium text-red-600">Not delivered</span>
                          : !isSent ? <span className="text-ink-500">{item.status === 'scheduled' ? 'Queued' : 'Cancelled'}</span>
                            : r.opened_at ? <span className="text-emerald-700">Opened {rel(r.opened_at)}{r.open_count > 1 ? ` · ${r.open_count}×` : ''}</span>
                              : <span className="text-ink-500">Not opened</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {item.status === 'scheduled' && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
              {cancelAsk ? (
                <>
                  <span className="mr-auto text-[13px] text-ink-600">Cancel this email for everyone?</span>
                  <Button type="button" variant="secondary" onClick={() => setCancelAsk(false)}>Keep it</Button>
                  <Button type="button" variant="danger" loading={busy} onClick={() => start(async () => {
                    const r = await cancelAnnouncement(item.id);
                    if (r.error) toast(r.error, 'error'); else { toast(r.success ?? 'Cancelled.'); onClose(); router.refresh(); }
                  })}>Yes, cancel send</Button>
                </>
              ) : (
                <Button type="button" variant="danger" onClick={() => setCancelAsk(true)}><Ban className="h-4 w-4" /> Cancel send</Button>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Stat({ label, value, border }: { label: string; value: string; border?: boolean }) {
  return (
    <div className={`px-4 py-3 ${border ? 'border-l border-line' : ''}`}>
      <p className="text-2xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className="num mt-1 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}
