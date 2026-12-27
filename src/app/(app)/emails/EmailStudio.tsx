'use client';

import { useActionState, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import {
  Bookmark, CalendarClock, ChevronDown, Clock, Eye, FlaskConical, Loader2, Paperclip, PenLine, Search, Send, Sparkles, Trash2, Wand2, X,
} from 'lucide-react';
import { BLANK, EMAIL_TEMPLATES, type EmailTemplate } from '@/lib/email-templates';
import { ATTACH_BUCKET, BLOCKED_EXT, MAX_ATTACH, MAX_ATTACH_BYTES, MAX_CC } from '@/lib/email-limits';
import { getBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { FormMessage } from '@/components/ui/FormMessage';
import { toast, useActionToast } from '@/components/ui/Toaster';
import { aiDraft, countRecipients, deleteTemplate, saveTemplate, sendAnnouncement, type SavedTemplate, type SendState } from './actions';

type Person = { id: string; full_name: string; department: string };
type AudienceKind = 'all' | 'department' | 'category' | 'people';
type Att = { key: string; name: string; size: number; path?: string; status: 'uploading' | 'ready' | 'error' };
type AnyTpl = { id: string; name: string; subject: string; body: string; mine: boolean };

const CATS: [string, string][] = [['office', 'Office / Hybrid'], ['permanent_wfh', 'Permanent WFH']];
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
/** A Date shown as an IST "YYYY-MM-DDTHH:mm" (what <input type="datetime-local"> wants). */
const istLocal = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16);
const fmtIST = (v: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(`${v}:00+05:30`));

function quickTimes(): { label: string; value: string }[] {
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60_000); // IST wall clock in UTC fields
  const at = (daysAhead: number, h: number) => {
    const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + daysAhead, h, 0));
    return d.toISOString().slice(0, 16);
  };
  const dow = ist.getUTCDay();
  const toMonday = ((8 - dow) % 7) || 7;
  const out = [
    { label: 'In 1 hour', value: istLocal(new Date(now.getTime() + 3600_000)) },
    { label: 'Tomorrow 9 am', value: at(1, 9) },
    { label: 'Monday 9 am', value: at(toMonday, 9) },
  ];
  if (ist.getUTCHours() < 17) out.splice(1, 0, { label: 'Today 6 pm', value: at(0, 18) });
  return out;
}

