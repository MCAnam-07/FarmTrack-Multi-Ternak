import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isSupabaseConfigured, getSupabaseEnv } from '@/lib/supabase/config';
import {
  FORCE_DEMO_COOKIE,
  LOCAL_SESSION_COOKIE,
  verifyLocalSessionToken,
} from '@/lib/auth/token';

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/images') ||
    pathname === '/manifest.json' ||
    pathname === '/sw.js' ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const isPublicPath = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const forceReauth = searchParams.get('reauth') === '1';
  const forceLocalDemo = request.cookies.get(FORCE_DEMO_COOKIE)?.value === '1';

  if (isSupabaseConfigured() && !forceLocalDemo) {
    let response = NextResponse.next({ request });
    const { url, anonKey } = getSupabaseEnv();
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && !isPublicPath) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      return NextResponse.redirect(loginUrl);
    }
    if (user && isPublicPath && !forceReauth) {
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = '/dashboard';
      return NextResponse.redirect(dashUrl);
    }
    return response;
  }

  // Mode Demonstrasi Lokal: verifikasi tanda tangan HMAC cookie sesi
  const token = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;
  const verified = forceReauth ? null : verifyLocalSessionToken(token);

  if (!verified && !isPublicPath) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  if (verified && (pathname === '/' || (isPublicPath && pathname !== '/reset-password'))) {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = '/dashboard';
    return NextResponse.redirect(dashUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
