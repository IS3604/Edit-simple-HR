'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Cake, Check, HeartHandshake, Phone, X } from 'lucide-react';
import { updateMyDetails } from '@/app/(app)/account/details';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { toast } from '@/components/ui/Toaster';
import type { ActionState } from '@/lib/types';
import type { PersonalDetails, PromptField } from '@/lib/profile-prompt';

const KEY = 'es-profile-prompt';
const META: Record<PromptField, { label: string; why: string; icon: typeof Cake }> = {
  date_of_birth: { label: 'Date of birth', why: 'So the team can wish you on your birthday', icon: Cake },
  phone: { label: 'Phone number', why: 'For urgent work calls only', icon: Phone },
  emergency: { label: 'Emergency contact', why: 'Someone we can call if you need help', icon: HeartHandshake },
};

/**
 * "Complete your profile" popup. Shows each time the portal is opened (once per browser
 * session) until the required details are filled. Closing it hides it until the next visit.
 */
export function ProfilePromptDialog({ name, missing, required, details }: {
  name: string; missing: PromptField[]; required: PromptField[]; details: PersonalDetails;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(updateMyDetails, undefined);
  const panel = useRef<HTMLDivElement>(null);
  const done = required.length - missing.length;

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(KEY) === '1'; } catch { /* storage blocked: show it */ }
    if (seen) return;
    const t = setTimeout(() => setOpen(true), 900); // after the page has settled in
    return () => clearTimeout(t);
  }, []);

  const close = () => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    setOpen(false);
  };

  useEffect(() => {
    if (state?.success) { close(); toast('Thanks! Your profile is up to date.'); router.refresh(); }
  }, [state, router]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('input')?.focus(), 350);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([type=hidden])');
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  const need = (f: PromptField) => missing.includes(f);
  const pct = Math.round((done / required.length) * 100);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="presentation">
      <div className="drawer-fade absolute inset-0 bg-black/45 backdrop-blur-[3px]" onClick={close} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="pp-title" aria-describedby="pp-desc"
        className="prompt-in relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-white shadow-pop sm:max-w-[520px] sm:rounded-2xl">
        {/* header */}
        <div className="prompt-hero relative overflow-hidden px-6 pb-5 pt-6">
          <button type="button" onClick={close} aria-label="Close" className="absolute right-4 top-4 rounded-lg p-1.5 text-ink-500 transition-colors hover:bg-black/5 hover:text-ink dark:hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-3">
            <span className="relative grid h-12 w-12 place-items-center">
              <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" className="stroke-line" />
                <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" strokeLinecap="round" className="prompt-ring stroke-brand-600"
                  strokeDasharray={`${(pct / 100) * 131.9} 131.9`} />
              </svg>
              <span className="num text-[13px] font-semibold text-ink">{pct}%</span>
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-brand-700">Your profile · {done} of {required.length} done</p>
              <h2 id="pp-title" className="text-lg font-semibold tracking-tight text-ink">Hi {name}, a few details are missing</h2>
            </div>
          </div>
          <p id="pp-desc" className="mt-3 text-[13.5px] leading-relaxed text-ink-600">Takes under a minute. Only HR can see your phone and emergency contact.</p>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {required.map((f) => {
              const Icon = META[f].icon;
              const ok = !need(f);
              return (
                <li key={f} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-white text-ink-700 ring-1 ring-line'}`}>
                  {ok ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Icon className="h-3.5 w-3.5 text-brand-600" aria-hidden />}
                  {META[f].label}<span className="sr-only">{ok ? ' (done)' : ' (missing)'}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <form action={action} className="space-y-5 border-t border-line px-6 py-5">
          {/* every field is sent so nothing already saved is wiped */}
          {(need('date_of_birth') || need('phone')) && (
            <div className={`stagger grid gap-4 ${need('date_of_birth') && need('phone') ? 'sm:grid-cols-2' : ''}`}>
              {need('date_of_birth') ? (
                <Field id="pp-dob" label="Date of birth" hint={META.date_of_birth.why}>
                  <input id="pp-dob" name="date_of_birth" type="date" required min="1940-01-01" max="2015-12-31" className="input" defaultValue={details.date_of_birth ?? ''} />
                </Field>
              ) : <input type="hidden" name="date_of_birth" value={details.date_of_birth ?? ''} />}
              {need('phone') ? (
                <Field id="pp-phone" label="Phone" hint={META.phone.why}>
                  <input id="pp-phone" name="phone" type="tel" required autoComplete="tel" placeholder="+91 98765 43210" className="input" defaultValue={details.phone ?? ''} />
                </Field>
              ) : <input type="hidden" name="phone" value={details.phone ?? ''} />}
            </div>
          )}
          {!need('date_of_birth') && !need('phone') && (
            <>
              <input type="hidden" name="date_of_birth" value={details.date_of_birth ?? ''} />
              <input type="hidden" name="phone" value={details.phone ?? ''} />
            </>
          )}
          {need('emergency') ? (
            <fieldset className="rounded-xl border border-line p-4">
              <legend className="-ml-1 px-1 text-[13px] font-semibold text-ink">Emergency contact</legend>
              <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr]">
                <Field id="pp-en" label="Name"><input id="pp-en" name="emergency_name" required className="input" defaultValue={details.emergency_name ?? ''} placeholder="Sunita Rao" /></Field>
                <Field id="pp-er" label="Relation"><input id="pp-er" name="emergency_relation" className="input" defaultValue={details.emergency_relation ?? ''} placeholder="Mother" /></Field>
                <div className="sm:col-span-2">
                  <Field id="pp-ep" label="Their phone"><input id="pp-ep" name="emergency_phone" type="tel" required className="input" defaultValue={details.emergency_phone ?? ''} placeholder="+91 98111 22233" /></Field>
                </div>
              </div>
            </fieldset>
          ) : (
            <>
              <input type="hidden" name="emergency_name" value={details.emergency_name ?? ''} />
              <input type="hidden" name="emergency_relation" value={details.emergency_relation ?? ''} />
              <input type="hidden" name="emergency_phone" value={details.emergency_phone ?? ''} />
            </>
          )}
          <FormMessage state={state?.error ? state : undefined} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <Button type="button" variant="ghost" onClick={close}>Remind me later</Button>
            <Button type="submit" loading={pending}><Check className="h-4 w-4" /> Save details</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
