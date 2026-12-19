'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  Database,
  History,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { getOfflineDb } from '@/lib/offline/dexie-db';
import { hasPermission, ROLE_PERMISSIONS, type PermissionKey } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import type { UserRoleCode } from '@/types/domain';
import { formatDateTimeID } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';
import { ConfirmDialog, DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

const ROLE_CODES: UserRoleCode[] = [
  'owner',
  'administrator',
  'manager',
  'operator',
  'technical_staff',
  'viewer',
];

const PERMISSION_LABELS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'farm.read', label: 'Membaca profil & dashboard peternakan' },
  { key: 'farm.manage', label: 'Mengubah pengaturan unit peternakan' },
  { key: 'users.manage', label: 'Mengelola anggota & hak akses pengguna' },
  { key: 'master.write', label: 'Mengelola lokasi, kandang & master bahan pakan' },
  { key: 'ops.read', label: 'Membaca data ternak & operasional' },
  { key: 'ops.write', label: 'Mencatat populasi, bobot, pakan & produksi' },
  { key: 'ops.delete', label: 'Menghapus catatan operasional' },
  { key: 'health.write', label: 'Mencatat pemeriksaan kesehatan & vaksinasi' },
  { key: 'reproduction.write', label: 'Mencatat perkawinan/IB, PKB, kelahiran & sapih' },
  { key: 'formulation.write', label: 'Menyusun resep formulasi ransum' },
  { key: 'inventory.write', label: 'Mengelola master gudang persediaan' },
  { key: 'finance.read', label: 'Melihat laporan keuangan & HPP' },
  { key: 'finance.write', label: 'Mencatat transaksi keuangan & alokasi HPP' },
  { key: 'reports.read', label: 'Membuka laporan analitik' },
  { key: 'reports.export', label: 'Mengekspor laporan Excel, PDF & CSV' },
  { key: 'audit.read', label: 'Memeriksa jejak riwayat audit log' },
];

