import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg, withRlsUser } from '@/lib/db/local-pg';
import { assertPermission, type PermissionKey } from '@/lib/permissions/rbac';
import type {
  FarmSummary,
  SessionContext,
  UserProfile,
  UserRoleCode,
  WorkspaceSetupIssue,
} from '@/types/domain';
import {
  ACTIVE_FARM_COOKIE,
  FORCE_DEMO_COOKIE,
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
  FORCE_DEMO_COOKIE,
  hashPasswordLocal,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
  verifyLocalSessionToken,
  verifyPasswordLocal,
  type LocalTokenPayload,
  type LocalTokenRegistrationMeta,
};

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === 'PGRST205' || err.code === '42P01' || err.code === 'PGRST204') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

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
  const forceLocalDemo = cookieStore.get(FORCE_DEMO_COOKIE)?.value === '1';

  if (isSupabaseConfigured() && !forceLocalDemo) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const metaFullName =
      (user.user_metadata?.full_name as string | undefined)?.trim() ||
      user.email?.split('@')[0] ||
      'Pengguna FarmTrack';
    const metaFarmName =
      (user.user_metadata?.farm_name as string | undefined)?.trim() ||
      `Unit Peternakan ${metaFullName}`;
    const metaProvince =
      (user.user_metadata?.province as string | undefined)?.trim() || 'Sulawesi Selatan';
    const metaRegency =
      (user.user_metadata?.regency_city as string | undefined)?.trim() || 'Makassar';

    const fallbackProfile: UserProfile = {
      id: user.id,
      email: user.email ?? '',
      full_name: metaFullName,
      phone: null,
      avatar_url: null,
      preferred_timezone: 'Asia/Makassar',
      preferred_language: 'id',
      default_farm_id: null,
    };

    let setupIssue: WorkspaceSetupIssue | null = null;

    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (isMissingSchemaError(profileError)) {
      return {
        user: fallbackProfile,
        activeFarm: null,
        farms: [],
        activeRole: null,
        backendMode: 'supabase_cloud',
        setupIssue: {
          kind: 'supabase_schema_missing',
          detail:
            profileError?.message ??
            'Tabel skema database FarmTrack belum ditemukan pada proyek Supabase Cloud Anda.',
        },
      };
    }

    let profile: UserProfile = (profileData as UserProfile | null) ?? fallbackProfile;
    if (!profileData && !profileError) {
      const { data: upsertedProfile } = await supabase
        .from('profiles')
        .upsert({
          id: user.id,
          email: user.email ?? `${user.id}@farmtrack.local`,
          full_name: metaFullName,
        })
        .select('*')
        .maybeSingle();
      if (upsertedProfile) {
        profile = upsertedProfile as UserProfile;
      }
    }

    const fetchMemberships = async () => {
      const { data: memberRows, error: memberErr } = await supabase
        .from('farm_members')
        .select('farm_id, role_code')
        .eq('user_id', user.id)
        .eq('is_active', true);

      if (isMissingSchemaError(memberErr)) {
        setupIssue = {
          kind: 'supabase_schema_missing',
          detail:
            memberErr?.message ??
            'Tabel farm_members belum ditemukan pada proyek Supabase Cloud Anda.',
        };
        return [] as Array<FarmSummary & { role_code: UserRoleCode }>;
      }

      if (!memberRows || memberRows.length === 0) {
        return [] as Array<FarmSummary & { role_code: UserRoleCode }>;
      }

      const farmIds = memberRows.map((m) => String(m.farm_id));
      const { data: farmRows } = await supabase.from('farms').select('*').in('id', farmIds);
      const roleByFarmId = new Map(
        memberRows.map((m) => [String(m.farm_id), m.role_code as UserRoleCode])
      );

      return (farmRows ?? []).map((f) => ({
        ...(f as FarmSummary),
        role_code: roleByFarmId.get(String((f as FarmSummary).id)) ?? 'owner',
      }));
    };

    let farms = await fetchMemberships();

    // Auto-provisioning peternakan pertama bagi pengguna Supabase Auth yang baru terkonfirmasi emailnya
    if (farms.length === 0 && !setupIssue) {
      const rpcRes = await supabase.rpc('ensure_my_default_farm', {
        p_farm_name: metaFarmName,
        p_province: metaProvince,
        p_regency_city: metaRegency,
      });

      if (rpcRes.error) {
        // Fallback apabila migrasi 0003 (RPC ensure_my_default_farm) belum dijalankan pada Supabase Cloud
        const { data: existingOwnedFarm } = await supabase
          .from('farms')
          .select('id')
          .eq('owner_user_id', user.id)
          .limit(1)
          .maybeSingle();

        let targetFarmId = existingOwnedFarm?.id as string | undefined;

        if (!targetFarmId) {
          const farmCode = `FT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const { data: createdFarm, error: createFarmErr } = await supabase
            .from('farms')
            .insert({
              code: farmCode,
              name: metaFarmName,
              owner_name: profile.full_name,
              owner_user_id: user.id,
              address: `${metaRegency}, ${metaProvince}`,
              province: metaProvince,
              regency_city: metaRegency,
              district: 'Kecamatan Utama',
              village: 'Desa Utama',
              is_demo: false,
              created_by: user.id,
            })
            .select('id')
            .maybeSingle();

          if (isMissingSchemaError(createFarmErr)) {
            setupIssue = {
              kind: 'supabase_schema_missing',
              detail: createFarmErr?.message ?? 'Tabel farms belum tersedia di Supabase Cloud.',
            };
          } else if (createdFarm?.id) {
            targetFarmId = String(createdFarm.id);
          }
        }

        if (targetFarmId && !setupIssue) {
          const { error: linkErr } = await supabase.from('farm_members').upsert(
            {
              farm_id: targetFarmId,
              user_id: user.id,
              role_code: 'owner',
              is_active: true,
            },
            { onConflict: 'farm_id,user_id' }
          );

          if (linkErr) {
            setupIssue = {
              kind:
                linkErr.code === '23503' ? 'supabase_roles_missing' : 'no_active_farm',
              detail:
                linkErr.code === '23503'
                  ? 'Tabel referensi public.roles di Supabase Cloud masih kosong. Jalankan migrasi 0003_reference_seed_and_auth_trigger.sql atau seed.sql pada Supabase SQL Editor.'
                  : linkErr.message,
            };
          } else {
            await supabase
              .from('profiles')
              .update({ default_farm_id: targetFarmId })
              .eq('id', user.id);
          }
        }
      }

      if (!setupIssue) {
        farms = await fetchMemberships();
      }
    }

    const activeFarm =
      farms.find((f) => f.id === preferredFarmCookie) ??
      farms.find((f) => f.id === profile.default_farm_id) ??
      farms[0] ??
      null;

    if (!activeFarm && !setupIssue) {
      setupIssue = {
        kind: 'no_active_farm',
        detail: 'Akun Anda belum terhubung ke unit peternakan aktif.',
      };
    }

    return {
      user: profile,
      activeFarm,
      farms,
      activeRole: activeFarm?.role_code ?? null,
      backendMode: 'supabase_cloud',
      setupIssue,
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
      setupIssue: activeFarm
        ? null
        : {
            kind: 'no_active_farm',
            detail: 'Belum ada peternakan aktif untuk akun demonstrasi ini.',
          },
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

export async function requireApiSession(
  requiredPermission?: PermissionKey,
  options?: { allowWithoutFarm?: boolean }
): Promise<{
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
    if (options?.allowWithoutFarm) {
      return {
        session,
        farmId: '',
        role: 'owner',
      };
    }
    const err = new Error(
      session.setupIssue?.detail ?? 'Belum ada peternakan aktif yang dipilih untuk pengguna ini.'
    );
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
