'use server';

import { revalidatePath } from 'next/cache';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { friendlyDbError } from '@/lib/validation/employee';
import { ROLES, type ActionState, type Role } from '@/lib/types';
import { sendInvite } from '@/lib/invite';
import { normalisePrompt } from '@/lib/profile-prompt';

export async function updateUserAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireProfile(['superadmin']);

  const id = String(formData.get('id') ?? '');
  const role = String(formData.get('role') ?? '') as Role;
  const isActive = formData.get('is_active') === 'on';

  if (!id) return { error: 'Missing user.' };
  if (!ROLES.includes(role)) return { error: 'Invalid role.' };
  if (id === me.id && (role !== 'superadmin' || !isActive)) {
    return { error: "You can't change your own role or deactivate yourself." };
  }

  // Runs under RLS — the database rejects this unless the caller is a Superadmin.
  const supabase = await createClient();
  const { data: before } = await supabase.from('profiles').select('is_active, role').eq('id', id).single();
  if (!before) return { error: 'User not found.' };

  if (before.role !== role) {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id).select('id').single();
    if (error) return { error: friendlyDbError(error) };
  }

  if (before.is_active !== isActive) {
    // If the login belongs to an employee, change status through the HR record
    // so pending requests are cancelled and both stay in sync.
    const { data: emp } = await supabase.from('employees').select('id').eq('profile_id', id).maybeSingle();
    const { error } = emp
      ? await supabase.rpc('set_employee_status', { p_employee_id: emp.id, p_status: isActive ? 'active' : 'inactive' })
      : await supabase.from('profiles').update({ is_active: isActive }).eq('id', id).select('id').single();
    if (error) return { error: friendlyDbError(error) };

    const { error: banError } = await createAdminClient().auth.admin.updateUserById(id, {
      ban_duration: isActive ? 'none' : '876000h',
    });
    if (banError) return { error: 'Saved, but sign-in access could not be updated. Try again.' };
  }

  revalidatePath('/users');
  revalidatePath('/employees');
  return { success: 'Access updated.' };
}

/** Emails a one-time "Set a new password" link (for someone who forgot theirs). */
export async function sendResetLink(profileId: string): Promise<{ error?: string; success?: string; link?: string }> {
  const me = await requireProfile(['superadmin']);
  if (profileId === me.id) return { error: 'Change your own password from My account.' };
  const supabase = await createClient();
  const { data: p } = await supabase.from('profiles').select('email, full_name, role, is_active').eq('id', profileId).maybeSingle();
  if (!p) return { error: 'User not found.' };
  if (!p.is_active) return { error: 'This user can’t sign in. Make them active first.' };
  const r = await sendInvite({ email: p.email as string, name: (p.full_name as string) || (p.email as string), role: p.role as Role, reason: 'reset' });
  if (r.sent) return { success: `Password reset link sent to ${p.email}.` };
  return { error: r.error ?? 'Email failed.', link: r.link };
}

/** Superadmin: turn the profile reminder on/off, pick who sees it and which details count. */
export async function saveProfilePrompt(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireProfile(['superadmin']);
  const cfg = normalisePrompt({ enabled: fd.get('enabled') === 'on', roles: fd.getAll('roles').map(String), fields: fd.getAll('fields').map(String) });
  if (cfg.enabled && !cfg.roles.length) return { error: 'Pick at least one group to remind.' };
  if (cfg.enabled && !cfg.fields.length) return { error: 'Pick at least one detail to ask for.' };
  const supabase = await createClient();
  const { error } = await supabase.from('app_settings').update({ profile_prompt: cfg }).eq('id', 1);
  if (error) return { error: error.message.includes('profile_prompt') ? 'Run the latest database update first.' : 'Couldn’t save.' };
  revalidatePath('/users');
  revalidatePath('/', 'layout');
  return { success: cfg.enabled ? 'Reminder saved.' : 'Reminder turned off.' };
}
