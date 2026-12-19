import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { loginSchema } from '@/lib/validations/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg } from '@/lib/db/local-pg';
import {
  ACTIVE_FARM_COOKIE,
  FORCE_DEMO_COOKIE,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
  verifyPasswordLocal,
} from '@/lib/auth/session';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const useLocalDemo = Boolean(body.useLocalDemo);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Input login tidak valid.' },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const cookieStore = await cookies();

    if (isSupabaseConfigured() && !useLocalDemo) {
      cookieStore.delete(FORCE_DEMO_COOKIE);
      cookieStore.delete(LOCAL_SESSION_COOKIE);

      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json({ error: 'Layanan autentikasi belum siap.' }, { status: 500 });
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error || !data.user) {
        const msg = error?.message?.toLowerCase().includes('email not confirmed')
          ? 'Alamat email Anda belum dikonfirmasi. Silakan periksa kotak masuk email verifikasi dari Supabase.'
          : 'Email atau kata sandi salah.';
        return NextResponse.json({ error: msg }, { status: 401 });
      }
      return NextResponse.json({ ok: true, userId: data.user.id, mode: 'supabase_cloud' });
    }

    // Mode Demonstrasi Lokal / Sandbox (PostgreSQL PGlite)
    const pg = await getLocalPg();
    const userRes = await pg.query<{
      id: string;
      email: string;
      encrypted_password: string | null;
      default_farm_id: string | null;
      full_name: string;
    }>(
      `SELECT u.id, u.email, u.encrypted_password, p.default_farm_id, p.full_name
       FROM auth.users u
       JOIN public.profiles p ON p.id = u.id
       WHERE LOWER(u.email) = $1`,
      [normalizedEmail]
    );

    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: 'Email atau kata sandi salah.' }, { status: 401 });
    }

    const user = userRes.rows[0];
    if (!verifyPasswordLocal(password, user.encrypted_password)) {
      return NextResponse.json({ error: 'Email atau kata sandi salah.' }, { status: 401 });
    }

    const token = signLocalSessionToken(user.id, user.email);
    cookieStore.set(LOCAL_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 86400 * 7,
    });

    if (isSupabaseConfigured()) {
      cookieStore.set(FORCE_DEMO_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 86400 * 7,
      });
    }

    if (user.default_farm_id) {
      cookieStore.set(ACTIVE_FARM_COOKIE, user.default_farm_id, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 86400 * 30,
      });
    }

    await pg.query(
      `INSERT INTO public.audit_logs (farm_id, actor_user_id, actor_name, entity_type, entity_id, action, metadata)
       VALUES ($1, $2, $3, 'auth', $4, 'login', '{"mode":"local_postgres_demo"}'::jsonb)`,
      [user.default_farm_id, user.id, user.full_name, String(user.id)]
    );

    return NextResponse.json({ ok: true, userId: user.id, mode: 'local_postgres_demo' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses login.' },
      { status: 500 }
    );
  }
}
