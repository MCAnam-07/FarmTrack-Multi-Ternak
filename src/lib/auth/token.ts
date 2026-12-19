import crypto from 'node:crypto';

export const LOCAL_SESSION_COOKIE = 'ft_local_session';
export const ACTIVE_FARM_COOKIE = 'ft_active_farm';
export const FORCE_DEMO_COOKIE = 'ft_force_local_demo';

function getSigningSecret(): string {
  return (
    process.env.FARMTRACK_LOCAL_SESSION_SECRET?.trim() ||
    'farmtrack-local-demo-hmac-secret-2026-makassar'
  );
}

export interface LocalTokenRegistrationMeta {
  fullName: string;
  farmId: string;
  farmCode: string;
  farmName: string;
  province: string;
  regencyCity: string;
}

export interface LocalTokenPayload {
  sub: string;
  email: string;
  exp: number;
  reg?: LocalTokenRegistrationMeta;
}

export function signLocalSessionToken(
  userId: string,
  email: string,
  ttlSeconds = 86400 * 7,
  reg?: LocalTokenRegistrationMeta
): string {
  const payload: LocalTokenPayload = {
    sub: userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    ...(reg ? { reg } : {}),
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
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as LocalTokenPayload;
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