export function EmailStudio({ senders, people, departments, myEmail, myId, initialTemplates, settings }: {
  senders: string[]; people: Person[]; departments: string[]; myEmail: string; myId: string;
  initialTemplates: SavedTemplate[]; settings: ReactNode;
}) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendAnnouncement, undefined);
  useActionToast(state, { refresh: true });
  const formRef = useRef<HTMLFormElement>(null);
  const modeRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [audience, setAudience] = useState<AudienceKind>('all');
  const [depts, setDepts] = useState<string[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const [, startCount] = useTransition();

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [cc, setCc] = useState<string[]>([]);
  const [ccDraft, setCcDraft] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [showReply, setShowReply] = useState(false);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [at, setAt] = useState('');
  const [atts, setAtts] = useState<Att[]>([]);
  const [view, setView] = useState<'write' | 'preview'>('write');
  const [confirm, setConfirm] = useState(false);
  const [sendMenu, setSendMenu] = useState(false);
  const [filled, setFilled] = useState(0); // bumps to replay the "just filled" glow

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const [mine, setMine] = useState<SavedTemplate[]>(initialTemplates);
  const [tplTab, setTplTab] = useState<'built' | 'mine'>('built');
  const [tplQuery, setTplQuery] = useState('');
  const [tplId, setTplId] = useState<string | null>(null);
  const [pendingTpl, setPendingTpl] = useState<AnyTpl | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplBusy, setTplBusy] = useState(false);
  const [delTpl, setDelTpl] = useState<SavedTemplate | null>(null);

  useEffect(() => {
    const fd = new FormData();
    fd.set('audience', audience);
    depts.forEach((d) => fd.append('department', d));
    cats.forEach((c) => fd.append('category', c));
    picked.forEach((p) => fd.append('people', p));
    startCount(async () => { const r = await countRecipients(fd); setCount(r.error ? 0 : r.count); });
  }, [audience, depts, cats, picked]);

  // Clear after a real send / schedule; close the confirm dialog either way.
  useEffect(() => {
    if (state) setConfirm(false);
    if (state?.success && modeRef.current?.value === 'send') {
      setSubject(''); setBody(''); setTplId(null); setConfirm(false); setCc([]); setShowCc(false);
      setAtts([]); setWhen('now'); setAt(''); setView('write');
    }
  }, [state]);

  useEffect(() => {
    if (!sendMenu) return;
    const close = () => setSendMenu(false);
    const t = setTimeout(() => document.addEventListener('click', close, { once: true }));
    return () => { clearTimeout(t); document.removeEventListener('click', close); };
  }, [sendMenu]);

  const filtered = useMemo(
    () => people.filter((p) => `${p.full_name} ${p.department}`.toLowerCase().includes(query.toLowerCase())),
    [people, query],
  );
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const blanks = useMemo(() => [...new Set([...`${subject}\n${body}`.matchAll(BLANK)].map((m) => m[0]))], [subject, body]);
  const uploading = atts.some((a) => a.status === 'uploading');
  const scheduleOk = when === 'now' || Boolean(at);
  const ready = subject.trim().length >= 2 && body.trim().length >= 2 && blanks.length === 0 && !uploading;
  const sampleName = (picked.length ? people.find((p) => p.id === picked[0]) : people[0])?.full_name ?? 'Asha Rao';

  const submit = (mode: 'test' | 'send') => {
    if (modeRef.current) modeRef.current.value = mode;
    formRef.current?.requestSubmit();
  };

  /* ---------- templates ---------- */
  const allTpls: AnyTpl[] = useMemo(() => [
    ...EMAIL_TEMPLATES.map((t) => ({ id: t.id, name: t.label, subject: t.subject, body: t.body, mine: false })),
    ...mine.map((t) => ({ ...t, mine: true })),
  ], [mine]);
  const shownTpls = useMemo(() => {
    const q = tplQuery.trim().toLowerCase();
    const list = tplTab === 'built' ? allTpls.filter((t) => !t.mine) : allTpls.filter((t) => t.mine);
    return q ? list.filter((t) => `${t.name} ${t.subject}`.toLowerCase().includes(q)) : list;
  }, [allTpls, tplTab, tplQuery]);
  const groupOf = (id: string) => EMAIL_TEMPLATES.find((t) => t.id === id)?.group;

  const applyTemplate = (t: AnyTpl) => {
    setSubject(t.subject); setBody(t.body); setTplId(t.id); setPendingTpl(null); setView('write'); setFilled((n) => n + 1);
    requestAnimationFrame(() => {
      const el = bodyRef.current; if (!el) return;
      const i = t.body.search(BLANK);
      if (i >= 0) { const m = t.body.slice(i).match(BLANK)![0]; el.focus(); el.setSelectionRange(i, i + m.length); }
    });
  };
  const pickTemplate = (t: AnyTpl) => {
    const untouched = !subject.trim() && !body.trim();
    const same = allTpls.some((x) => x.subject === subject && x.body === body);
    if (untouched || same) applyTemplate(t); else setPendingTpl(t);
  };
  const nextBlank = () => {
    const el = bodyRef.current; if (!el) return;
    const re = new RegExp(BLANK.source, 'g'); re.lastIndex = el.selectionEnd ?? 0;
    const m = re.exec(body) ?? new RegExp(BLANK.source).exec(body);
    if (m) { el.focus(); el.setSelectionRange(m.index, m.index + m[0].length); }
  };
  const currentMine = mine.find((t) => t.id === tplId);
  const doSaveTemplate = async (asNew: boolean) => {
    setTplBusy(true);
    const r = await saveTemplate({ id: asNew ? undefined : currentMine?.id, name: tplName, subject, body });
    setTplBusy(false);
    if (r.error || !r.template) { toast(r.error ?? 'Couldn’t save.', 'error'); return; }
    const t = r.template;
    setMine((list) => [t, ...list.filter((x) => x.id !== t.id)]);
    setTplId(t.id); setTplTab('mine'); setSaveOpen(false);
    toast(asNew || !currentMine ? `Saved “${t.name}” to your templates.` : `Updated “${t.name}”.`);
  };
  const doDeleteTemplate = async () => {
    if (!delTpl) return;
    const r = await deleteTemplate(delTpl.id);
    if (r.error) { toast(r.error, 'error'); return; }
    setMine((list) => list.filter((x) => x.id !== delTpl.id));
    if (tplId === delTpl.id) setTplId(null);
    toast(`Deleted “${delTpl.name}”.`); setDelTpl(null);
  };

  /* ---------- AI ---------- */
  const runAi = async (request: string) => {
    if (aiBusy) return;
    setAiBusy(true);
    const r = await aiDraft(request, subject.trim() || body.trim() ? { subject, body } : undefined);
    setAiBusy(false);
    if ('error' in r) { toast(r.error, 'error'); return; }
    setSubject(r.subject); setBody(r.body); setTplId(null); setView('write'); setFilled((n) => n + 1);
    toast(BLANK.test(r.subject + r.body) ? 'Draft ready. Fill the [blanks] before sending.' : 'Draft ready. Read it through before sending.');
    BLANK.lastIndex = 0;
  };
  const hasText = Boolean(subject.trim() || body.trim());
  const aiIdeas = hasText
    ? ['Make it shorter', 'More formal', 'Warmer and friendlier', 'Fix grammar and tone']
    : ['Office closed on 1 Jan for New Year', 'Remind everyone to submit investment proofs by 15 Jan', 'Welcome Priya, our new video editor'];

  /* ---------- CC ---------- */
  const addCc = (raw: string) => {
    const parts = raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return;
    const bad = parts.filter((p) => !EMAIL_RE.test(p));
    const good = parts.filter((p) => EMAIL_RE.test(p));
    setCc((list) => [...new Set([...list, ...good])].slice(0, MAX_CC));
    setCcDraft(bad.join(' '));
    if (bad.length) toast(`“${bad[0]}” isn’t a valid email.`, 'error');
  };

  /* ---------- attachments ---------- */
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const supabase = getBrowserClient();
    let total = atts.reduce((n, a) => n + a.size, 0);
    const list = [...files];
    for (const f of list) {
      if (atts.length + list.indexOf(f) >= MAX_ATTACH) { toast(`Up to ${MAX_ATTACH} attachments.`, 'error'); break; }
      if (BLOCKED_EXT.test(f.name)) { toast(`“${f.name}” can’t be attached (program files are blocked).`, 'error'); continue; }
      if (total + f.size > MAX_ATTACH_BYTES) { toast('Attachments: 10 MB in total at most.', 'error'); continue; }
      total += f.size;
      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const safe = f.name.replace(/[^\w.\- ]+/g, '_').slice(-80);
      const path = `${myId}/${new Date().toISOString().slice(0, 7)}/${key}-${safe}`;
      setAtts((a) => [...a, { key, name: f.name, size: f.size, status: 'uploading' }]);
      const { error } = await supabase.storage.from(ATTACH_BUCKET).upload(path, f, { contentType: f.type || undefined, upsert: false });
      setAtts((a) => a.map((x) => (x.key === key ? { ...x, status: error ? 'error' : 'ready', path: error ? undefined : path } : x)));
      if (error) toast(`Couldn’t upload “${f.name}”.`, 'error');
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  const removeAtt = (a: Att) => {
    setAtts((list) => list.filter((x) => x.key !== a.key));
    if (a.path) void getBrowserClient().storage.from(ATTACH_BUCKET).remove([a.path]);
  };

  if (!senders.length) {
    return <p className="p-5 text-sm text-ink-600">Email isn’t set up yet. Add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> in Vercel, then reload.</p>;
  }

  const recipientsText = count === null ? 'Counting…' : `${count} ${count === 1 ? 'person' : 'people'}`;
  const primaryLabel = when === 'later' ? 'Schedule' : 'Send';
  const times = quickTimes();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* ================= Composer ================= */}
      <form ref={formRef} action={action} className="min-w-0 lg:col-span-8">
        <input ref={modeRef} type="hidden" name="mode" defaultValue="send" />
        <input type="hidden" name="expected" value={count ?? 0} />
        <input type="hidden" name="cc" value={cc.join(',')} />
        <input type="hidden" name="when" value={when} />
        <input type="hidden" name="scheduled_at" value={when === 'later' ? at : ''} />
        {atts.filter((a) => a.status === 'ready').map((a) => (
          <input key={a.key} type="hidden" name="attachment" value={JSON.stringify({ path: a.path, name: a.name, size: a.size })} />
        ))}

        <div className="mail-card overflow-hidden rounded-xl border border-line bg-white shadow-card">
          {/* header */}
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-2 w-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand-500/50" /><span className="relative h-2 w-2 rounded-full bg-brand-600" /></span>
              <h2 className="text-[15px] font-semibold text-ink">New email</h2>
            </div>
            <div role="tablist" aria-label="Write or preview" className="ml-auto flex rounded-lg bg-subtle p-0.5 text-[13px] font-medium">
              {(['write', 'preview'] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 transition-all ${view === v ? 'bg-white text-ink shadow-xs' : 'text-ink-500 hover:text-ink'}`}>
                  {v === 'write' ? <PenLine className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />}
                  {v === 'write' ? 'Write' : 'Preview'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAiOpen((o) => !o)} aria-expanded={aiOpen}
              className={`ai-chip inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-all ${aiOpen ? 'is-on' : ''}`}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Write with AI
            </button>
          </div>

          {/* AI panel */}
          {aiOpen && (
            <div className="panel-in border-b border-line bg-subtle/60 px-5 py-4">
              <label htmlFor="ai-prompt" className="text-[13px] font-medium text-ink">{hasText ? 'How should AI change it?' : 'What should the email say?'}</label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input id="ai-prompt" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} maxLength={1000} disabled={aiBusy}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (aiPrompt.trim()) void runAi(aiPrompt); } }}
                  placeholder={hasText ? 'e.g. add that the canteen stays open' : 'e.g. Office closed on 26 Jan for Republic Day, reopens 27 Jan'}
                  className="input flex-1 bg-white" />
                <Button type="button" onClick={() => runAi(aiPrompt)} disabled={!aiPrompt.trim() || aiBusy} loading={aiBusy}>
                  <Wand2 className="h-4 w-4" aria-hidden /> {hasText ? 'Rewrite' : 'Write it'}
                </Button>
              </div>
              <div className="stagger mt-2.5 flex flex-wrap gap-1.5">
                {aiIdeas.map((s) => (
                  <button key={s} type="button" disabled={aiBusy} onClick={() => { setAiPrompt(s); void runAi(s); }}
                    className="rounded-full border border-line bg-white px-2.5 py-1 text-xs text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-800 disabled:opacity-50">
                    {s}
                  </button>
                ))}
              </div>
              {aiBusy && <p className="mt-3 flex items-center gap-2 text-xs text-ink-500"><span className="ai-shimmer font-medium">Drafting your email…</span></p>}
            </div>
          )}

          <div className={view === 'write' ? '' : 'hidden'}>
            {/* From */}
            <Row label="From" htmlFor="from">
              <select id="from" name="from" className="mail-input min-w-0 flex-1 cursor-pointer" defaultValue={senders.find((s) => s.startsWith('hr@')) ?? senders[0]}>
                {senders.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {!showReply && <button type="button" className="mail-link" onClick={() => setShowReply(true)}>Reply-to</button>}
            </Row>
            {showReply && (
              <Row label="Reply-to" htmlFor="reply_to">
                <input id="reply_to" name="reply_to" type="email" autoFocus className="mail-input flex-1" placeholder="Where replies should go" />
                <button type="button" className="mail-x" aria-label="Remove reply-to" onClick={() => setShowReply(false)}><X className="h-3.5 w-3.5" /></button>
              </Row>
            )}

            {/* To */}
            <div className="border-b border-line-soft px-5 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span id="to-label" className="mail-label">To</span>
                <div role="radiogroup" aria-labelledby="to-label" className="flex flex-wrap gap-1">
                  {([['all', 'Everyone'], ['department', 'Department'], ['category', 'Category'], ['people', 'Choose people']] as [AudienceKind, string][]).map(([k, l]) => (
                    <label key={k} className={`cursor-pointer rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${audience === k ? 'border-ink bg-ink text-white' : 'border-line text-ink-600 hover:border-line-strong hover:text-ink'}`}>
                      <input type="radio" name="audience" value={k} checked={audience === k} onChange={() => setAudience(k)} className="sr-only" />{l}
                    </label>
                  ))}
                </div>
                <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-ink-600">
                  <span className="num font-semibold text-ink">{recipientsText}</span>
                </span>
                {!showCc && <button type="button" className="mail-link" onClick={() => setShowCc(true)}>Cc</button>}
              </div>
              {audience === 'department' && (
                <div className="panel-in mt-3 flex flex-wrap gap-1.5 pl-[68px] max-sm:pl-0">
                  {departments.length === 0 && <p className="text-sm text-ink-500">No departments set on employees yet.</p>}
                  {departments.map((d) => (
                    <label key={d || '—'} className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-[13px] transition-colors ${depts.includes(d) ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line hover:bg-subtle'}`}>
                      <input type="checkbox" name="department" value={d} checked={depts.includes(d)} onChange={() => toggle(depts, setDepts, d)} className="accent-brand-600" />{d || 'No department'}
                    </label>
                  ))}
                </div>
              )}
              {audience === 'category' && (
                <div className="panel-in mt-3 flex flex-wrap gap-1.5 pl-[68px] max-sm:pl-0">
                  {CATS.map(([v, l]) => (
                    <label key={v} className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-[13px] transition-colors ${cats.includes(v) ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line hover:bg-subtle'}`}>
                      <input type="checkbox" name="category" value={v} checked={cats.includes(v)} onChange={() => toggle(cats, setCats, v)} className="accent-brand-600" />{l}
                    </label>
                  ))}
                </div>
              )}
              {audience === 'people' && (
                <div className="panel-in mt-3 overflow-hidden rounded-lg border border-line sm:ml-[68px]">
                  <div className="flex items-center gap-2 border-b border-line px-3">
                    <Search className="h-4 w-4 text-ink-500" aria-hidden />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" aria-label="Search people" className="h-9 flex-1 bg-transparent text-sm outline-none" />
                    <span className="text-xs text-ink-500">{picked.length} selected</span>
                  </div>
                  <ul className="max-h-56 overflow-y-auto py-1">
                    {filtered.map((p) => (
                      <li key={p.id}>
                        <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-subtle">
                          <input type="checkbox" name="people" value={p.id} checked={picked.includes(p.id)} onChange={() => toggle(picked, setPicked, p.id)} className="accent-brand-600" />
                          <span className="text-ink">{p.full_name}</span>
                          {p.department && <span className="text-xs text-ink-500">{p.department}</span>}
                        </label>
                      </li>
                    ))}
                    {filtered.length === 0 && <li className="px-3 py-2 text-sm text-ink-500">No match.</li>}
                  </ul>
                </div>
              )}
            </div>

            {/* Cc */}
            {showCc && (
              <div className="panel-in flex flex-wrap items-center gap-2 border-b border-line-soft px-5 py-2.5">
                <label htmlFor="cc-input" className="mail-label">Cc</label>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  {cc.map((e) => (
                    <span key={e} className="chip-in inline-flex items-center gap-1 rounded-full border border-line bg-subtle py-0.5 pl-2.5 pr-1 text-[13px] text-ink">
                      {e}
                      <button type="button" aria-label={`Remove ${e}`} onClick={() => setCc((l) => l.filter((x) => x !== e))} className="rounded-full p-0.5 text-ink-500 hover:bg-line hover:text-ink"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                  <input id="cc-input" value={ccDraft} autoFocus
                    onChange={(e) => { const v = e.target.value; if (/[\s,;]$/.test(v)) addCc(v); else setCcDraft(v); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); addCc(ccDraft); }
                      if (e.key === 'Backspace' && !ccDraft && cc.length) setCc((l) => l.slice(0, -1));
                    }}
                    onBlur={() => ccDraft.trim() && addCc(ccDraft)}
                    onPaste={(e) => { e.preventDefault(); addCc(`${ccDraft} ${e.clipboardData.getData('text')}`); }}
                    placeholder={cc.length ? '' : 'name@company.com: anyone, inside or outside'}
                    className="mail-input min-w-[180px] flex-1" />
                </div>
                <button type="button" className="mail-x" aria-label="Remove Cc" onClick={() => { setShowCc(false); setCc([]); setCcDraft(''); }}><X className="h-3.5 w-3.5" /></button>
                {cc.length > 0 && <p className="w-full pl-[68px] text-xs text-ink-500 max-sm:pl-0">Each CC gets one copy, greeted “Hi there”.</p>}
              </div>
            )}

            {/* Subject */}
            <Row label="Subject" htmlFor="subject">
              <input key={`s${filled}`} id="subject" name="subject" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)}
                placeholder="Office closed on 1 January" className={`mail-input flex-1 text-[15px] font-medium ${filled ? 'just-filled' : ''}`} />
            </Row>

            {/* Body */}
            <div className="relative px-5 pb-2 pt-4">
              <label htmlFor="body" className="sr-only">Message</label>
              <textarea key={`b${filled}`} ref={bodyRef} id="body" name="body" rows={12} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)}
                className={`block min-h-[260px] w-full resize-y bg-transparent text-[14.5px] leading-[1.7] text-ink outline-none placeholder:text-ink-400 ${filled ? 'just-filled' : ''}`}
                placeholder={'Hi {first_name},\n\nWrite your message…\n\nRegards,\nHR'} />
              <div className="flex flex-wrap items-center gap-2 pb-1 text-xs text-ink-500">
                <button type="button" className="rounded-md border border-dashed border-line-strong px-1.5 py-0.5 font-mono text-[11.5px] text-ink-600 hover:border-brand-400 hover:text-brand-700"
                  onClick={() => {
                    const el = bodyRef.current; const pos = el?.selectionStart ?? body.length;
                    const next = `${body.slice(0, pos)}{first_name}${body.slice(el?.selectionEnd ?? pos)}`;
                    setBody(next); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + 12, pos + 12); });
                  }}>{'+ {first_name}'}</button>
                <span>becomes each person’s first name · blank line = new paragraph</span>
                <span className="num ml-auto">{body.length.toLocaleString('en-IN')} / 20,000</span>
              </div>
            </div>

            {/* Attachments */}
            {atts.length > 0 && (
              <ul className="flex flex-wrap gap-2 px-5 pb-3">
                {atts.map((a) => (
                  <li key={a.key} className={`chip-in relative flex max-w-full items-center gap-2 overflow-hidden rounded-lg border py-1.5 pl-2.5 pr-1.5 text-[13px] ${a.status === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-line bg-subtle text-ink'}`}>
                    {a.status === 'uploading' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-500" aria-hidden /> : <Paperclip className="h-3.5 w-3.5 shrink-0 text-ink-500" aria-hidden />}
                    <span className="truncate font-medium">{a.name}</span>
                    <span className="shrink-0 text-xs text-ink-500">{a.status === 'error' ? 'Failed' : kb(a.size)}</span>
                    <button type="button" aria-label={`Remove ${a.name}`} onClick={() => removeAtt(a)} className="rounded p-0.5 text-ink-500 hover:bg-line hover:text-ink"><X className="h-3.5 w-3.5" /></button>
                    {a.status === 'uploading' && <span className="upload-bar" aria-hidden />}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Preview */}
          {view === 'preview' && <Preview subject={subject} body={body} name={sampleName} atts={atts} />}

          {/* Schedule row */}
          {when === 'later' && (
            <div className="panel-in space-y-2.5 border-t border-line bg-subtle/60 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <CalendarClock className="h-4 w-4 text-brand-700" aria-hidden />
                <label htmlFor="sched" className="text-[13px] font-medium text-ink">Send on</label>
                <input id="sched" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)}
                  min={istLocal(new Date(Date.now() + 6 * 60_000))} max={istLocal(new Date(Date.now() + 30 * 86_400_000))}
                  className="input h-8 w-auto bg-white py-0 text-[13px]" />
                <span className="text-xs text-ink-500">IST{at ? ` · ${fmtIST(at)}` : ''}</span>
                <button type="button" className="mail-x ml-auto" aria-label="Send now instead" onClick={() => { setWhen('now'); setAt(''); }}><X className="h-3.5 w-3.5" /></button>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:pl-6">
                {times.map((t) => (
                  <button key={t.label} type="button" onClick={() => setAt(t.value)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${at === t.value ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-600 hover:border-line-strong'}`}>{t.label}</button>
                ))}
              </div>
            </div>
          )}

          {/* Blanks */}
          {blanks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-amber-200 bg-amber-50 px-5 py-2 text-[13px] text-amber-900" role="status">
              <PenLine className="h-4 w-4 shrink-0" aria-hidden />
              <span>Fill {blanks.length === 1 ? 'this blank' : `${blanks.length} blanks`}: {blanks.slice(0, 4).join(', ')}{blanks.length > 4 ? '…' : ''}</span>
              <button type="button" onClick={() => { setView('write'); requestAnimationFrame(nextBlank); }} className="ml-auto font-semibold underline-offset-2 hover:underline">Next blank</button>
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
            <input ref={fileRef} type="file" multiple className="sr-only" id="files" aria-label="Attach files" onChange={(e) => onFiles(e.target.files)} tabIndex={-1} />
            <ToolBtn label="Attach files" onClick={() => fileRef.current?.click()} disabled={atts.length >= MAX_ATTACH}><Paperclip className="h-4 w-4" /></ToolBtn>
            <ToolBtn label="Save as template" onClick={() => { setTplName(currentMine?.name ?? subject.slice(0, 60)); setSaveOpen(true); }} disabled={!subject.trim() || !body.trim()}><Bookmark className="h-4 w-4" /></ToolBtn>
            <ToolBtn label="Schedule" onClick={() => { setWhen('later'); if (!at) setAt(times[1]?.value ?? ''); }} active={when === 'later'}><Clock className="h-4 w-4" /></ToolBtn>
            <ToolBtn label="Discard draft" onClick={() => { atts.forEach(removeAtt); setSubject(''); setBody(''); setTplId(null); setCc([]); setWhen('now'); setAt(''); }} disabled={!hasText && !atts.length}><Trash2 className="h-4 w-4" /></ToolBtn>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="sm" disabled={!ready} loading={pending && modeRef.current?.value === 'test'} onClick={() => submit('test')} title={`Sends a test to ${myEmail}`}>
                <FlaskConical className="h-4 w-4" /> Test to me
              </Button>
              <div className="relative flex">
                <button type="button" disabled={!ready || !count || !scheduleOk} onClick={() => setConfirm(true)}
                  className="send-btn inline-flex h-9 items-center gap-2 rounded-l-lg bg-brand-600 pl-4 pr-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:pointer-events-none disabled:opacity-50">
                  {when === 'later' ? <CalendarClock className="h-4 w-4" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />} {primaryLabel}
                </button>
                <button type="button" aria-label="More send options" aria-expanded={sendMenu} onClick={() => setSendMenu((o) => !o)}
                  className="inline-flex h-9 items-center rounded-r-lg border-l border-white/25 bg-brand-600 px-2 text-white transition-colors hover:bg-brand-700">
                  <ChevronDown className={`h-4 w-4 transition-transform ${sendMenu ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {sendMenu && (
                  <div className="modal-in absolute bottom-full right-0 z-30 mb-2 w-56 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-pop">
                    <MenuItem icon={<Send className="h-4 w-4" />} label="Send now" sub="Goes out straight away" active={when === 'now'} onClick={() => { setWhen('now'); setAt(''); }} />
                    <MenuItem icon={<CalendarClock className="h-4 w-4" />} label="Schedule send" sub="Pick a date and time" active={when === 'later'} onClick={() => { setWhen('later'); if (!at) setAt(times[1]?.value ?? ''); }} />
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="px-5 pb-3"><FormMessage state={state} /></div>
        </div>
      </form>

      {/* ================= Templates + settings ================= */}
      <aside className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:col-span-4">
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Templates</h2>
              <p className="text-xs text-ink-500">Click one to start from it</p>
            </div>
            <div role="tablist" aria-label="Template lists" className="flex rounded-lg bg-subtle p-0.5 text-xs font-medium">
              {([['built', 'Ready-made'], ['mine', `Mine · ${mine.length}`]] as const).map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tplTab === k} onClick={() => setTplTab(k)}
                  className={`rounded-md px-2.5 py-1 transition-all ${tplTab === k ? 'bg-white text-ink shadow-xs' : 'text-ink-500 hover:text-ink'}`}>{l}</button>
              ))}
            </div>
          </div>
          <div className="border-b border-line-soft px-4 py-2">
            <div className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-ink-400" aria-hidden />
              <input value={tplQuery} onChange={(e) => setTplQuery(e.target.value)} placeholder="Search templates" aria-label="Search templates" className="h-7 flex-1 bg-transparent text-[13px] outline-none" />
            </div>
          </div>
          <ul key={tplTab} className="stagger max-h-[420px] divide-y divide-line-soft overflow-y-auto">
            {shownTpls.map((t) => (
              <li key={t.id} className={`group relative ${tplId === t.id ? 'bg-brand-50/60' : ''}`}>
                {tplId === t.id && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-brand-600" aria-hidden />}
                <button type="button" onClick={() => pickTemplate(t)} className="block w-full px-5 py-2.5 text-left transition-colors hover:bg-subtle">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] font-medium text-ink">{t.name}</span>
                    {!t.mine && <span className="shrink-0 text-2xs uppercase tracking-wide text-ink-500">{groupOf(t.id)}</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-ink-500">{t.subject}</span>
                </button>
                {t.mine && (
                  <button type="button" aria-label={`Delete ${t.name}`} onClick={() => setDelTpl(mine.find((m) => m.id === t.id) ?? null)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-400 opacity-0 transition-opacity hover:bg-line-soft hover:text-red-600 focus:opacity-100 group-hover:opacity-100">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
            {shownTpls.length === 0 && (
              <li className="px-5 py-8 text-center text-[13px] text-ink-500">
                {tplTab === 'mine' && !tplQuery ? <>No saved templates yet.<br />Write an email, then press <Bookmark className="inline h-3.5 w-3.5 align-[-2px]" aria-label="Save as template" /> to keep it.</> : 'No match.'}
              </li>
            )}
          </ul>
        </div>
        {settings}
      </aside>

      {/* ================= Dialogs ================= */}
      <Modal open={confirm} onClose={() => setConfirm(false)} title={when === 'later' ? 'Schedule this email?' : `Send to ${recipientsText}?`} size="sm">
        <dl className="space-y-2 rounded-lg border border-line bg-subtle/60 p-3 text-[13px]">
          <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-500">Subject</dt><dd className="min-w-0 font-medium text-ink">{subject.trim()}</dd></div>
          <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-500">To</dt><dd className="text-ink">{recipientsText}{cc.length ? ` + ${cc.length} CC` : ''}</dd></div>
          {atts.length > 0 && <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-500">Files</dt><dd className="text-ink">{atts.length} attached</dd></div>}
          {when === 'later' && at && <div className="flex gap-3"><dt className="w-16 shrink-0 text-ink-500">When</dt><dd className="font-medium text-brand-800">{fmtIST(at)} IST</dd></div>}
        </dl>
        <p className="mt-3 text-xs text-ink-500">{when === 'later' ? 'You can cancel it from Outbox until it goes out.' : 'This can’t be undone.'}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Back</Button>
          <Button type="button" loading={pending && modeRef.current?.value === 'send'} onClick={() => submit('send')} autoFocus>
            {when === 'later' ? <><CalendarClock className="h-4 w-4" /> Schedule</> : <><Send className="h-4 w-4" /> Send now</>}
          </Button>
        </div>
      </Modal>
      <Modal open={!!pendingTpl} onClose={() => setPendingTpl(null)} title={`Use “${pendingTpl?.name ?? ''}”?`} size="sm">
        <p className="text-sm text-ink-600">This replaces the subject and message you’ve written.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setPendingTpl(null)}>Keep mine</Button>
          <Button type="button" onClick={() => pendingTpl && applyTemplate(pendingTpl)} autoFocus>Replace</Button>
        </div>
      </Modal>
      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save as template" size="sm">
        <label htmlFor="tpl-name" className="label">Template name</label>
        <input id="tpl-name" className="input" maxLength={60} value={tplName} onChange={(e) => setTplName(e.target.value)} autoFocus
          onKeyDown={(e) => { if (e.key === 'Enter' && tplName.trim()) { e.preventDefault(); void doSaveTemplate(!currentMine); } }} />
        <p className="mt-1.5 text-xs text-ink-500">Saves the subject and message. Keep [Blanks] in it to fill each time.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setSaveOpen(false)}>Cancel</Button>
          {currentMine && <Button type="button" variant="secondary" loading={tplBusy} disabled={!tplName.trim()} onClick={() => doSaveTemplate(true)}>Save as new</Button>}
          <Button type="button" loading={tplBusy} disabled={!tplName.trim()} onClick={() => doSaveTemplate(!currentMine)}>
            <Bookmark className="h-4 w-4" /> {currentMine ? `Update “${currentMine.name.slice(0, 18)}”` : 'Save'}
          </Button>
        </div>
      </Modal>
      <Modal open={!!delTpl} onClose={() => setDelTpl(null)} title={`Delete “${delTpl?.name ?? ''}”?`} size="sm">
        <p className="text-sm text-ink-600">The template is removed. Emails already sent aren’t affected.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setDelTpl(null)}>Cancel</Button>
          <Button type="button" variant="danger" onClick={doDeleteTemplate} autoFocus>Delete</Button>
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-line-soft px-5 py-2.5">
      <label htmlFor={htmlFor} className="mail-label">{label}</label>
      {children}
    </div>
  );
}

function ToolBtn({ label, onClick, disabled, active, children }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={active}
      className={`tool-btn inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40 ${active ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:bg-subtle hover:text-ink'}`}>
      {children}
    </button>
  );
}

function MenuItem({ icon, label, sub, active, onClick }: { icon: ReactNode; label: string; sub: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-start gap-3 px-3.5 py-2 text-left transition-colors hover:bg-subtle ${active ? 'text-brand-800' : 'text-ink'}`}>
      <span className="mt-0.5 text-ink-500">{icon}</span>
      <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-ink-500">{sub}</span></span>
    </button>
  );
}

/** How the email will look in the recipient's inbox. */
function Preview({ subject, body, name, atts }: { subject: string; body: string; name: string; atts: Att[] }) {
  const first = name.split(' ')[0];
  const fill = (s: string) => s.replace(/\{\s*first_name\s*\}/gi, first).replace(/\{\s*name\s*\}/gi, name);
  const paras = fill(body).trim().split(/\n{2,}/).filter(Boolean);
  return (
    <div className="panel-in bg-[#F5F5F4] px-4 py-6 sm:px-8">
      <p className="mb-3 text-center text-xs text-[#78716C]">Previewing as <strong className="font-semibold text-[#44403C]">{name}</strong></p>
      <div className="mx-auto max-w-[560px] overflow-hidden rounded-[10px] border border-[#E7E5E4] bg-white text-[#1C1917] shadow-sm">
        <div className="border-b border-[#F0EEEC] px-7 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="EditSimple" className="h-7 w-auto" />
        </div>
        <div className="px-7 pb-4 pt-5">
          <p className="mb-4 text-[17px] font-semibold leading-snug">{fill(subject) || <span className="text-[#A8A29E]">No subject</span>}</p>
          {paras.length ? paras.map((p, i) => (
            <p key={i} className="mb-3.5 whitespace-pre-line text-[15px] leading-relaxed">{p}</p>
          )) : <p className="text-[15px] text-[#A8A29E]">Nothing written yet.</p>}
          {atts.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F0EEEC] pt-4">
              {atts.map((a) => <span key={a.key} className="inline-flex items-center gap-1.5 rounded-md border border-[#E7E5E4] px-2 py-1 text-xs text-[#44403C]"><Paperclip className="h-3 w-3" /> {a.name}</span>)}
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-[#A8A29E]">Sent from EditSimple HR.</p>
    </div>
  );
}
