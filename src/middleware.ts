import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  // Server actions (Apply, Grant, Approve…) verify the user themselves inside the action,
  // so skip the extra auth round-trip here — it made every button press slower.
  if (request.method === 'POST' && request.headers.has('next-action')) return NextResponse.next();
  // Scheduled jobs authenticate with CRON_SECRET inside the route.
  if (request.nextUrl.pathname.startsWith('/api/cron/')) return NextResponse.next();
  // Email open-tracking pixel: loaded by mail apps, never signed in.
  if (request.nextUrl.pathname.startsWith('/api/e/')) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session when needed; verifies the JWT (locally with asymmetric keys).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  // Public: sign-in, and the invite link landing page (it signs the person in).
  const isLogin = path.startsWith('/login') || path.startsWith('/auth/confirm');

  if (!signedIn && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|sounds/|icons/|.*\\.(?:png|jpg|svg|ico|webp|wav)$).*)'],
};
