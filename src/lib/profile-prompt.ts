/** Profile-completion reminder: settings shape and what counts as "missing". */
export type PromptField = 'date_of_birth' | 'phone' | 'emergency';
export type PromptRole = 'employee' | 'admin' | 'superadmin';
export type ProfilePrompt = { enabled: boolean; roles: PromptRole[]; fields: PromptField[] };

export const PROMPT_DEFAULT: ProfilePrompt = { enabled: true, roles: ['employee', 'admin'], fields: ['date_of_birth', 'phone', 'emergency'] };
export const PROMPT_FIELDS: { key: PromptField; label: string }[] = [
  { key: 'date_of_birth', label: 'Date of birth' },
  { key: 'phone', label: 'Phone number' },
  { key: 'emergency', label: 'Emergency contact' },
];
export const PROMPT_ROLES: { key: PromptRole; label: string }[] = [
  { key: 'employee', label: 'Employees' },
  { key: 'admin', label: 'Admins' },
  { key: 'superadmin', label: 'Superadmins' },
];

export type PersonalDetails = { phone: string | null; date_of_birth: string | null; emergency_name: string | null; emergency_relation?: string | null; emergency_phone: string | null };

export function normalisePrompt(raw: unknown): ProfilePrompt {
  const r = (raw ?? {}) as Partial<ProfilePrompt>;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : PROMPT_DEFAULT.enabled,
    roles: Array.isArray(r.roles) ? r.roles.filter((x): x is PromptRole => PROMPT_ROLES.some((p) => p.key === x)) : PROMPT_DEFAULT.roles,
    fields: Array.isArray(r.fields) ? r.fields.filter((x): x is PromptField => PROMPT_FIELDS.some((p) => p.key === x)) : PROMPT_DEFAULT.fields,
  };
}

/** Which of the required details this person still has to fill in. */
export function missingDetails(d: PersonalDetails, fields: PromptField[]): PromptField[] {
  const blank = (v: string | null | undefined) => !v || !String(v).trim();
  return fields.filter((f) =>
    f === 'date_of_birth' ? !d.date_of_birth
      : f === 'phone' ? blank(d.phone)
        : blank(d.emergency_name) || blank(d.emergency_phone));
}
