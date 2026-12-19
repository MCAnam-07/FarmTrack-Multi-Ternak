import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ACTIVE_FARM_COOKIE, getSessionContext } from '@/lib/auth/session';

const switchSchema = z.object({
  farmId: z.string().uuid('ID peternakan tidak valid.'),
});

export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: 'Tidak terautentikasi.' }, { status: 401 });
  }

  const body = await request.json();
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'ID peternakan tidak valid.' }, { status: 400 });
  }

  const allowed = session.farms.some((f) => f.id === parsed.data.farmId);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Anda tidak terdaftar sebagai anggota peternakan tersebut.' },
      { status: 403 }
    );
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_FARM_COOKIE, parsed.data.farmId, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 86400 * 30,
  });

  return NextResponse.json({ ok: true });
}
