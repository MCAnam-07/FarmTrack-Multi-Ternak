import { NextResponse } from 'next/server';
import { forgotPasswordSchema, resetPasswordSchema } from '@/lib/validations/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg } from '@/lib/db/local-pg';
import { getSessionContext, hashPasswordLocal } from '@/lib/auth/session';

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const body = await request.json();

    if (body.action === 'reset') {
      const parsed = resetPasswordSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Input reset kata sandi tidak valid.' },
          { status: 400 }
        );
      }

      if (isSupabaseConfigured()) {
        const supabase = await createSupabaseServerClient();
        if (!supabase) {
          return NextResponse.json({ error: 'Layanan autentikasi belum siap.' }, { status: 500 });
        }
        const { error } = await supabase.auth.updateUser({
          password: parsed.data.newPassword,
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        return NextResponse.json({ ok: true, message: 'Kata sandi berhasil diperbarui.' });
      }

      // Mode Demonstrasi Lokal: izinkan pembaruan kata sandi bagi sesi aktif
      const session = await getSessionContext();
      if (!session) {
        return NextResponse.json(
          {
            error:
              'Pada Mode Demonstrasi Lokal tanpa SMTP eksternal, silakan masuk terlebih dahulu atau gunakan akun demo untuk mengganti kata sandi.',
          },
          { status: 401 }
        );
      }
      const pg = await getLocalPg();
      const hashed = hashPasswordLocal(parsed.data.newPassword);
      await pg.query('UPDATE auth.users SET encrypted_password = $1, updated_at = NOW() WHERE id = $2', [
        hashed,
        session.user.id,
      ]);
      return NextResponse.json({ ok: true, message: 'Kata sandi akun berhasil diperbarui.' });
    }

    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Email tidak valid.' },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json({ error: 'Layanan autentikasi belum siap.' }, { status: 500 });
      }
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email.toLowerCase(), {
        redirectTo: `${url.origin}/reset-password`,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        mode: 'supabase_cloud',
        message: 'Tautan pemulihan kata sandi telah dikirim ke email Anda apabila akun terdaftar.',
      });
    }

    return NextResponse.json({
      ok: true,
      mode: 'local_postgres_demo',
      message:
        'Mode Demonstrasi Lokal aktif (tanpa pengiriman email SMTP eksternal). Untuk akun demo gunakan kata sandi "FarmTrack2026!", atau ubah kata sandi setelah masuk di halaman Reset Kata Sandi / Preferensi.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses permintaan.' },
      { status: 500 }
    );
  }
}
