import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  ACTIVE_FARM_COOKIE,
  FORCE_DEMO_COOKIE,
  LOCAL_SESSION_COOKIE,
} from '@/lib/auth/token';

export async function POST() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase?.auth.signOut();
    } catch {
      // Tetap lanjutkan pembersihan cookie lokal meskipun signOut cloud gagal
    }
  }
  const cookieStore = await cookies();
  cookieStore.delete(LOCAL_SESSION_COOKIE);
  cookieStore.delete(ACTIVE_FARM_COOKIE);
  cookieStore.delete(FORCE_DEMO_COOKIE);
  return NextResponse.json({ ok: true });
}
