import { requireProfile } from '@/lib/auth';
import { CATEGORY_LABEL, ROLE_LABEL } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { PasswordChangeForm } from './PasswordChangeForm';
import { NotificationSettings } from './NotificationSettings';
import { DetailsForm } from './DetailsForm';
import { createClient } from '@/lib/supabase/server';
import { FileDown } from 'lucide-react';
import { todayIST } from '@/lib/leave-utils';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const me = await requireProfile();
  const name = me.full_name || me.email;
  let details = null;
  if (me.employee) {
    const supabase = await createClient();
    const { data } = await supabase.from('employees')
      .select('phone, date_of_birth, emergency_name, emergency_relation, emergency_phone').eq('id', me.employee.id).maybeSingle();
    details = data;
  }
  const year = Number(todayIST().slice(0, 4));
  return (
    <>
      <PageHeader title="My account" />
      <div className="grid max-w-4xl items-start gap-6 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <Avatar name={name} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{name}</p>
              <p className="truncate text-sm text-ink-500">{me.email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="brand">{ROLE_LABEL[me.role]}</Badge>
                {me.employee && <Badge>{CATEGORY_LABEL[me.employee.category]}</Badge>}
              </div>
            </div>
          </div>
          <p className="mt-5 border-t border-line pt-4 text-xs text-ink-500">Need to change your name or email? Ask a Superadmin.</p>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Change password" description="At least 10 characters" />
          <div className="p-5"><PasswordChangeForm /></div>
        </Card>
        {details && (
          <Card className="overflow-hidden md:col-span-2">
            <CardHeader title="Personal details" description="Keep these up to date so HR can reach you or your family if needed" />
            <div className="p-5"><DetailsForm details={details} /></div>
          </Card>
        )}
        {me.employee && (
          <Card className="overflow-hidden md:col-span-2">
            <CardHeader title="Leave history" description="Every request, credit and deduction, as a PDF you can save or print" />
            <div className="flex flex-wrap items-center gap-2 p-5">
              {[year, year - 1].map((y) => (
                <a key={y} href={`/api/leave-history?year=${y}`} download className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle">
                  <FileDown className="h-4 w-4" aria-hidden /> {y} PDF
                </a>
              ))}
            </div>
          </Card>
        )}
        <Card className="overflow-hidden md:col-span-2">
          <CardHeader title="Notifications" description="Browser push notifications for this device" />
          <div className="p-5"><NotificationSettings superadmin={me.role === 'superadmin'} /></div>
        </Card>
      </div>
    </>
  );
}
