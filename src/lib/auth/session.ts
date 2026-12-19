import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg, withRlsUser } from '@/lib/db/local-pg';
import { assertPermission, type PermissionKey } from '@/lib/permissions/rbac';
import type { FarmSummary, SessionContext, UserProfile, UserRoleCode } from '@/types/domain';
import {
  ACTIVE_FARM_COOKIE,
  hashPasswordLocal,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
  verifyLocalSessionToken,
  verifyPasswordLocal,
  type LocalTokenPayload,
  type LocalTokenRegistrationMeta,
} from '@/lib/auth/token';

export {
  ACTIVE_FARM_COOKIE,
  hashPasswordLocal,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
  verifyLocalSessionToken,
  verifyPasswordLocal,
  type LocalTokenPayload,
  type LocalTokenRegistrationMeta,
};

async function rehydrateRegisteredDemoUserIfNeeded(
  verified: LocalTokenPayload
): Promise<void> {
  if (!verified.reg) return;
  const pg = await getLocalPg();
  const existing = await pg.query('SELECT id FROM public.profiles WHERE id = $1', [verified.sub]);
  if (existing.rows.length > 0) return;

  const { fullName, farmId, farmCode, farmName, province, regencyCity } = verified.reg;
  await pg.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO auth.users (id, email, raw_user_meta_data)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [verified.sub, verified.email, JSON.stringify({ full_name: fullName })]
    );
    await tx.query(
      `INSERT INTO public.profiles (id, email, full_name, default_farm_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [verified.sub, verified.email, fullName, farmId]
    );
    await tx.query(
      `INSERT INTO public.farms
        (id, code, name, owner_name, owner_user_id, address, province, regency_city, district, village, is_demo, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Kecamatan Utama', 'Desa Utama', FALSE, $5)
       ON CONFLICT (id) DO NOTHING`,
      [farmId, farmCode, farmName, fullName, verified.sub, `${regencyCity}, ${province}`, province, regencyCity]
    );
    await tx.query(
      `INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
       VALUES ($1, $2, 'owner', TRUE)
       ON CONFLICT (farm_id, user_id) DO NOTHING`,
      [farmId, verified.sub]
    );
  });
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const cookieStore = await cookies();
  const preferredFarmCookie = cookieStore.get(ACTIVE_FARM_COOKIE)?.value;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    const profile: UserProfile = profileData ?? {
      id: user.id,
      email: user.email ?? '',
      full_name: (user.user_metadata?.full_name as string | undefined) ?? user.email ?? 'Pengguna',
      phone: null,
      avatar_url: null,
      preferred_timezone: 'Asia/Makassar',
      preferred_language: 'id',
      default_farm_id: null,
    };

    const { data: memberships } = await supabase
      .from('farm_members')
      .select('role_code, farms(*)')
      .eq('user_id', user.id)
      .eq('is_active', true);

    const farms: Array<FarmSummary & { role_code: UserRoleCode }> = (memberships ?? [])
      .map((m) => {
        const f = Array.isArray(m.farms) ? m.farms[0] : m.farms;
        if (!f) return null;
        return {
          ...(f as FarmSummary),
          role_code: m.role_code as UserRoleCode,
        };
      })
      .filter((x): x is FarmSummary & { role_code: UserRoleCode } => x !== null);

    const activeFarm =
      farms.find((f) => f.id === preferredFarmCookie) ??
      farms.find((f) => f.id === profile.default_farm_id) ??
      farms[0] ??
      null;

    return {
      user: profile,
      activeFarm,
      farms,
      activeRole: activeFarm?.role_code ?? null,
      backendMode: 'supabase_cloud',
    };
  }

  // Mode Demonstrasi Lokal dengan PostgreSQL PGlite + RLS
  const token = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  const verified = verifyLocalSessionToken(token);
  if (!verified) return null;

  await rehydrateRegisteredDemoUserIfNeeded(verified);

  const pg = await getLocalPg();
  return withRlsUser(pg, verified.sub, async (tx) => {
    const profRes = await tx.query<UserProfile>(
      `SELECT id, email, full_name, phone, avatar_url, preferred_timezone, preferred_language, default_farm_id
       FROM public.profiles
       WHERE id = $1`,
      [verified.sub]
    );
    if (profRes.rows.length === 0) return null;
    const profile = profRes.rows[0];

    const farmsRes = await tx.query<FarmSummary & { role_code: UserRoleCode }>(
      `SELECT f.id, f.code, f.name, f.owner_name, f.owner_user_id, f.address,
              f.province, f.regency_city, f.district, f.village, f.contact_phone,
              f.area_sqm::float AS area_sqm, f.is_active, f.is_demo, f.version,
              f.created_at::text, f.updated_at::text, fm.role_code
       FROM public.farm_members fm
       JOIN public.farms f ON f.id = fm.farm_id
       WHERE fm.user_id = $1 AND fm.is_active = TRUE
       ORDER BY f.created_at ASC`,
      [verified.sub]
    );

    const farms = farmsRes.rows;
    const activeFarm =
      farms.find((f) => f.id === preferredFarmCookie) ??
      farms.find((f) => f.id === profile.default_farm_id) ??
      farms[0] ??
      null;

    return {
      user: profile,
      activeFarm,
      farms,
      activeRole: activeFarm?.role_code ?? null,
      backendMode: 'local_postgres_demo',
    };
  });
}

export async function requirePageSession(): Promise<SessionContext> {
  const session = await getSessionContext();
  if (!session) {
    redirect('/login?reauth=1');
  }
  return session;
}

export async function requireApiSession(requiredPermission?: PermissionKey): Promise<{
  session: SessionContext;
  farmId: string;
  role: UserRoleCode;
}> {
  const session = await getSessionContext();
  if (!session) {
    const err = new Error('Sesi autentikasi tidak valid atau telah berakhir.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }
  if (!session.activeFarm || !session.activeRole) {
    const err = new Error('Belum ada peternakan aktif yang dipilih untuk pengguna ini.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (requiredPermission) {
    assertPermission(session.activeRole, requiredPermission);
  }
  return {
    session,
    farmId: session.activeFarm.id,
    role: session.activeRole,
  };
}
