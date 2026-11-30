import Image from 'next/image';
import { ConfirmForm } from './ConfirmForm';

export const metadata = { title: 'Set up your account' };

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash = '', type = 'recovery' } = await searchParams;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex justify-center">
          <Image src="/logo.png" alt="EditSimple" width={96} height={58} priority className="h-auto w-24" />
        </div>
        <div className="rounded-xl border border-line bg-white p-7 shadow-card">
          <h1 className="text-lg font-semibold text-ink">Set up your HR Portal account</h1>
          <p className="mt-1 text-sm text-ink-500">Continue to choose your own password. You’ll use it with your work email to sign in.</p>
          <div className="mt-6"><ConfirmForm tokenHash={token_hash} type={type} /></div>
        </div>
      </div>
    </main>
  );
}
