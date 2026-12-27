import type { ActionState } from '@/lib/types';

/** Inline error under a form (successes are shown as toasts). */
export function FormMessage({ state }: { state: ActionState }) {
  if (state?.error) return <p role="alert" className="shake rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-700">{state.error}</p>;
  return null;
}
