import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getLocalPg, withRlsUser } from '@/lib/db/local-pg';
import { assertPermission, type PermissionKey } from '@/lib/permissions/rbac';
import type { FarmSummary, SessionContext, UserProfile, UserRoleCode } from '@/types/domain';

export const LOCAL_SESSION_COOKIE = 'ft_local_session';
export const ACTIVE_FARM_COOKIE = 'ft_active_farm';

function getSigningSecret(): string {
  return (
    process.env.FARMTRACK_LOCAL_SESSION_SECRET?.trim() ||
    'farmtrack-local-demo-hmac-secret-2026-makassar'
  );
}

interface LocalTokenPayload {
  sub: string;
  email: string;
  exp: number;
}

export function signLocalSessionToken(userId: string, email: string, ttlSeconds = 86400 * 7): string {
  const payload: LocalTokenPayload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyLocalSessionToken(token: string | undefined): LocalTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalTokenPayload;
    if (!parsed.sub || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPasswordLocal(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordLocal(plainPassword: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('demo:')) {
    return plainPassword === storedHash.slice(5);
  }
  if (storedHash.startsWith('scrypt:')) {
    const [, salt, hexHash] = storedHash.split(':');
    if (!salt || !hexHash) return false;
    const derived = crypto.scryptSync(plainPassword, salt, 64);
    const storedBuf = Buffer.from(hexHash, 'hex');
    return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf);
  }
  return false;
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
    redirect('/login');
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
