import { createAdminClient } from '@/lib/supabase/admin';

// 1×1 transparent GIF. Loaded by the recipient's mail app → marks the email opened.
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.gif$/i, '');
  if (UUID.test(token)) {
    try { await createAdminClient().rpc('record_email_open', { p_token: token }); } catch { /* never break the image */ }
  }
  return new Response(new Uint8Array(GIF), {
    headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, no-cache, must-revalidate, private', 'Content-Length': String(GIF.length) },
  });
}
