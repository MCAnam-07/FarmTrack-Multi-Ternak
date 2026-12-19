import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { registerSchema } from '@/lib/validations/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg } from '@/lib/db/local-pg';
import {
  ACTIVE_FARM_COOKIE,
  FORCE_DEMO_COOKIE,
  hashPasswordLocal,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
} from '@/lib/auth/session';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Data pendaftaran tidak valid.' },
        { status: 400 }
      );
    }

    const { fullName, email, password, farmName, province, regencyCity } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const farmCode = `FT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const cookieStore = await cookies();

    if (isSupabaseConfigured()) {
      cookieStore.delete(FORCE_DEMO_COOKIE);
      cookieStore.delete(LOCAL_SESSION_COOKIE);

      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json({ error: 'Layanan autentikasi belum siap.' }, { status: 500 });
      }
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName,
            farm_name: farmName,
            province,
            regency_city: regencyCity,
          },
        },
      });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message ?? 'Gagal mendaftarkan pengguna baru.' },
          { status: 400 }
        );
      }

      // Apabila proyek Supabase mengaktifkan Confirm Email, sesi belum aktif sampai tautan email diklik
      if (!data.session) {
        return NextResponse.json({
          ok: true,
          userId: data.user.id,
          requiresEmailConfirmation: true,
          message:
            'Pendaftaran berhasil! Silakan periksa kotak masuk email Anda dan klik tautan verifikasi sebelum masuk ke dashboard.',
        });
      }

      const userId = data.user.id;
      await supabase.from('profiles').upsert({
        id: userId,
        email: normalizedEmail,
        full_name: fullName,
      });

      const rpcRes = await supabase.rpc('ensure_my_default_farm', {
        p_farm_name: farmName,
        p_province: province,
        p_regency_city: regencyCity,
      });

      if (rpcRes.error) {
        const { data: farmData } = await supabase
          .from('farms')
          .insert({
            code: farmCode,
            name: farmName,
            owner_name: fullName,
            owner_user_id: userId,
            address: `${regencyCity}, ${province}`,
            province,
            regency_city: regencyCity,
            district: 'Kecamatan Utama',
            village: 'Desa Utama',
            is_demo: false,
            created_by: userId,
          })
          .select('id')
          .maybeSingle();

        if (farmData?.id) {
          await supabase.from('farm_members').upsert(
            {
              farm_id: farmData.id,
              user_id: userId,
              role_code: 'owner',
              is_active: true,
            },
            { onConflict: 'farm_id,user_id' }
          );
          await supabase
            .from('profiles')
            .update({ default_farm_id: farmData.id })
            .eq('id', userId);
        }
      }

      return NextResponse.json({ ok: true, userId, requiresEmailConfirmation: false });
    }

    // Mode Demonstrasi Lokal (PostgreSQL PGlite)
    const pg = await getLocalPg();
    const existing = await pg.query('SELECT id FROM auth.users WHERE LOWER(email) = $1', [
      normalizedEmail,
    ]);
    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: 'Alamat email tersebut sudah terdaftar.' },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const farmId = crypto.randomUUID();
    const passwordHash = hashPasswordLocal(password);

    await pg.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data)
         VALUES ($1, $2, $3, $4::jsonb)`,
        [
          userId,
          normalizedEmail,
          passwordHash,
          JSON.stringify({ full_name: fullName, is_demo: true }),
        ]
      );
      await tx.query(
        `INSERT INTO public.profiles (id, email, full_name)
         VALUES ($1, $2, $3)`,
        [userId, normalizedEmail, fullName]
      );
      await tx.query(
        `INSERT INTO public.farms
          (id, code, name, owner_name, owner_user_id, address, province, regency_city, district, village, is_demo, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Kecamatan Utama', 'Desa Utama', FALSE, $5)`,
        [farmId, farmCode, farmName, fullName, userId, `${regencyCity}, ${province}`, province, regencyCity]
      );
      await tx.query(
        `INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
         VALUES ($1, $2, 'owner', TRUE)`,
        [farmId, userId]
      );
      await tx.query('UPDATE public.profiles SET default_farm_id = $1 WHERE id = $2', [
        farmId,
        userId,
      ]);
      await tx.query(
        `INSERT INTO public.audit_logs (farm_id, actor_user_id, actor_name, entity_type, entity_id, action, after_data)
         VALUES ($1, $2, $3, 'farms', $4, 'create', $5::jsonb)`,
        [farmId, userId, fullName, String(farmId), JSON.stringify({ code: farmCode, name: farmName })]
      );
    });

    const token = signLocalSessionToken(userId, normalizedEmail, 86400 * 7, {
      fullName,
      farmId,
      farmCode,
      farmName,
      province,
      regencyCity,
    });
    cookieStore.set(LOCAL_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 86400 * 7,
    });
    cookieStore.set(ACTIVE_FARM_COOKIE, farmId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 86400 * 30,
    });

    return NextResponse.json({ ok: true, userId, farmId, requiresEmailConfirmation: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mendaftarkan akun.' },
      { status: 500 }
    );
  }
}
