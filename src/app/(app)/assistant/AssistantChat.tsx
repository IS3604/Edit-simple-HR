'use client';
import { Words } from '@/components/motion';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowDown, ArrowUp, CalendarRange, Check, ChevronDown, Database, FileBarChart2, Hourglass, Mail, MessageSquare, MessageSquarePlus, Palmtree, Sparkles, Square, Trash2, Wallet, Zap, type LucideIcon } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { Source } from '@/lib/assistant/agent';
import { deleteAllChats, deleteChat } from './actions';
import { ActionCard, type Proposal } from './ActionCard';
import { DoneCard, ModeSwitch, type Done } from './AutoMode';
import { rehypeWords } from './rehype-words';

export type Msg = { id: string; role: 'user' | 'assistant'; content: string; sources?: Source[]; error?: boolean; steps?: number; cached?: boolean; proposals?: Proposal[]; done?: Done[] };
type Chat = { id: string; title: string; updated_at: string };

/** Safe rendering: only in-app links; no images (they could leak data via the URL). */
const mdProps = {
  remarkPlugins: [remarkGfm],
  disallowedElements: ['img', 'iframe', 'script', 'style'],
  unwrapDisallowed: true,
  components: {
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) =>
      href && href.startsWith('/') && !href.startsWith('//')
        ? <Link href={href}>{children}</Link>
        : <span>{children}</span>,
  },
};

/** Live answer: each arriving word fades in. */
const mdLive = { ...mdProps, rehypePlugins: [[rehypeWords, {}]] as never };
/** Instant / cached answer: words reveal in a quick wave. */
const mdReveal = { ...mdProps, rehypePlugins: [[rehypeWords, { stagger: true }]] as never };

/** Survives the page remount Next.js does when ?c= changes, so the chat on screen is never lost. */
const memory = new Map<string, Msg[]>();
const pick = (id: string | null, server: Msg[]) => {
  const mem = id ? memory.get(id) : undefined;
  return mem && mem.length > server.length ? mem : server;
};

const SUGGESTIONS: { q: string; label: string; icon: LucideIcon; tone: string }[] = [
  { q: 'Who is on leave or WFH this week?', label: 'This week', icon: CalendarRange, tone: 'bg-sky-50 text-sky-700' },
  { q: 'Show me pending requests that need my decision', label: 'Decisions', icon: Hourglass, tone: 'bg-amber-50 text-amber-800' },
  { q: 'Which employees have the most unpaid days this year?', label: 'Unpaid leave', icon: Wallet, tone: 'bg-red-50 text-red-700' },
  { q: 'Who has more than 15 EL?', label: 'Balances', icon: Palmtree, tone: 'bg-violet-50 text-violet-700' },
  { q: 'Leave report for last month by employee', label: 'Reports', icon: FileBarChart2, tone: 'bg-emerald-50 text-emerald-700' },
  { q: 'Draft a polite email reminding the team to plan December leave', label: 'Write', icon: Mail, tone: 'bg-brand-50 text-brand-700' },
];

function Avatar({ working = false }: { working?: boolean }) {
  return (
    <span className={`ai-avatar relative mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white ${working ? 'ai-avatar-glow' : ''}`}>
      <Sparkles className={`h-3.5 w-3.5 ${working ? 'ai-spark' : ''}`} />
    </span>
  );
}

