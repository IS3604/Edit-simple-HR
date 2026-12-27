'use client';

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Search, Send, FlaskConical, LayoutTemplate, PenLine } from 'lucide-react';
import { BLANK, EMAIL_TEMPLATES, type EmailTemplate } from '@/lib/email-templates';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { countRecipients, sendAnnouncement, type SendState } from './actions';

type Person = { id: string; full_name: string; department: string };
type AudienceKind = 'all' | 'department' | 'category' | 'people';

const CATS: [string, string][] = [['office', 'Office / Hybrid'], ['permanent_wfh', 'Permanent WFH']];

export function Composer({ senders, people, departments, myEmail }: {
  senders: string[]; people: Person[]; departments: string[]; myEmail: string;
}) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendAnnouncement, undefined);
  useActionToast(state);
  const formRef = useRef<HTMLFormElement>(null);
  const modeRef = useRef<HTMLInputElement>(null);

  const [audience, setAudience] = useState<AudienceKind>('all');
  const [depts, setDepts] = useState<string[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [tplId, setTplId] = useState<string | null>(null);
  const [pendingTpl, setPendingTpl] = useState<EmailTemplate | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [, startCount] = useTransition();

  // Live recipient count from the server (inactive people and duplicates excluded).
  useEffect(() => {
    const fd = new FormData();
    fd.set('audience', audience);
    depts.forEach((d) => fd.append('department', d));
    cats.forEach((c) => fd.append('category', c));
    picked.forEach((p) => fd.append('people', p));
    startCount(async () => { const r = await countRecipients(fd); setCount(r.error ? 0 : r.count); });
  }, [audience, depts, cats, picked]);

  // Clear the message after a real send.
  useEffect(() => {
    if (state?.success && modeRef.current?.value === 'send') { setSubject(''); setBody(''); setTplId(null); setConfirm(false); }
  }, [state]);

  const filtered = useMemo(
    () => people.filter((p) => `${p.full_name} ${p.department}`.toLowerCase().includes(query.toLowerCase())),
    [people, query],
  );
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = (mode: 'test' | 'send') => {
    if (modeRef.current) modeRef.current.value = mode;
    formRef.current?.requestSubmit();
  };
  const blanks = useMemo(() => [...new Set([...`${subject}\n${body}`.matchAll(BLANK)].map((m) => m[0]))], [subject, body]);
  const ready = subject.trim().length >= 2 && body.trim().length >= 2 && blanks.length === 0;

  const applyTemplate = (t: EmailTemplate) => {
    setSubject(t.subject); setBody(t.body); setTplId(t.id); setPendingTpl(null);
    // Jump to the first blank so it can be typed over straight away.
    requestAnimationFrame(() => {
      const el = bodyRef.current; if (!el) return;
      const i = t.body.search(BLANK);
      if (i >= 0) { const m = t.body.slice(i).match(BLANK)![0]; el.focus(); el.setSelectionRange(i, i + m.length); }
    });
  };
  const pickTemplate = (t: EmailTemplate) => {
    const untouched = !subject.trim() && !body.trim();
    const sameAsTpl = EMAIL_TEMPLATES.some((x) => x.subject === subject && x.body === body);
    if (untouched || sameAsTpl) applyTemplate(t); else setPendingTpl(t);
  };
  const nextBlank = () => {
    const el = bodyRef.current; if (!el) return;
    const from = el.selectionEnd ?? 0;
    const re = new RegExp(BLANK.source, 'g'); re.lastIndex = from;
    const m = re.exec(body) ?? new RegExp(BLANK.source).exec(body);
    if (m) { el.focus(); el.setSelectionRange(m.index, m.index + m[0].length); }
  };

  if (!senders.length) {
    return <p className="p-5 text-sm text-ink-600">Email isn’t set up yet. Add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> in Vercel, then reload.</p>;
  }

  return (
    <form ref={formRef} action={action}>
      <input ref={modeRef} type="hidden" name="mode" defaultValue="send" />
      <input type="hidden" name="expected" value={count ?? 0} />

      <div className="divide-y divide-line">
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <label htmlFor="from" className="label">From</label>
          <select id="from" name="from" className="input" defaultValue={senders.find((s) => s.startsWith('hr@')) ?? senders[0]}>
            {senders.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="reply_to" className="label">Reply-to <span className="font-normal text-ink-500">(optional)</span></label>
          <input id="reply_to" name="reply_to" type="email" className="input" placeholder="Where replies should go" />
        </div>
      </div>

      <div role="group" aria-labelledby="to-label" className="p-5">
        <p id="to-label" className="label">To</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {([['all', 'Everyone'], ['department', 'Department'], ['category', 'Category'], ['people', 'Choose people']] as [AudienceKind, string][]).map(([k, l]) => (
            <label key={k} className={`cursor-pointer rounded-md border px-3 py-1.5 text-[13px] font-medium ${audience === k ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-600 hover:bg-zinc-50'}`}>
              <input type="radio" name="audience" value={k} checked={audience === k} onChange={() => setAudience(k)} className="sr-only" />{l}
            </label>
          ))}
        </div>

        {audience === 'department' && (
          <div className="mt-3 flex flex-wrap gap-2">
            {departments.length === 0 && <p className="text-sm text-ink-500">No departments set on employees yet.</p>}
            {departments.map((d) => (
              <label key={d || '—'} className="inline-flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-[13px]">
                <input type="checkbox" name="department" value={d} checked={depts.includes(d)} onChange={() => toggle(depts, setDepts, d)} />{d || 'No department'}
              </label>
            ))}
          </div>
        )}
        {audience === 'category' && (
          <div className="mt-3 flex flex-wrap gap-2">
            {CATS.map(([v, l]) => (
              <label key={v} className="inline-flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-[13px]">
                <input type="checkbox" name="category" value={v} checked={cats.includes(v)} onChange={() => toggle(cats, setCats, v)} />{l}
              </label>
            ))}
          </div>
        )}
        {audience === 'people' && (
          <div className="mt-3 rounded-lg border border-line">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search className="h-4 w-4 text-ink-500" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" aria-label="Search people"
                className="h-9 flex-1 bg-transparent text-sm outline-none" />
              <span className="text-xs text-ink-500">{picked.length} selected</span>
            </div>
            <ul className="max-h-56 overflow-y-auto py-1">
              {filtered.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-zinc-50">
                    <input type="checkbox" name="people" value={p.id} checked={picked.includes(p.id)} onChange={() => toggle(picked, setPicked, p.id)} />
                    <span className="text-ink">{p.full_name}</span>
                    {p.department && <span className="text-xs text-ink-500">{p.department}</span>}
                  </label>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-3 py-2 text-sm text-ink-500">No match.</li>}
            </ul>
          </div>
        )}
        <p className="mt-3 text-[13px] text-ink-500">
          {count === null ? 'Counting…' : <><strong className="font-semibold text-ink">{count}</strong> {count === 1 ? 'recipient' : 'recipients'} · each gets their own copy</>}
        </p>
      </div>

      <div className="space-y-4 p-5">
        <div role="group" aria-labelledby="tpl-label">
          <p id="tpl-label" className="label flex items-center gap-1.5"><LayoutTemplate className="h-3.5 w-3.5 text-ink-500" aria-hidden /> Start from a template</p>
          <div className="stagger mt-1 flex flex-wrap gap-1.5">
            {EMAIL_TEMPLATES.map((t) => (
              <button key={t.id} type="button" onClick={() => pickTemplate(t)} aria-pressed={tplId === t.id}
                className={`lift rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${tplId === t.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-600 hover:border-line-strong hover:text-ink'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="subject" className="label">Subject</label>
          <input id="subject" name="subject" className="input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Office closed on 25 December" />
        </div>
        <div>
          <label htmlFor="body" className="label">Message</label>
          <textarea ref={bodyRef} id="body" name="body" rows={10} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)}
            className="input min-h-[200px] py-2 leading-relaxed" placeholder={'Hi {first_name},\n\n…\n\nRegards,\nHR'} />
          <p className="mt-1.5 text-xs text-ink-500">Plain text. Leave a blank line between paragraphs. <code className="rounded bg-zinc-100 px-1">{'{first_name}'}</code> becomes each person’s first name.</p>
        </div>
        {blanks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900" role="status">
            <PenLine className="h-4 w-4 shrink-0" aria-hidden />
            <span>Fill {blanks.length === 1 ? 'this blank' : `${blanks.length} blanks`} before sending: {blanks.slice(0, 4).join(', ')}{blanks.length > 4 ? '…' : ''}</span>
            <button type="button" onClick={nextBlank} className="ml-auto font-semibold underline-offset-2 hover:underline">Next blank</button>
          </div>
        )}
        <FormMessage state={state} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={!ready || !count} onClick={() => setConfirm(true)}><Send className="h-4 w-4" /> Send…</Button>
          <Button type="button" variant="secondary" disabled={!ready} loading={pending && modeRef.current?.value === 'test'} onClick={() => submit('test')}>
            <FlaskConical className="h-4 w-4" /> Send test to me
          </Button>
          <span className="text-xs text-ink-500">Test goes to {myEmail}</span>
        </div>
      </div>
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title={`Send to ${count} ${count === 1 ? 'person' : 'people'}?`} size="sm">
        <p className="text-sm text-ink-600">“{subject.trim()}” will be emailed now. This can’t be undone.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
          <Button type="button" loading={pending} onClick={() => submit('send')} autoFocus><Send className="h-4 w-4" /> Send now</Button>
        </div>
      </Modal>
      <Modal open={!!pendingTpl} onClose={() => setPendingTpl(null)} title={`Use “${pendingTpl?.label ?? ''}”?`} size="sm">
        <p className="text-sm text-ink-600">This replaces the subject and message you’ve written.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setPendingTpl(null)}>Keep mine</Button>
          <Button type="button" onClick={() => pendingTpl && applyTemplate(pendingTpl)} autoFocus>Replace</Button>
        </div>
      </Modal>
    </form>
  );
}
