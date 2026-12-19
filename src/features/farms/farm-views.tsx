'use client';

import * as React from 'react';
import Link from 'next/link';
import { Building2, MapPin, Plus, Save, Warehouse } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import type { LivestockGroup } from '@/types/domain';
import { formatDateID, formatNumberID } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FormField, Input, NativeSelect, Textarea } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

const LOCATION_TYPE_LABELS: Record<string, string> = {
  housing_zone: 'Zona Kandang Pemeliharaan',
  quarantine_area: 'Area Karantina & Isolasi',
  feed_storage: 'Area Penyimpanan Pakan',
  medicine_storage: 'Area Penyimpanan Obat & Vaksin',
  production_unit: 'Unit Produksi & Pengolahan',
  general: 'Fasilitas Umum',
};

const HOUSING_TYPE_LABELS: Record<string, string> = {
  open_house: 'Open House (Terbuka)',
  closed_house: 'Closed House (Tertutup)',
  battery_cage: 'Battery Cage (Baterai Petelur)',
  postal_litter: 'Postal Litter / Ren',
  individual_stall: 'Individual Stall (Tambat Individu)',
  colony_pen: 'Colony Pen (Koloni / Panggung)',
  paddock: 'Paddock Penggembalaan',
  quarantine: 'Kandang Karantina',
  maternity_pen: 'Kandang Beranak / Farrowing',
  hutch: 'Hutch Bertingkat (Kelinci)',
  other: 'Lainnya',
};

const GROUP_LABELS: Record<LivestockGroup, string> = {
  avian: 'Unggas',
  ruminant: 'Ruminansia',
  monogastric: 'Monogastrik',
};

