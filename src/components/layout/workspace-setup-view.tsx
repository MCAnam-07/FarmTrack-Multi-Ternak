'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Building2, Database, LogOut, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { SessionContext } from '@/types/domain';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FormField, Input } from '@/components/ui/form-fields';
import { Badge } from '@/components/ui/badge';

export function WorkspaceSetupView({
  session,
  errorMessage,
}: {
  session: SessionContext;
  errorMessage?: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [farmForm, setFarmForm] = React.useState({
    code: 'FT-UTAMA-01',
    name: `Peternakan ${session.user.full_name}`,
    owner_name: session.user.full_name,
    address: 'Jl. Poros Peternakan No. 1',
    province: 'Sulawesi Selatan',
    regency_city: 'Makassar',
    district: 'Kecamatan Utama',
    village: 'Desa Utama',
    contact_phone: '',
    area_sqm: 5000,
    is_active: true,
  });

  const issueKind = session.setupIssue?.kind;
  const isSchemaSetupNeeded =
    issueKind === 'supabase_schema_missing' || issueKind === 'supabase_roles_missing';

  async function handleEnterDemoSandbox() {
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'budi.santoso@demo.farmtrack.id',
          password: 'FarmTrack2026!',
          useLocalDemo: true,
        }),
      });
      if (!res.ok) throw new Error('Gagal membuka Mode Demonstrasi Sandbox.');
      toast.success('Berhasil beralih ke Sandbox Mode Demonstrasi Lokal');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan.');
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

  async function handleCreateFirstFarm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/mutations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_farm',
          payload: farmForm,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error ?? 'Gagal membuat unit peternakan.');
      }
      toast.success('Unit peternakan pertama Anda berhasil dibuat!');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat peternakan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      {isSchemaSetupNeeded ? (
        <Card className="border-amber-300">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                Inisialisasi Skema Database Supabase Cloud Diperlukan
              </CardTitle>
              <Badge variant="warning">Supabase Cloud</Badge>
            </div>
            <CardDescription>
              Autentikasi Supabase Cloud Anda berhasil ({session.user.email}), namun tabel skema
              atau data referensi database FarmTrack belum dijalankan pada proyek Supabase tersebut.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-slate-700">
            {errorMessage ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 font-mono text-[11px] text-amber-950">
                Detail diagnostik: {errorMessage}
              </div>
            ) : null}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">
                Langkah mengaktifkan database produksi di Supabase Dashboard:
              </p>
              <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
                <li>
                  Buka <strong>Supabase Dashboard &rarr; SQL Editor &rarr; New Query</strong> pada
                  proyek Supabase Anda.
                </li>
                <li>
                  Salin isi dan jalankan secara berurutan 3 file migrasi SQL dari repository ini:
                  <ul className="mt-1 list-disc pl-4 font-mono text-[11px] text-emerald-900">
                    <li>supabase/migrations/0001_initial_schema.sql</li>
                    <li>supabase/migrations/0002_rls_and_storage.sql</li>
                    <li>supabase/migrations/0003_reference_seed_and_auth_trigger.sql</li>
                  </ul>
                </li>
                <li>
                  Klik tombol <strong>Periksa Ulang Skema Database</strong> di bawah setelah query
                  SQL selesai dijalankan.
                </li>
              </ol>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button size="sm" onClick={() => router.refresh()} disabled={busy}>
                <RefreshCw className="h-4 w-4" />
                Periksa Ulang Skema Database
              </Button>
              <Button
                size="sm"
                variant="subtle"
                onClick={() => void handleEnterDemoSandbox()}
                disabled={busy}
              >
                <Database className="h-4 w-4" />
                Buka Sandbox Mode Demonstrasi Lokal
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleLogout()}
                disabled={busy}
              >
                <LogOut className="h-4 w-4" />
                Keluar Sesi
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-5 w-5 text-primary" />
              Siapkan Unit Peternakan Pertama Anda
            </CardTitle>
            <CardDescription>
              Selamat datang, {session.user.full_name}. Lengkapi identitas peternakan utama di bawah
              ini untuk mulai mencatat populasi, pakan, kesehatan, produksi, dan laporan HPP.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {errorMessage ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                {errorMessage}
              </div>
            ) : null}

            <form
              onSubmit={handleCreateFirstFarm}
              className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <FormField label="Kode Peternakan" required>
                <Input
                  required
                  value={farmForm.code}
                  onChange={(e) => setFarmForm({ ...farmForm, code: e.target.value })}
                />
              </FormField>
              <FormField label="Nama Peternakan" required>
                <Input
                  required
                  value={farmForm.name}
                  onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })}
                />
              </FormField>
              <FormField label="Nama Pemilik / Penanggung Jawab" required>
                <Input
                  required
                  value={farmForm.owner_name}
                  onChange={(e) => setFarmForm({ ...farmForm, owner_name: e.target.value })}
                />
              </FormField>
              <FormField label="Luas Area (m²)">
                <Input
                  type="number"
                  min={1}
                  value={farmForm.area_sqm}
                  onChange={(e) =>
                    setFarmForm({ ...farmForm, area_sqm: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
              <FormField label="Provinsi" required>
                <Input
                  required
                  value={farmForm.province}
                  onChange={(e) => setFarmForm({ ...farmForm, province: e.target.value })}
                />
              </FormField>
              <FormField label="Kabupaten / Kota" required>
                <Input
                  required
                  value={farmForm.regency_city}
                  onChange={(e) => setFarmForm({ ...farmForm, regency_city: e.target.value })}
                />
              </FormField>
              <FormField label="Kecamatan" required>
                <Input
                  required
                  value={farmForm.district}
                  onChange={(e) => setFarmForm({ ...farmForm, district: e.target.value })}
                />
              </FormField>
              <FormField label="Desa / Kelurahan" required>
                <Input
                  required
                  value={farmForm.village}
                  onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Alamat Lengkap" required>
                  <Input
                    required
                    value={farmForm.address}
                    onChange={(e) => setFarmForm({ ...farmForm, address: e.target.value })}
                  />
                </FormField>
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="subtle"
                    onClick={() => void handleEnterDemoSandbox()}
                    disabled={busy}
                  >
                    <Database className="h-4 w-4" />
                    Coba Sandbox Demo Lokal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLogout()}
                    disabled={busy}
                  >
                    <LogOut className="h-4 w-4" />
                    Keluar Sesi
                  </Button>
                </div>
                <Button type="submit" size="sm" disabled={busy}>
                  <Plus className="h-4 w-4" />
                  {busy ? 'Menyimpan...' : 'Buat Peternakan & Mulai'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
