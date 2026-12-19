import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ACTIVE_FARM_COOKIE, LOCAL_SESSION_COOKIE } from '@/lib/auth/session';

export async function POST() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  const cookieStore = await cookies();
  cookieStore.delete(LOCAL_SESSION_COOKIE);
  cookieStore.delete(ACTIVE_FARM_COOKIE);
  return NextResponse.json({ ok: true });
}