export function UsersManagementView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canManageUsers = hasPermission(session.activeRole, 'users.manage');
  const [openInvite, setOpenInvite] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteRole, setInviteRole] = React.useState<UserRoleCode>('operator');

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'invite_or_add_member',
      { email: inviteEmail, role_code: inviteRole },
      { successMessage: 'Undangan anggota peternakan berhasil dibuat.' }
    );
    if (res.ok) {
      setOpenInvite(false);
      setInviteEmail('');
    }
  }

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'full_name',
      header: 'Nama Lengkap',
      cell: ({ row }) => {
        const prof = row.original.profiles as { full_name?: string; email?: string } | undefined;
        const name = String(row.original.full_name ?? prof?.full_name ?? 'Pengguna');
        const email = String(row.original.email ?? prof?.email ?? '-');
        return (
          <div>
            <p className="font-semibold text-slate-900">{name}</p>
            <p className="text-xs text-slate-500">{email}</p>
          </div>
        );
      },
    },
    {
      accessorKey: 'role_code',
      header: 'Peran Saat Ini',
      cell: ({ row }) => (
        <Badge variant={row.original.role_code === 'viewer' ? 'neutral' : 'success'}>
          {String(row.original.role_code).toUpperCase()}
        </Badge>
      ),
    },
    {
      accessorKey: 'joined_at',
      header: 'Bergabung',
      cell: ({ row }) => formatDateTimeID(String(row.original.joined_at ?? '')),
    },
    {
      id: 'change_role',
      header: 'Ubah Hak Akses',
      cell: ({ row }) =>
        canManageUsers ? (
          <NativeSelect
            aria-label="Ubah peran anggota"
            value={String(row.original.role_code)}
            className="h-8 text-xs w-44"
            onChange={(e) =>
              void submitMutation(
                'update_member_role',
                {
                  member_id: row.original.id,
                  role_code: e.target.value,
                },
                { successMessage: 'Peran anggota peternakan diperbarui.' }
              )
            }
          >
            {ROLE_CODES.map((rc) => (
              <option key={rc} value={rc}>
                {rc.toUpperCase()}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <span className="text-xs text-slate-400">Hanya Owner/Admin</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Pengguna & Anggota Peternakan"
        description="Kelola anggota tim yang terdaftar pada peternakan aktif beserta penetapan peran akses berbasis server dan RLS."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Manajemen Pengguna' },
        ]}
        actions={
          canManageUsers ? (
            <Button size="sm" onClick={() => setOpenInvite(true)}>
              <UserPlus className="h-4 w-4" />
              Undang Anggota Baru
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-5">
          <DataTable columns={columns} data={snapshot.members} />
        </CardContent>
      </Card>

      <DialogModal open={openInvite} onOpenChange={setOpenInvite} title="Undang Anggota ke Peternakan">
        <form onSubmit={handleInvite} className="space-y-4">
          <FormField label="Alamat Email Anggota" required>
            <Input
              type="email"
              required
              placeholder="operator.baru@peternakan.id"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
          </FormField>
          <FormField label="Tetapkan Peran (RBAC)" required>
            <NativeSelect
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRoleCode)}
            >
              <option value="administrator">Administrator</option>
              <option value="manager">Manager</option>
              <option value="operator">Operator Kandang</option>
              <option value="technical_staff">Technical Staff (drh. / Teknis)</option>
              <option value="viewer">Viewer (Baca Saja)</option>
            </NativeSelect>
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenInvite(false)}>
              Batal
            </Button>
            <Button type="submit">Kirim Undangan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function PermissionsMatrixView() {
  const { session } = useFarmSync();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Matriks Hak Akses (RBAC & PostgreSQL RLS)"
        description="Hak akses diperiksa berlapis pada Route Handlers server dan kebijakan Row Level Security (RLS) PostgreSQL — bukan sekadar menyembunyikan tombol di antarmuka."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Hak Akses' },
        ]}
        badge={
          <Badge variant="success">
            <ShieldCheck className="h-3.5 w-3.5" /> Peran Anda: {session.activeRole?.toUpperCase()}
          </Badge>
        }
      />

      <Card>
        <CardContent className="overflow-x-auto p-5">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-3 py-3 font-semibold text-slate-700">Kewenangan / Modul</th>
                {ROLE_CODES.map((rc) => (
                  <th key={rc} className="px-3 py-3 text-center font-semibold uppercase text-slate-700">
                    {rc.replace('_', ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_LABELS.map((perm) => (
                <tr key={perm.key} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5 font-medium text-slate-800">{perm.label}</td>
                  {ROLE_CODES.map((rc) => {
                    const allowed = ROLE_PERMISSIONS[rc].includes(perm.key);
                    return (
                      <td key={rc} className="px-3 py-2.5 text-center">
                        {allowed ? (
                          <Check className="mx-auto h-4 w-4 text-secondary" />
                        ) : (
                          <X className="mx-auto h-4 w-4 text-slate-300" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

export function PreferencesView() {
  const { session } = useFarmSync();
  const [timezone, setTimezone] = React.useState(
    session.user.preferred_timezone || 'Asia/Makassar'
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Preferensi Aplikasi & Lokalisasi"
        description="Seluruh timestamp database disimpan dalam standar UTC dan ditampilkan menurut zona waktu pilihan (default Asia/Makassar / WITA)."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Preferensi Aplikasi' },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Format Bahasa, Tanggal &amp; Zona Waktu</CardTitle>
            <CardDescription>Standar lokalisasi Indonesia untuk pencatatan peternakan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Zona Waktu Tampilan">
              <NativeSelect
                value={timezone}
                onChange={(e) => {
                  setTimezone(e.target.value);
                  toast.success(`Zona waktu tampilan diatur ke ${e.target.value}`);
                }}
              >
                <option value="Asia/Makassar">Asia/Makassar (WITA — UTC+8 Default)</option>
                <option value="Asia/Jakarta">Asia/Jakarta (WIB — UTC+7)</option>
                <option value="Asia/Jayapura">Asia/Jayapura (WIT — UTC+9)</option>
              </NativeSelect>
            </FormField>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-500">Format Tanggal</span>
                <p className="mt-0.5 font-bold text-slate-900">DD/MM/YYYY</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-slate-500">Format Mata Uang</span>
                <p className="mt-0.5 font-bold text-slate-900">Rupiah (IDR)</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Profil Akun &amp; Keamanan Kata Sandi</CardTitle>
            <CardDescription>Informasi sesi pengguna yang sedang masuk.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-lg bg-slate-50 p-3 space-y-1">
              <p>
                <span className="text-slate-500">Nama:</span>{' '}
                <strong className="text-slate-900">{session.user.full_name}</strong>
              </p>
              <p>
                <span className="text-slate-500">Email:</span>{' '}
                <strong className="text-slate-900">{session.user.email}</strong>
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/reset-password">
                <KeyRound className="h-4 w-4" />
                Ubah Kata Sandi Akun
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function FarmSettingsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Operasional Peternakan"
        description="Konfigurasi tata kelola biosekuriti, penyimpanan dokumen privat, dan aturan validasi kandang pada unit peternakan aktif."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Pengaturan Peternakan' },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Ringkasan Tata Kelola Unit: {snapshot.farm.name}</CardTitle>
          <CardDescription>Kode Peternakan: {snapshot.farm.code}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-700">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-3.5">
              <p className="font-semibold text-slate-900">Validasi Kapasitas Kandang</p>
              <p className="mt-1 text-slate-500">
                Aktif — Mencegah kelebihan kepadatan tanpa konfirmasi eksplisit.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <p className="font-semibold text-slate-900">Metode Penilaian Persediaan</p>
              <p className="mt-1 text-slate-500">
                Weighted Average Cost (WAC) berbasis ledger transaksi stok.
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3.5">
              <p className="font-semibold text-slate-900">Storage Bucket Privat</p>
              <p className="mt-1 text-slate-500">
                Bucket <code>farm-vault/{snapshot.farm.id}/...</code> terisolasi RLS.
              </p>
            </div>
          </div>
          <div className="pt-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/farms">Ubah Identitas &amp; Alamat Peternakan &rarr;</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function DatabaseSyncSettingsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const {
    session,
    queueItems,
    pendingCount,
    isSyncing,
    simulatedOffline,
    setSimulatedOffline,
    triggerSync,
    submitMutation,
  } = useFarmSync();

  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);

  const unresolvedConflicts = snapshot.syncConflicts.filter(
    (c) => c.resolution_status === 'unresolved'
  );

  async function handleClearSyncedHistory() {
    const db = getOfflineDb();
    const syncedIds = queueItems.filter((q) => q.sync_status === 'synced').map((q) => q.id);
    await db.offline_mutations.bulkDelete(syncedIds);
    setConfirmClearOpen(false);
    toast.success(`${syncedIds.length} riwayat antrean yang telah tersinkronisasi dibersihkan.`);
    window.location.reload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Database, PWA & Sinkronisasi Offline"
        description="Pantau koneksi database, kelola antrean mutasi IndexedDB saat sinyal terputus, dan selesaikan konflik versi data tanpa kehilangan catatan."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Database dan Sinkronisasi' },
        ]}
        actions={
          <>
            <Button
              size="sm"
              variant={simulatedOffline ? 'warning' : 'outline'}
              onClick={() => {
                const next = !simulatedOffline;
                setSimulatedOffline(next);
                toast.info(
                  next
                    ? 'Simulasi Mode Offline DIAKTIFKAN: input operasional akan disimpan ke IndexedDB.'
                    : 'Simulasi Mode Offline DIMATIKAN: siap menyinkronkan antrean ke server.'
                );
              }}
              id="btn-toggle-offline-sim"
            >
              <WifiOff className="h-4 w-4" />
              {simulatedOffline ? 'Matikan Simulasi Offline' : 'Aktifkan Simulasi Offline'}
            </Button>
            <Button
              size="sm"
              onClick={() => void triggerSync()}
              disabled={isSyncing || simulatedOffline}
              id="btn-sync-now"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Menyinkronkan...' : `Sinkronkan Sekarang (${pendingCount})`}
            </Button>
          </>
        }
      />

      {/* Status Koneksi Database */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Database className="h-4 w-4 text-primary" />
              Mesin Database Server
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {session.backendMode === 'supabase_cloud'
                ? 'Supabase PostgreSQL Cloud'
                : 'PostgreSQL Lokal Terintegrasi (PGlite)'}
            </p>
            <p className="mt-1 text-xs text-slate-500">40 tabel ternormalisasi + RLS aktif</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-slate-700">Antrean Offline (IndexedDB)</p>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {pendingCount} Menunggu
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total riwayat lokal perangkat: {queueItems.length} item
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-slate-700">Konflik Versi Belum Selesai</p>
            <p
              className={`mt-1.5 text-xl font-bold tabular-nums ${
                unresolvedConflicts.length > 0 ? 'text-danger' : 'text-emerald-800'
              }`}
            >
              {unresolvedConflicts.length} Konflik
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tanpa penimpaan diam-diam (no silent LWW)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Panel Rekonsiliasi Konflik Versi */}
      {unresolvedConflicts.length > 0 ? (
        <Card className="border-red-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="h-5 w-5" />
              Rekonsiliasi Konflik Perubahan Data ({unresolvedConflicts.length})
            </CardTitle>
            <CardDescription>
              Data di server telah berubah ke versi lebih baru ketika perangkat Anda offline. Pilih versi yang ingin dipertahankan:
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {unresolvedConflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-red-200 bg-red-50/40 p-4 text-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    Entitas: {c.entity_type} (ID: {c.entity_id.slice(0, 8)}…)
                  </span>
                  <Badge variant="danger">
                    Versi Klien v{c.client_base_version} vs Versi Server v{c.server_current_version}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-800 mb-1">Perubahan Perangkat Anda:</p>
                    <pre className="overflow-x-auto text-[11px] text-slate-600">
                      {JSON.stringify(c.client_payload, null, 2)}
                    </pre>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="font-semibold text-slate-800 mb-1">Data Terkini di Server:</p>
                    <pre className="overflow-x-auto text-[11px] text-slate-600">
                      {JSON.stringify(c.server_snapshot, null, 2)}
                    </pre>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void submitMutation(
                        'resolve_sync_conflict',
                        {
                          conflict_id: c.id,
                          resolution: 'kept_server',
                          notes: 'Pengguna memilih mempertahankan versi server.',
                        },
                        { successMessage: 'Konflik diselesaikan: mempertahankan data server.' }
                      )
                    }
                  >
                    Pertahankan Data Server
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      void submitMutation(
                        'resolve_sync_conflict',
                        {
                          conflict_id: c.id,
                          resolution: 'accepted_client',
                          notes: 'Pengguna memilih menerapkan perubahan perangkat klien.',
                        },
                        { successMessage: 'Konflik diselesaikan: perubahan perangkat diterapkan.' }
                      )
                    }
                  >
                    Terapkan Perubahan Perangkat
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Daftar Antrean Mutasi Offline IndexedDB */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Daftar Antrean Mutasi Offline (IndexedDB)</CardTitle>
            <CardDescription>
              Setiap mutasi memiliki UUID, Idempotency Key, Timestamp Lokal, Farm ID, dan Sync Status.
            </CardDescription>
          </div>
          {queueItems.some((q) => q.sync_status === 'synced') ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bersihkan Item Tersinkron
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {queueItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Belum ada antrean mutasi offline di perangkat ini. Semua pencatatan telah tersimpan langsung di database.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-3 py-2.5">Waktu Lokal (WITA)</th>
                    <th className="px-3 py-2.5">Modul / Entitas</th>
                    <th className="px-3 py-2.5">Aksi</th>
                    <th className="px-3 py-2.5">Idempotency Key</th>
                    <th className="px-3 py-2.5">Status Sinkron</th>
                    <th className="px-3 py-2.5">Waktu Server / Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queueItems.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {formatDateTimeID(item.local_timestamp)}
                      </td>
                      <td className="px-3 py-2.5 font-medium">{item.entity_type}</td>
                      <td className="px-3 py-2.5">{item.action}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                        {item.idempotency_key.slice(0, 26)}…
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            item.sync_status === 'synced'
                              ? 'success'
                              : item.sync_status === 'conflict' || item.sync_status === 'failed'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {item.sync_status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">
                        {item.error_message
                          ? item.error_message
                          : item.server_timestamp
                            ? formatDateTimeID(item.server_timestamp)
                            : 'Menunggu koneksi'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Bersihkan Riwayat Item yang Sudah Tersinkron?"
        description="Hanya catatan berstatus SYNCED yang akan dihapus dari riwayat tampilan lokal. Catatan berstatus PENDING, FAILED, atau CONFLICT tetap dipertahankan secara aman."
        variant="primary"
        confirmLabel="Ya, Bersihkan yang Sudah Sinkron"
        onConfirm={handleClearSyncedHistory}
      />
    </div>
  );
}

export function AuditLogsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'created_at',
      header: 'Waktu (WITA)',
      cell: ({ row }) => formatDateTimeID(String(row.original.created_at)),
    },
    {
      accessorKey: 'actor_name',
      header: 'Pengguna / Aktor',
      cell: ({ row }) => String(row.original.actor_name ?? 'Sistem'),
    },
    {
      accessorKey: 'action',
      header: 'Tindakan',
      cell: ({ row }) => <Badge variant="info">{String(row.original.action).toUpperCase()}</Badge>,
    },
    { accessorKey: 'entity_type', header: 'Tabel / Modul' },
    {
      accessorKey: 'after_data',
      header: 'Ringkasan Perubahan Data',
      cell: ({ row }) => {
        const val = row.original.after_data;
        if (!val) return '—';
        const str = typeof val === 'string' ? val : JSON.stringify(val);
        return (
          <code className="block max-w-md truncate rounded bg-slate-100 px-2 py-1 text-[11px]">
            {str}
          </code>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Aktivitas & Jejak Audit (Audit Logs)"
        description="Catatan permanen (append-only) seluruh perubahan penting, autentikasi, rekonsiliasi konflik, dan manajemen peran di dalam peternakan."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan' },
          { label: 'Riwayat Aktivitas' },
        ]}
        badge={
          <Badge variant="neutral">
            <History className="h-3.5 w-3.5" /> Immutable Log
          </Badge>
        }
      />

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={snapshot.auditLogs}
            searchPlaceholder="Cari nama pengguna, tabel, atau jenis tindakan..."
          />
        </CardContent>
      </Card>
    </div>
  );
}
