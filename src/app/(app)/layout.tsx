import { isStaff, requireProfile } from '@/lib/auth';
import { navFor } from '@/lib/nav';
import { createClient } from '@/lib/supabase/server';
import { Sidebar } from '@/components/Sidebar';
import { NotificationCenter } from '@/components/NotificationCenter';
import { LiveUpdates } from '@/components/LiveUpdates';
import { PageStage } from '@/components/motion';
import { ProfilePromptDialog } from '@/components/ProfilePrompt';
import { missingDetails, normalisePrompt, type PersonalDetails } from '@/lib/profile-prompt';

async function pendingCount() {
  const supabase = await createClient();
  const { count } = await supabase.from('leave_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  return count ?? 0;
}

/** Missing personal details to nag about, per the Superadmin's reminder settings. */
async function profileReminder(role: string, employeeId: string | undefined) {
  if (!employeeId) return null;
  const supabase = await createClient();
  const [{ data: st }, { data: emp }] = await Promise.all([
    supabase.from('app_settings').select('profile_prompt').eq('id', 1).maybeSingle(),
    supabase.from('employees').select('phone, date_of_birth, emergency_name, emergency_relation, emergency_phone').eq('id', employeeId).maybeSingle(),
  ]);
  if (!st || !emp) return null; // e.g. before the 0022 / 0020 updates
  const cfg = normalisePrompt((st as { profile_prompt?: unknown }).profile_prompt);
  if (!cfg.enabled || !cfg.roles.includes(role as never) || !cfg.fields.length) return null;
  const details = emp as PersonalDetails;
  const missing = missingDetails(details, cfg.fields);
  return missing.length ? { missing, required: cfg.fields, details } : null;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Run in parallel (RLS limits employees to their own rows; the count is only shown to staff).
  const [me, pending] = await Promise.all([requireProfile(), pendingCount()]);
  const reminder = await profileReminder(me.role, me.employee?.id).catch(() => null);

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar
        groups={navFor(me.role)}
        user={{ name: me.full_name || me.email, email: me.email, role: me.role }}
        pendingCount={isStaff(me.role) ? pending : 0}
      />
      <main className="relative min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="relative mx-auto max-w-6xl"><PageStage>{children}</PageStage></div>
      </main>
      {reminder && <ProfilePromptDialog name={(me.full_name || me.email).split(' ')[0]} {...reminder} />}
      <NotificationCenter />
      <LiveUpdates />
    </div>
  );
}