export function FarmProfileView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canEditFarm = hasPermission(session.activeRole, 'farm.manage');
  const [newFarmOpen, setNewFarmOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [formState, setFormState] = React.useState({
    code: snapshot.farm.code,
    name: snapshot.farm.name,
    owner_name: snapshot.farm.owner_name,
    address: snapshot.farm.address,
    province: snapshot.farm.province,
    regency_city: snapshot.farm.regency_city,
    district: snapshot.farm.district,
    village: snapshot.farm.village,
    contact_phone: snapshot.farm.contact_phone ?? '',
    area_sqm: snapshot.farm.area_sqm ?? '',
    is_active: snapshot.farm.is_active,
  });

  const [createState, setCreateState] = React.useState({
    code: '',
    name: '',
    owner_name: session.user.full_name,
    address: '',
    province: 'Sulawesi Selatan',
    regency_city: '',
    district: '',
    village: '',
    contact_phone: '',
    area_sqm: '',
  });

  async function handleUpdateFarm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await submitMutation('update_farm', formState, {
      successMessage: 'Profil peternakan berhasil diperbarui.',
    });
    setSaving(false);
  }

  async function handleCreateFarm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await submitMutation('create_farm', { ...createState, is_active: true }, {
      successMessage: 'Unit peternakan baru berhasil ditambahkan.',
    });
    setSaving(false);
    if (res.ok) setNewFarmOpen(false);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil & Unit Peternakan"
        description="Kelola identitas unit peternakan, lokasi wilayah administratif, luas lahan, serta navigasi fasilitas kandang."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Peternakan' }]}
        badge={snapshot.farm.is_demo ? <Badge variant="demo">UNIT DEMO</Badge> : undefined}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/farms/locations">
                <MapPin className="h-4 w-4" />
                Lokasi ({snapshot.locations.length})
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/farms/housing">
                <Warehouse className="h-4 w-4" />
                Kandang ({snapshot.housingUnits.length})
              </Link>
            </Button>
            <Button type="button" size="sm" onClick={() => setNewFarmOpen(true)}>
              <Plus className="h-4 w-4" />
              Tambah Unit Peternakan
            </Button>
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Kode &amp; Status Unit</p>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900">{snapshot.farm.code}</span>
              <Badge variant={snapshot.farm.is_active ? 'success' : 'neutral'}>
                {snapshot.farm.is_active ? 'Aktif' : 'Nonaktif'}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Terdaftar: {formatDateID(snapshot.farm.created_at)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Luas Area Peternakan</p>
            <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {formatNumberID(snapshot.farm.area_sqm, 0, 'm²')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {snapshot.locations.length} zona fasilitas terdaftar
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Unit Kandang</p>
            <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {snapshot.housingUnits.length} Kandang
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Kapasitas total:{' '}
              {formatNumberID(
                snapshot.housingUnits.reduce((acc, h) => acc + h.capacity, 0),
                0,
                'ekor'
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Unit Peternakan Anda</p>
            <p className="mt-1.5 text-lg font-bold text-slate-900 tabular-nums">
              {session.farms.length} Peternakan
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Peran aktif: <strong className="uppercase">{session.activeRole}</strong>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Edit Active Farm Form */}
      <Card>
        <CardHeader>
          <CardTitle>Detail Identitas Peternakan Aktif</CardTitle>
          <CardDescription>
            Perubahan identitas peternakan dicatat otomatis ke dalam riwayat audit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdateFarm} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Kode Peternakan" required>
              <Input
                value={formState.code}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, code: e.target.value })}
              />
            </FormField>
            <FormField label="Nama Peternakan" required>
              <Input
                value={formState.name}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              />
            </FormField>
            <FormField label="Nama Pemilik" required>
              <Input
                value={formState.owner_name}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, owner_name: e.target.value })}
              />
            </FormField>
            <FormField label="Nomor Kontak (Opsional)">
              <Input
                value={formState.contact_phone}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, contact_phone: e.target.value })}
              />
            </FormField>
            <FormField label="Alamat Jalan / Dusun" required className="sm:col-span-2">
              <Input
                value={formState.address}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, address: e.target.value })}
              />
            </FormField>
            <FormField label="Provinsi" required>
              <Input
                value={formState.province}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, province: e.target.value })}
              />
            </FormField>
            <FormField label="Kabupaten / Kota" required>
              <Input
                value={formState.regency_city}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, regency_city: e.target.value })}
              />
            </FormField>
            <FormField label="Kecamatan" required>
              <Input
                value={formState.district}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, district: e.target.value })}
              />
            </FormField>
            <FormField label="Desa / Kelurahan" required>
              <Input
                value={formState.village}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, village: e.target.value })}
              />
            </FormField>
            <FormField label="Luas Area Lahan" hint="Masukkan luas dalam meter persegi (m²)">
              <Input
                type="number"
                unit="m²"
                value={String(formState.area_sqm)}
                disabled={!canEditFarm}
                onChange={(e) => setFormState({ ...formState, area_sqm: e.target.value })}
              />
            </FormField>
            <FormField label="Status Operasional">
              <NativeSelect
                value={formState.is_active ? 'true' : 'false'}
                disabled={!canEditFarm}
                onChange={(e) =>
                  setFormState({ ...formState, is_active: e.target.value === 'true' })
                }
              >
                <option value="true">Aktif Beroperasi</option>
                <option value="false">Nonaktif Sementara</option>
              </NativeSelect>
            </FormField>

            {canEditFarm ? (
              <div className="sm:col-span-2 flex justify-end pt-2">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Profil Peternakan'}
                </Button>
              </div>
            ) : (
              <p className="sm:col-span-2 text-xs text-slate-500">
                Hanya Owner atau Administrator yang dapat mengubah profil peternakan.
              </p>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Daftar Semua Unit Peternakan Pengguna */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Unit Peternakan Terdaftar pada Akun Anda</CardTitle>
          <CardDescription>
            Gunakan pemilih peternakan di bilah atas untuk berpindah antarunit secara instan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {session.farms.map((f) => (
              <div
                key={f.id}
                className="flex items-start justify-between rounded-xl border border-slate-200 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-sm text-slate-900">{f.name}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {f.village}, {f.district}, {f.regency_city}, {f.province}
                  </p>
                  <p className="text-xs text-slate-500">
                    Kode: <span className="font-mono">{f.code}</span> &bull; Luas:{' '}
                    {formatNumberID(f.area_sqm, 0, 'm²')}
                  </p>
                </div>
                <Badge variant={f.id === snapshot.farm.id ? 'success' : 'neutral'}>
                  {f.id === snapshot.farm.id ? 'Sedang Aktif' : f.role_code.toUpperCase()}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Modal Tambah Unit Peternakan */}
      <DialogModal
        open={newFarmOpen}
        onOpenChange={setNewFarmOpen}
        title="Tambah Unit Peternakan Baru"
        description="Anda otomatis terdaftar sebagai Owner pada unit peternakan yang dibuat."
      >
        <form onSubmit={handleCreateFarm} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Kode Unit" required>
            <Input
              placeholder="FT-BONE-03"
              required
              value={createState.code}
              onChange={(e) => setCreateState({ ...createState, code: e.target.value })}
            />
          </FormField>
          <FormField label="Nama Peternakan" required>
            <Input
              placeholder="Peternakan Maju Jaya"
              required
              value={createState.name}
              onChange={(e) => setCreateState({ ...createState, name: e.target.value })}
            />
          </FormField>
          <FormField label="Nama Pemilik" required>
            <Input
              required
              value={createState.owner_name}
              onChange={(e) => setCreateState({ ...createState, owner_name: e.target.value })}
            />
          </FormField>
          <FormField label="Luas Area">
            <Input
              type="number"
              unit="m²"
              value={createState.area_sqm}
              onChange={(e) => setCreateState({ ...createState, area_sqm: e.target.value })}
            />
          </FormField>
          <FormField label="Alamat" required className="sm:col-span-2">
            <Input
              required
              placeholder="Jl. Poros..."
              value={createState.address}
              onChange={(e) => setCreateState({ ...createState, address: e.target.value })}
            />
          </FormField>
          <FormField label="Provinsi" required>
            <Input
              required
              value={createState.province}
              onChange={(e) => setCreateState({ ...createState, province: e.target.value })}
            />
          </FormField>
          <FormField label="Kabupaten / Kota" required>
            <Input
              required
              placeholder="Kab. Bone"
              value={createState.regency_city}
              onChange={(e) => setCreateState({ ...createState, regency_city: e.target.value })}
            />
          </FormField>
          <FormField label="Kecamatan" required>
            <Input
              required
              placeholder="Tanete Riattang"
              value={createState.district}
              onChange={(e) => setCreateState({ ...createState, district: e.target.value })}
            />
          </FormField>
          <FormField label="Desa / Kelurahan" required>
            <Input
              required
              placeholder="Biru"
              value={createState.village}
              onChange={(e) => setCreateState({ ...createState, village: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setNewFarmOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Buat Unit Peternakan'}
            </Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function FarmLocationsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'master.write');
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    code: '',
    name: '',
    location_type: 'housing_zone',
    area_sqm: '',
    description: '',
  });

  const columns: FarmColumnDef<WorkspaceSnapshot['locations'][number]>[] = [
    { accessorKey: 'code', header: 'Kode' },
    { accessorKey: 'name', header: 'Nama Lokasi / Area' },
    {
      accessorKey: 'location_type',
      header: 'Jenis Fasilitas',
      cell: ({ row }) => (
        <Badge variant="info">
          {LOCATION_TYPE_LABELS[row.original.location_type] ?? row.original.location_type}
        </Badge>
      ),
    },
    {
      accessorKey: 'area_sqm',
      header: 'Luas Area',
      cell: ({ row }) => formatNumberID(row.original.area_sqm, 0, 'm²'),
    },
    {
      accessorKey: 'description',
      header: 'Keterangan',
      cell: ({ row }) => row.original.description || '—',
    },
  ];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation('create_location', form, {
      successMessage: 'Lokasi/zona fasilitas berhasil ditambahkan.',
    });
    if (res.ok) {
      setOpen(false);
      setForm({ code: '', name: '', location_type: 'housing_zone', area_sqm: '', description: '' });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lokasi & Zona Fasilitas Peternakan"
        description="Kelola blok kandang, instalasi karantina, gudang penyimpanan pakan, gudang obat/vaksin, dan unit produksi."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Peternakan', href: '/farms' },
          { label: 'Lokasi Peternakan' },
        ]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Tambah Lokasi / Area
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={snapshot.locations}
            searchPlaceholder="Cari kode atau nama lokasi..."
            emptyTitle="Belum ada lokasi fasilitas"
            emptyDescription="Tambahkan zona kandang, gudang pakan, ruang obat, atau area karantina."
          />
        </CardContent>
      </Card>

      <DialogModal
        open={open}
        onOpenChange={setOpen}
        title="Tambah Lokasi / Area Fasilitas"
        description="Pisahkan zona pemeliharaan, karantina, pakan, dan obat demi biosekuriti."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Kode Area" required>
              <Input
                required
                placeholder="ZONA-K2"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </FormField>
            <FormField label="Jenis Area" required>
              <NativeSelect
                value={form.location_type}
                onChange={(e) => setForm({ ...form, location_type: e.target.value })}
              >
                {Object.entries(LOCATION_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField label="Nama Lokasi / Fasilitas" required>
            <Input
              required
              placeholder="Contoh: Gudang Pakan Konsentrat Blok Timur"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </FormField>
          <FormField label="Luas Area (Opsional)">
            <Input
              type="number"
              unit="m²"
              value={form.area_sqm}
              onChange={(e) => setForm({ ...form, area_sqm: e.target.value })}
            />
          </FormField>
          <FormField label="Deskripsi & Catatan Biosekuriti">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Lokasi</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function HousingUnitsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'master.write');
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState<{
    code: string;
    name: string;
    location_id: string;
    housing_type: string;
    capacity: string;
    status: string;
    allowed_livestock_groups: LivestockGroup[];
    notes: string;
  }>({
    code: '',
    name: '',
    location_id: snapshot.locations[0]?.id ?? '',
    housing_type: 'closed_house',
    capacity: '1000',
    status: 'active',
    allowed_livestock_groups: ['avian'],
    notes: '',
  });

  function toggleCommodity(group: LivestockGroup) {
    setForm((prev) => {
      const exists = prev.allowed_livestock_groups.includes(group);
      const next = exists
        ? prev.allowed_livestock_groups.filter((g) => g !== group)
        : [...prev.allowed_livestock_groups, group];
      return { ...prev, allowed_livestock_groups: next.length > 0 ? next : [group] };
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_housing',
      {
        ...form,
        capacity: Number(form.capacity),
        location_id: form.location_id || null,
      },
      { successMessage: 'Kandang / unit pemeliharaan berhasil ditambahkan.' }
    );
    if (res.ok) setOpen(false);
  }

  const columns: FarmColumnDef<WorkspaceSnapshot['housingUnits'][number]>[] = [
    { accessorKey: 'code', header: 'Kode Kandang' },
    {
      accessorKey: 'name',
      header: 'Nama Kandang',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-xs text-slate-500">{row.original.location_name ?? 'Tanpa zona'}</p>
        </div>
      ),
    },
    {
      accessorKey: 'housing_type',
      header: 'Tipe Kandang',
      cell: ({ row }) => HOUSING_TYPE_LABELS[row.original.housing_type] ?? row.original.housing_type,
    },
    {
      id: 'commodities',
      header: 'Komoditas Diizinkan',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.allowed_livestock_groups.map((g) => (
            <Badge key={g} variant={g}>
              {GROUP_LABELS[g]}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: 'capacity',
      header: 'Terisi / Kapasitas',
      cell: ({ row }) => {
        const occ = row.original.occupied_count ?? 0;
        const cap = row.original.capacity;
        const pct = row.original.occupancy_pct ?? 0;
        const over = occ > cap;
        return (
          <div className="min-w-[150px] space-y-1">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className={over ? 'font-bold text-danger' : 'font-semibold text-slate-800'}>
                {formatNumberID(occ)} / {formatNumberID(cap)} ekor
              </span>
              <span className="text-slate-500">{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${
                  over ? 'bg-danger' : pct >= 85 ? 'bg-warning' : 'bg-secondary'
                }`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === 'active'
              ? 'success'
              : row.original.status === 'quarantine'
                ? 'danger'
                : 'warning'
          }
        >
          {row.original.status.toUpperCase()}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kandang & Unit Pemeliharaan"
        description="Pantau kapasitas maksimal, tingkat keterisian aktual, status biosekuriti, dan pembatasan komoditas tiap kandang."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Peternakan', href: '/farms' },
          { label: 'Kandang dan Unit Pemeliharaan' },
        ]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Tambah Kandang Baru
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={snapshot.housingUnits}
            searchPlaceholder="Cari kode, nama, atau tipe kandang..."
            emptyTitle="Belum ada kandang terdaftar"
            emptyDescription="Tambahkan unit kandang beserta kapasitasnya sebelum memasukkan ternak."
          />
        </CardContent>
      </Card>

      <DialogModal
        open={open}
        onOpenChange={setOpen}
        title="Tambah Kandang / Unit Pemeliharaan"
        description="Sistem memvalidasi agar populasi ternak tidak melampaui kapasitas kandang tanpa peringatan."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Kode Kandang" required>
              <Input
                required
                placeholder="KDG-BR-02"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </FormField>
            <FormField label="Nama Kandang" required>
              <Input
                required
                placeholder="Closed House Broiler 02"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </FormField>
            <FormField label="Lokasi / Zona">
              <NativeSelect
                value={form.location_id}
                onChange={(e) => setForm({ ...form, location_id: e.target.value })}
              >
                <option value="">— Tanpa Zona Khusus —</option>
                {snapshot.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.code} — {loc.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Jenis Kandang" required>
              <NativeSelect
                value={form.housing_type}
                onChange={(e) => setForm({ ...form, housing_type: e.target.value })}
              >
                {Object.entries(HOUSING_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Kapasitas Maksimal" required>
              <Input
                type="number"
                min={1}
                required
                unit="ekor"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              />
            </FormField>
            <FormField label="Status Kandang" required>
              <NativeSelect
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Aktif</option>
                <option value="resting">Istirahat Kandang (Kosong Sanitasi)</option>
                <option value="quarantine">Karantina</option>
                <option value="maintenance">Perbaikan</option>
              </NativeSelect>
            </FormField>
          </div>

          <FormField label="Kelompok Komoditas yang Diperbolehkan" required>
            <div className="flex flex-wrap gap-2 pt-1">
              {(['avian', 'ruminant', 'monogastric'] as LivestockGroup[]).map((grp) => {
                const checked = form.allowed_livestock_groups.includes(grp);
                return (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => toggleCommodity(grp)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      checked
                        ? 'border-primary bg-emerald-50 text-primary'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {checked ? '✓ ' : '+ '}
                    {GROUP_LABELS[grp]}
                  </button>
                );
              })}
            </div>
          </FormField>

          <FormField label="Catatan Fasilitas Kandang">
            <Textarea
              placeholder="Spesifikasi ventilasi, tempat pakan/minum, biosekuriti..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Kandang</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
