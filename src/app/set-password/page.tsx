import Image from 'next/image';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SetPasswordForm } from './SetPasswordForm';

export const metadata = { title: 'Choose your password' };

export default async function SetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect('/login');
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex justify-center">
          <Image src="/logo.png" alt="EditSimple" width={96} height={58} priority className="h-auto w-24" />
        </div>
        <div className="rounded-xl border border-line bg-white p-7 shadow-card">
          <h1 className="text-lg font-semibold text-ink">Choose your password</h1>
          <p className="mt-1 text-sm text-ink-500">For <strong className="font-medium text-ink">{data.user.email}</strong>. At least 10 characters.</p>
          <div className="mt-6"><SetPasswordForm /></div>
        </div>
      </div>
    </main>
  );
}
