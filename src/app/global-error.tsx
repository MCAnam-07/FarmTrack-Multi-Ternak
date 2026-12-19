'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Database, LogOut, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  async function handleDemoMode() {
    await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'budi.santoso@demo.farmtrack.id',
        password: 'FarmTrack2026!',
        useLocalDemo: true,
      }),
    });
    router.push('/dashboard');
    router.refresh();
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login?reauth=1');
    router.refresh();
  }

  return (
    <html lang="id">
      <body className="min-h-dvh bg-slate-50 flex items-center justify-center p-4 font-sans text-slate-900">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 text-red-600 shrink-0" />
            <h1 className="text-lg font-bold">Terjadi Kendala pada Server FarmTrack</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Halaman tidak dapat ditampilkan saat ini. Apabila Anda baru menghubungkan Supabase Cloud,
            pastikan file migrasi SQL di folder <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">supabase/migrations/</code> telah
            dijalankan, atau buka Mode Demonstrasi Lokal di bawah ini.
          </p>
          {error?.digest ? (
            <p className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-slate-600">
              Kode Diagnostik: {error.digest}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#166534] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14532d] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => void handleDemoMode()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 cursor-pointer"
            >
              <Database className="h-4 w-4" />
              Buka Mode Demonstrasi Lokal
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Keluar Sesi &amp; Ke Login
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