function SourceChips({ sources, steps }: { sources: Source[]; steps?: number }) {
  const [open, setOpen] = useState(false);
  if (!sources.length) return null;
  const uniq = [...new Map(sources.map((s) => [s.label + JSON.stringify(s.args), s])).values()];
  return (
    <div className="mt-3 border-t border-line pt-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1.5 text-2xs font-medium text-ink-500 hover:text-ink">
        <Check className="h-3 w-3 text-emerald-600" />
        Checked {uniq.length} source{uniq.length === 1 ? '' : 's'}{steps ? ` in ${steps} step${steps === 1 ? '' : 's'}` : ''}
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-2 flex animate-fade-in flex-wrap gap-1.5">
          {uniq.map((s, i) => {
            const detail = Object.entries(s.args).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${v}`).join(' · ');
            return (
              <span key={i} className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-1.5 py-0.5 text-2xs text-ink-600">
                <Database className="h-2.5 w-2.5 text-ink-500" />{s.label}{detail && <span className="text-ink-500"> · {detail}</span>}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Seconds since the question was sent. */
function Elapsed({ since }: { since: number }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  return <span className="num text-2xs text-ink-500">{s}s</span>;
}

/**
 * While the AI works: a glowing orb and the current step (shimmering), the steps already done
 * ticked off underneath, and a few soft placeholder lines where the answer will appear.
 */
function Thinking({ step, trail, since }: { step: string; trail: string[]; since: number }) {
  return (
    <div aria-live="polite" aria-busy="true">
      <div className="flex items-center gap-2.5">
        <span className="ai-orb" aria-hidden />
        <span key={step} className="ai-shimmer text-[13px] font-medium">{step || 'Thinking'}</span>
        <Elapsed since={since} />
      </div>
      {trail.length > 0 && (
        <ol className="mt-2.5 space-y-1 pl-[26px]">
          {trail.map((t) => (
            <li key={t} className="ai-step-in flex items-center gap-1.5 text-xs text-ink-500">
              <Check className="h-3 w-3 text-emerald-600" aria-hidden />{t}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 space-y-2 pl-[26px]" aria-hidden>
        <div className="shimmer h-2.5 w-[92%] rounded-full" />
        <div className="shimmer h-2.5 w-[78%] rounded-full" />
        <div className="shimmer h-2.5 w-[55%] rounded-full" />
      </div>
    </div>
  );
}

export function AssistantChat({ chatId, chats, initialMessages, firstName, setupError, mode = 'manual' }: {
  chatId: string | null; chats: Chat[]; initialMessages: Msg[]; firstName: string; setupError: string | null; mode?: 'manual' | 'smart' | 'auto';
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(() => pick(chatId, initialMessages));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const [stepN, setStepN] = useState(0);
  const [trail, setTrail] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [draft, setDraft] = useState('');
  const anim = useRef<{ id: string; kind: 'landed' | 'reveal' } | null>(null);
  const [currentId, setCurrentId] = useState(chatId);
  const [confirm, setConfirm] = useState<{ id: string | 'all'; title: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Switch chats only when the user opens a different chat — never wipe the one on screen
  // just because the server re-rendered (e.g. after saving a new chat).
  const shownId = useRef(chatId);
  useEffect(() => {
    if (chatId === shownId.current) return;
    shownId.current = chatId;
    if (chatId !== currentId || !chatId) { setMessages(pick(chatId, initialMessages)); setCurrentId(chatId); }
  }, [chatId, initialMessages, currentId]);
  useEffect(() => { if (currentId) memory.set(currentId, messages); }, [currentId, messages]);
  const msgRef = useRef(messages);
  msgRef.current = messages;

  // Scroll inside the chat box only (never the whole page). Follow new text unless the user scrolled up to read.
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const stick = useRef(true);
  const scrollToBottom = (smooth = false) => {
    const el = scrollRef.current; if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    stick.current = true; setAtBottom(true);
  };
  const onScroll = () => {
    const el = scrollRef.current; if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stick.current = near; setAtBottom(near);
  };
  useEffect(() => { if (stick.current) scrollToBottom(); }, [messages, step, draft]);
  useEffect(() => { scrollToBottom(); }, [currentId]);
  useEffect(() => { boxRef.current?.focus(); }, []);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput('');
    if (boxRef.current) boxRef.current.style.height = 'auto';
    msgRef.current = [...msgRef.current, { id: `u${Date.now()}`, role: 'user', content: q }];
    setMessages(msgRef.current);
    stick.current = true;
    setBusy(true); setStep('Thinking'); setStepN(0); setDraft(''); setTrail([]); setStartedAt(Date.now());
    const ctrl = new AbortController(); abortRef.current = ctrl;
    let steps = 0;
    let streamed = false;
    const proposals: Proposal[] = [];
    const autoDone: Done[] = [];
    const fail = (message: string) => setMessages((m) => [...m, { id: `e${Date.now()}`, role: 'assistant', content: message, error: true }]);
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({
          chatId: currentId, message: q,
          history: msgRef.current.slice(0, -1).filter((m) => !m.error).slice(-16).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null);
        fail(j?.error ?? 'Something went wrong. Try again.');
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === 'step') {
            steps++;
            setStep((prev) => { if (prev && prev !== 'Thinking') setTrail((t) => (t[t.length - 1] === prev ? t : [...t, prev].slice(-4))); return ev.text; });
            setStepN(steps);
          }
          else if (ev.type === 'delta') { streamed = true; setDraft((d) => d + ev.text); }
          else if (ev.type === 'reset') { streamed = false; setDraft(''); }
          else if (ev.type === 'action') proposals.push(ev.proposal);
          else if (ev.type === 'action_done') autoDone.push({ proposal: ev.proposal, result: ev.result });
          else if (ev.type === 'error') fail(ev.message);
          else if (ev.type === 'done') {
            const aid = `a${Date.now()}`;
            anim.current = { id: aid, kind: streamed ? 'landed' : 'reveal' };
            const next: Msg[] = [...msgRef.current, { id: aid, role: 'assistant', content: ev.text, sources: ev.sources, cached: ev.cached, proposals: proposals.length ? proposals : undefined, done: autoDone.length ? autoDone : undefined }];
            msgRef.current = next; setMessages(next);
            memory.set(ev.chatId, next);
            if (ev.saveError) fail(`Answer shown, but it couldn’t be saved to this chat: ${ev.saveError}`);
            // Don't change the URL here: Next.js remounts the page when ?c= changes, which would
            // reset the conversation on screen. The chat is saved and appears under Recent.
            if (!currentId) setCurrentId(ev.chatId);
            router.refresh();
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') fail('Connection lost. Try again.');
      else setMessages((m) => [...m, { id: `s${Date.now()}`, role: 'assistant', content: '_Stopped._', error: false }]);
    } finally {
      setBusy(false); setStep(''); setDraft(''); abortRef.current = null;
    }
  }

  async function doDelete() {
    if (!confirm) return;
    setDeleting(true);
    if (confirm.id === 'all') await deleteAllChats(); else await deleteChat(confirm.id);
    setDeleting(false);
    const wasCurrent = confirm.id === 'all' || confirm.id === currentId;
    setConfirm(null);
    if (confirm.id === 'all') memory.clear(); else memory.delete(confirm.id);
    if (wasCurrent) { setMessages([]); setCurrentId(null); shownId.current = null; router.push('/assistant'); } else router.refresh();
  }

  const bucket = (iso: string) => {
    const days = (Date.now() - new Date(iso).getTime()) / 86_400_000;
    return days < 1 ? 'Today' : days < 7 ? 'This week' : days < 31 ? 'This month' : 'Older';
  };
  const list = (
    <ul className="space-y-0.5">
      {chats.length === 0 && <li className="px-2.5 py-6 text-center text-xs text-ink-500">No chats yet.<br />Ask your first question.</li>}
      {chats.map((c, i) => (
        <li key={c.id} className="group relative">
          {(i === 0 || bucket(chats[i - 1].updated_at) !== bucket(c.updated_at)) && (
            <p className={`px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-500 ${i ? 'pt-3' : ''}`}>{bucket(c.updated_at)}</p>
          )}
          <Link href={`/assistant?c=${c.id}`}
            className={`flex items-center gap-2 truncate rounded-lg py-2 pl-2.5 pr-9 text-[13px] transition-colors ${c.id === currentId ? 'bg-white font-medium text-ink shadow-xs ring-1 ring-line' : 'text-ink-600 hover:bg-white/70 hover:text-ink dark:hover:bg-white/[.04]'}`}>
            <MessageSquare className={`h-3.5 w-3.5 shrink-0 ${c.id === currentId ? 'text-brand-600' : 'text-ink-500'}`} aria-hidden />
            <span className="truncate">{c.title}</span>
          </Link>
          <button type="button" onClick={() => setConfirm({ id: c.id, title: c.title })} aria-label={`Delete chat: ${c.title}`} title="Delete chat"
            className="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-ink-500 opacity-100 transition-opacity hover:bg-red-50 hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
      {/* Chat list (desktop) */}
      <aside className="ai-side hidden rounded-xl border border-line p-3 lg:flex lg:h-[calc(100dvh-7.5rem)] lg:flex-col">
        <Link href="/assistant" className="send-btn mb-4 flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
          <MessageSquarePlus className="h-4 w-4" /> New chat
        </Link>
        <div className="mb-1.5 flex items-center justify-between px-2">
          <p className="text-[13px] font-semibold text-ink">Your chats</p>
          {chats.length > 0 && (
            <button type="button" onClick={() => setConfirm({ id: 'all', title: '' })} className="text-2xs font-medium text-ink-500 hover:text-red-600">Delete all</button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">{list}</div>
      </aside>

      {/* Conversation */}
      <section className="flex h-[calc(100dvh-9rem)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card lg:h-[calc(100dvh-7.5rem)]">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Avatar />
            <div>
              <h1 className="text-[15px] font-semibold text-ink">Ask HR AI</h1>
              <p className="flex items-center gap-1.5 text-2xs text-ink-500"><span className="relative flex h-1.5 w-1.5"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/60" /><span className="relative h-1.5 w-1.5 rounded-full bg-emerald-500" /></span><span className="sm:hidden">Live HR data</span><span className="hidden sm:inline">Connected to live HR data · Superadmin only</span></p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <ModeSwitch initial={mode} />
            {currentId && (
              <button type="button" onClick={() => setConfirm({ id: currentId, title: chats.find((c) => c.id === currentId)?.title ?? 'this chat' })}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-xs font-medium text-ink-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600">
                <Trash2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Delete chat</span>
              </button>
            )}
            <Link href="/assistant" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-2.5 text-xs font-medium text-ink hover:bg-zinc-50 lg:hidden">
              <MessageSquarePlus className="h-3.5 w-3.5" /> New
            </Link>
          </div>
        </header>

        {/* Chat list (mobile) */}
        {chats.length > 0 && (
          <details className="group border-b border-line bg-white px-4 py-2 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-medium text-ink-600">
              Recent chats ({chats.length}) <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-2">{list}
              <button type="button" onClick={() => setConfirm({ id: 'all', title: '' })} className="mt-2 px-2.5 text-xs font-medium text-red-600">Delete all chats</button>
            </div>
          </details>
        )}

        <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain px-4 py-6 sm:px-6">
          {setupError && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">{setupError}</p>}
          {messages.length === 0 && !busy ? (
            <div className="ai-empty relative mx-auto max-w-2xl pt-4 text-center sm:pt-8">
              <div className="ai-aura" aria-hidden />
              <span className="ai-hero-orb relative mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl text-white">
                <Sparkles className="h-6 w-6" />
              </span>
              <h2 className="relative text-[24px] font-semibold tracking-[-0.02em] text-ink"><Words text={`Hi ${firstName}, what do you want to know?`} /></h2>
              <p className="relative mx-auto mt-2 max-w-md text-sm text-ink-500">Ask about any employee, leave, balances, requests, grants or holidays. I look everything up in your live data, no guessing.</p>
              <div className="relative mt-7 grid gap-2.5 text-left sm:grid-cols-2">
                {SUGGESTIONS.map((s, i) => {
                  const Icon = s.icon;
                  return (
                    <button key={s.q} type="button" onClick={() => send(s.q)} style={{ animationDelay: `${120 + i * 60}ms` }}
                      className="ai-step-in lift group flex items-start gap-3 rounded-xl border border-line bg-white px-3.5 py-3 text-left transition-colors hover:border-brand-200">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${s.tone}`}><Icon className="h-4 w-4" aria-hidden /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-500">{s.label}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-ink-700 group-hover:text-ink">{s.q}</span>
                      </span>
                      <ArrowUp className="mt-1 h-3.5 w-3.5 shrink-0 rotate-45 text-brand-600 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((m) => m.role === 'user' ? (
                <div key={m.id} className="ai-msg-in flex justify-end">
                  <div className="ai-user max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md px-4 py-2.5 text-[14px] text-white">{m.content}</div>
                </div>
              ) : (() => {
                const a = anim.current?.id === m.id ? anim.current.kind : null;
                return (
                <div key={m.id} className={`${a === 'landed' ? '' : 'ai-msg-in'} flex gap-3`}>
                  <Avatar />
                  <div className={`min-w-0 flex-1 rounded-2xl rounded-tl-md border px-4 py-3 shadow-xs ${m.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-line bg-white'} ${a === 'landed' ? 'ai-land' : ''}`}>
                    <div className={`assistant-md text-[14px] leading-relaxed text-ink ${a === 'reveal' ? 'ai-reveal' : ''}`}>
                      <ReactMarkdown {...(a === 'reveal' ? mdReveal : mdProps)}>{m.content}</ReactMarkdown>
                    </div>
                    {m.done?.map((d, i) => <DoneCard key={`d${i}`} done={d} />)}
                    {m.proposals?.map((p, i) => <ActionCard key={i} proposal={p} />)}
                    {m.sources && <SourceChips sources={m.sources} steps={m.steps} />}
                    {m.cached && (
                      <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-2xs font-medium text-emerald-700 ring-1 ring-emerald-100">
                        <Zap className="h-3 w-3" /> Instant answer · no AI tokens used · data unchanged
                      </p>
                    )}
                  </div>
                </div>
                );
              })())}

              {busy && (
                <div className="ai-msg-in flex gap-3">
                  <Avatar working />
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3 shadow-xs">
                    {draft ? (
                      <div className="assistant-md ai-typing text-[14px] leading-relaxed text-ink">
                        <ReactMarkdown {...mdLive}>{draft}</ReactMarkdown>
                      </div>
                    ) : (
                      <Thinking step={stepN === 0 ? 'Thinking' : step} trail={trail} since={startedAt} />
                    )}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>
        {!atBottom && (
          <button type="button" onClick={() => scrollToBottom(true)} aria-label="Jump to latest"
            className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 animate-pop-in items-center gap-1 rounded-full border border-line bg-white/95 px-3 py-1.5 text-xs font-medium text-ink-600 shadow-pop backdrop-blur hover:text-ink">
            <ArrowDown className="h-3.5 w-3.5" /> Latest
          </button>
        )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="ai-composer-wrap p-3 sm:p-4">
          <div className="ai-composer mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-card transition-shadow">
            <textarea ref={boxRef} rows={1} value={input} maxLength={4000}
              onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Ask anything about your team…"
              className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] text-ink outline-none placeholder:text-ink-500" />
            {busy ? (
              <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-white shadow-xs hover:bg-ink-700">
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button type="submit" disabled={!input.trim()} aria-label="Send"
                className="ai-send grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white transition-all active:scale-95 disabled:opacity-40">
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl px-2 text-2xs text-ink-500">Press Enter to send, Shift + Enter for a new line. Answers come from your live HR data.</p>
        </form>
      </section>

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={doDelete} loading={deleting} danger
        title={confirm?.id === 'all' ? 'Delete all chats?' : 'Delete this chat?'} confirmLabel="Delete"
        message={confirm?.id === 'all'
          ? <>All your Ask HR AI chats will be deleted. This can’t be undone.</>
          : <>“{confirm?.title}” and its messages will be deleted. This can’t be undone.</>} />
    </div>
  );
}
