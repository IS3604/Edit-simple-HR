'use server';

import { revalidatePath } from 'next/cache';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { ActionState } from '@/lib/types';

/** Employee updates their own phone, date of birth and emergency contact. */
export async function updateMyDetails(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireProfile();
  if (!me.employee) return { error: 'Your login isn’t linked to an employee record. Ask a Superadmin.' };
  const s = (k: string) => String(fd.get(k) ?? '').trim();
  const dob = s('date_of_birth');
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { error: 'Enter a valid date of birth.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('update_my_details', {
    p_phone: s('phone'), p_date_of_birth: dob || null,
    p_emergency_name: s('emergency_name'), p_emergency_relation: s('emergency_relation'), p_emergency_phone: s('emergency_phone'),
  });
  if (error) return { error: error.message };
  revalidatePath('/account');
  return { success: 'Your details are saved.' };
}
