export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anonKey && url.startsWith('http'));
}

export function getSupabaseEnv(): { url: string; anonKey: string; storageBucket: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  const storageBucket = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET?.trim() || 'farm-vault';
  if (!url || !anonKey) {
    throw new Error(
      'Variabel NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum dikonfigurasi.'
    );
  }
  return { url, anonKey, storageBucket };
}
