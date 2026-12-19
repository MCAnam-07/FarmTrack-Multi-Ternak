'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Database, LogOut, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function handleDemoMode() {
    setBusy(true);
    try {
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
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login?reauth=1');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-10">
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-slate-900">
            <AlertTriangle className="h-5 w-5 text-danger" />
            Halaman Tidak Dapat Dimuat Sementara
          </CardTitle>
          <CardDescription>
            Terjadi kendala saat memproses data di server. Anda dapat memuat ulang halaman,
            membuka Sandbox Mode Demonstrasi Lokal, atau keluar sesi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {error?.message ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
              {error.message}
              {error.digest ? ` (Kode: ${error.digest})` : ''}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => reset()} disabled={busy}>
              <RefreshCw className="h-4 w-4" />
              Muat Ulang Halaman
            </Button>
            <Button size="sm" variant="subtle" onClick={() => void handleDemoMode()} disabled={busy}>
              <Database className="h-4 w-4" />
              Buka Mode Demonstrasi Lokal
            </Button>
            <Button size="sm" variant="outline" onClick={() => void handleLogout()} disabled={busy}>
              <LogOut className="h-4 w-4" />
              Keluar Sesi
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
