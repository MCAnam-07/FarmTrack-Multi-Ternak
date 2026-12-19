'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Beef,
  HeartHandshake,
  Milk,
  Plus,
  Scale,
  Stethoscope,
} from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import {
  calculateADG,
  calculateMilkProductivity,
  calculateReproductionMetrics,
} from '@/lib/calculations/livestock-metrics';
import {
  formatCurrencyIDR,
  formatDateID,
  formatNumberID,
  todayISODate,
} from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect, Textarea } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export function RuminantListView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [open, setOpen] = React.useState(false);

  const ruminantSpecies = snapshot.species.filter((s) => s.livestock_group === 'ruminant');
  const ruminantAnimals = snapshot.animals.filter((a) => a.livestock_group === 'ruminant');
  const ruminantHousing = snapshot.housingUnits.filter((h) =>
    h.allowed_livestock_groups.includes('ruminant')
  );

  const [form, setForm] = React.useState({
    animal_code: '',
    ear_tag: '',
    name: '',
    species_id: ruminantSpecies[0]?.id ?? '',
    breed_id: '',
    housing_unit_id: ruminantHousing[0]?.id ?? '',
    sex: 'female',
    birth_date: '',
    entry_date: todayISODate(),
    origin_type: 'purchase',
    origin_source: '',
    initial_weight_kg: '280',
    color_markings: '',
    dam_code: '',
    sire_code: '',
    production_stage: 'penggemukan',
    purchase_price: '',
    notes: '',
    allow_capacity_warning: false,
  });

  const matchingBreeds = snapshot.breeds.filter((b) => b.species_id === form.species_id);

  const lactatingAnimals = ruminantAnimals.filter(
    (a) => a.status === 'active' && a.production_stage === 'laktasi'
  );

  const milkRecords = snapshot.productionRecords.filter(
    (p) =>
      p.production_category === 'milk' &&
      ruminantAnimals.some((a) => a.id === p.animal_id)
  );
  const distinctMilkDates = new Set(milkRecords.map((m) => String(m.record_date)));
  const totalMilkLiters = milkRecords.reduce(
    (acc, m) => acc + Number(m.total_quantity ?? 0),
    0
  );
  const milkProd = calculateMilkProductivity({
    totalMilkLiters,
    lactatingAnimalsCount: Math.max(lactatingAnimals.length, 1),
    measurementDays: Math.max(distinctMilkDates.size, 1),
  });

  const ruminantRepros = snapshot.reproductionRecords.filter((r) =>
    ruminantAnimals.some((a) => a.id === r.female_animal_id)
  );
  const ruminantPregChecks = snapshot.pregnancyChecks.filter((p) =>
    ruminantAnimals.some((a) => a.id === p.female_animal_id)
  );
  const ruminantBirths = snapshot.birthRecords.filter((b) =>
    ruminantAnimals.some((a) => a.id === b.female_animal_id)
  );
  const reproMetrics = calculateReproductionMetrics({
    checkedMatingsCount: ruminantPregChecks.length,
    positivePregnanciesCount: ruminantPregChecks.filter((p) => p.result === 'positive').length,
    births: ruminantBirths.map((b) => ({
      femaleAnimalId: String(b.female_animal_id),
      birthDate: String(b.birth_date),
      totalBorn: Number(b.total_born ?? 0),
      bornAlive: Number(b.born_alive ?? 0),
    })),
    weanings: [],
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_animal',
      {
        ...form,
        breed_id: form.breed_id || null,
        housing_unit_id: form.housing_unit_id || null,
        initial_weight_kg: form.initial_weight_kg ? Number(form.initial_weight_kg) : null,
        purchase_price: form.purchase_price ? Number(form.purchase_price) : null,
      },
      { successMessage: 'Individu ternak ruminansia berhasil didaftarkan.' }
    );
    if (res.ok) setOpen(false);
  }

  const columns: FarmColumnDef<WorkspaceSnapshot['animals'][number]>[] = [
    {
      accessorKey: 'animal_code',
      header: 'ID / Ear Tag',
      cell: ({ row }) => (
        <div>
          <Link
            href={`/ruminants/${row.original.id}`}
            className="font-mono text-xs font-bold text-primary hover:underline"
          >
            {row.original.animal_code}
          </Link>
          <p className="text-xs text-slate-500">{row.original.ear_tag ?? 'Tanpa Ear Tag'}</p>
        </div>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Nama & Spesies',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">
            {row.original.name ?? row.original.animal_code}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({row.original.sex === 'female' ? 'Betina' : 'Jantan'})
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {row.original.species_name} &bull; {row.original.breed_name ?? '-'}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'production_stage',
      header: 'Fase Pemeliharaan',
      cell: ({ row }) => (
        <Badge variant={row.original.production_stage === 'laktasi' ? 'info' : 'ruminant'}>
          {row.original.production_stage.toUpperCase()}
        </Badge>
      ),
    },
    {
      accessorKey: 'current_weight_kg',
      header: 'Bobot Terkini (ADG)',
      cell: ({ row }) => {
        const wRecs = snapshot.weightRecords
          .filter((w) => w.animal_id === row.original.id)
          .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
        const adg =
          wRecs.length >= 2
            ? calculateADG({
                startWeightKg: Number(wRecs[0].weight_kg),
                endWeightKg: Number(wRecs[wRecs.length - 1].weight_kg),
                startDate: String(wRecs[0].record_date),
                endDate: String(wRecs[wRecs.length - 1].record_date),
                outputUnit: 'kg/ekor/hari',
              })
            : null;
        return (
          <div className="tabular-nums">
            <p className="font-semibold text-slate-900">
              {formatNumberID(row.original.current_weight_kg, 1, 'kg')}
            </p>
            <p className="text-xs text-slate-500">
              ADG:{' '}
              {adg && adg.value !== null ? formatNumberID(adg.value, 2, 'kg/hari') : '—'}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: 'housing_name',
      header: 'Kandang',
      cell: ({ row }) => row.original.housing_name ?? '—',
    },
    {
      id: 'profile',
      header: 'Profil Individu',
      cell: ({ row }) => (
        <Button asChild variant="outline" size="sm">
          <Link href={`/ruminants/${row.original.id}`}>
            Profil &amp; Riwayat <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modul Ruminansia — Pencatatan Individual"
        description="Mendukung Sapi Potong, Sapi Perah, Kambing, Domba, dan Kerbau dengan halaman profil individu, silsilah induk/pejantan, kurva bobot & BCS, reproduksi IB/PKB, serta produksi susu."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Ternak', href: '/livestock' },
          { label: 'Ruminansia' },
        ]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Registrasi Ternak Individu
            </Button>
          ) : undefined
        }
      />

      {/* KPI Ringkasan Ruminansia */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Populasi Ruminansia Aktif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(ruminantAnimals.filter((a) => a.status === 'active').length, 0, 'ekor')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Pencatatan berbasis kartu individu</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Induk Laktasi Aktif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(lactatingAnimals.length, 0, 'ekor')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Sapi perah &amp; kambing perah</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Produktivitas Susu Rata-rata</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {milkRecords.length > 0 && milkProd.value !== null
                ? formatNumberID(milkProd.value, 2, 'liter/ekor/hari')
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total tercatat: {formatNumberID(totalMilkLiters, 1, 'liter')}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Tingkat Kebuntingan (PKB+)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {reproMetrics.pregnancyRatePct !== null
                ? `${formatNumberID(reproMetrics.pregnancyRatePct, 1)}%`
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {ruminantRepros.length} riwayat IB / perkawinan
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">Komoditas Didukung:</span>
        {ruminantSpecies.map((sp) => (
          <Badge key={sp.id} variant="ruminant">
            <Beef className="h-3 w-3" />
            {sp.name}
          </Badge>
        ))}
      </div>

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={ruminantAnimals}
            searchPlaceholder="Cari ID ternak, ear tag, nama, ras, atau kandang..."
            emptyTitle="Belum ada ternak ruminansia"
            emptyDescription="Daftarkan sapi potong, sapi perah, kambing, domba, atau kerbau untuk membuka profil individu."
          />
        </CardContent>
      </Card>

      <DialogModal
        open={open}
        onOpenChange={setOpen}
        title="Registrasi Identitas Individu Ruminansia"
        description="Setiap individu memiliki halaman profil, silsilah, grafik bobot badan, dan riwayat kesehatan tersendiri."
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Nomor Identitas Ternak" required>
              <Input
                required
                placeholder="SP-FH-003"
                value={form.animal_code}
                onChange={(e) => setForm({ ...form, animal_code: e.target.value })}
              />
            </FormField>
            <FormField label="Nomor Ear Tag">
              <Input
                placeholder="ET-7301-003"
                value={form.ear_tag}
                onChange={(e) => setForm({ ...form, ear_tag: e.target.value })}
              />
            </FormField>
            <FormField label="Nama Ternak (Opsional)">
              <Input
                placeholder="Contoh: Dahlia"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </FormField>
            <FormField label="Jenis Ternak" required>
              <NativeSelect
                value={form.species_id}
                onChange={(e) => setForm({ ...form, species_id: e.target.value, breed_id: '' })}
              >
                {ruminantSpecies.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Ras / Bangsa">
              <NativeSelect
                value={form.breed_id}
                onChange={(e) => setForm({ ...form, breed_id: e.target.value })}
              >
                <option value="">— Pilih Ras —</option>
                {matchingBreeds.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Jenis Kelamin" required>
              <NativeSelect
                value={form.sex}
                onChange={(e) => setForm({ ...form, sex: e.target.value })}
              >
                <option value="female">Betina</option>
                <option value="male">Jantan</option>
              </NativeSelect>
            </FormField>
            <FormField label="Tanggal Lahir">
              <Input
                type="date"
                value={form.birth_date}
                onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
              />
            </FormField>
            <FormField label="Tanggal Masuk Peternakan" required>
              <Input
                type="date"
                required
                value={form.entry_date}
                onChange={(e) => setForm({ ...form, entry_date: e.target.value })}
              />
            </FormField>
            <FormField label="Bobot Awal Masuk">
              <Input
                type="number"
                step="0.1"
                unit="kg"
                value={form.initial_weight_kg}
                onChange={(e) => setForm({ ...form, initial_weight_kg: e.target.value })}
              />
            </FormField>
            <FormField label="Kandang Penempatan">
              <NativeSelect
                value={form.housing_unit_id}
                onChange={(e) => setForm({ ...form, housing_unit_id: e.target.value })}
              >
                <option value="">— Pilih Kandang —</option>
                {ruminantHousing.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} — {h.name} ({h.occupied_count}/{h.capacity})
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Status / Fase Pemeliharaan" required>
              <NativeSelect
                value={form.production_stage}
                onChange={(e) => setForm({ ...form, production_stage: e.target.value })}
              >
                <option value="pedet">Pedet / Cempe</option>
                <option value="dara">Dara (Calon Induk)</option>
                <option value="indukan">Indukan Bunting / Bibit</option>
                <option value="laktasi">Indukan Laktasi (Perah)</option>
                <option value="kering">Kering Kandang</option>
                <option value="penggemukan">Penggemukan Potong</option>
                <option value="pejantan">Pejantan Pemacek</option>
              </NativeSelect>
            </FormField>
            <FormField label="Asal Ternak">
              <Input
                placeholder="BPTU / Pasar Ternak / Kelahiran Internal"
                value={form.origin_source}
                onChange={(e) => setForm({ ...form, origin_source: e.target.value })}
              />
            </FormField>
            <FormField label="Nomor Identitas Induk">
              <Input
                placeholder="Contoh: FH-IND-88"
                value={form.dam_code}
                onChange={(e) => setForm({ ...form, dam_code: e.target.value })}
              />
            </FormField>
            <FormField label="Nomor Identitas Pejantan / Straw">
              <Input
                placeholder="Contoh: BIB-SGSR-102"
                value={form.sire_code}
                onChange={(e) => setForm({ ...form, sire_code: e.target.value })}
              />
            </FormField>
            <FormField label="Warna atau Ciri Fisik" className="sm:col-span-2">
              <Input
                placeholder="Contoh: Hitam putih belang, bintang putih di dahi"
                value={form.color_markings}
                onChange={(e) => setForm({ ...form, color_markings: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Catatan Tambahan">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Identitas Ternak</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function IndividualAnimalProfileView({
  snapshot,
  animalId,
  backHref,
  backLabel,
}: {
  snapshot: WorkspaceSnapshot;
  animalId: string;
  backHref: string;
  backLabel: string;
}) {
  const animal = snapshot.animals.find((a) => a.id === animalId);
  if (!animal) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-danger">Data individu ternak tidak ditemukan.</p>
        <Button asChild variant="outline" size="sm">
          <Link href={backHref}>&larr; {backLabel}</Link>
        </Button>
      </div>
    );
  }

  const species = snapshot.species.find((s) => s.id === animal.species_id);
  const weights = snapshot.weightRecords
    .filter((w) => w.animal_id === animal.id)
    .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
  const feeds = snapshot.feedRecords.filter((f) => f.animal_id === animal.id);
  const milks = snapshot.productionRecords
    .filter((p) => p.animal_id === animal.id && p.production_category === 'milk')
    .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
  const repros = snapshot.reproductionRecords.filter(
    (r) => r.female_animal_id === animal.id || r.male_animal_id === animal.id
  );
  const births = snapshot.birthRecords.filter((b) => b.female_animal_id === animal.id);
  const weanings = snapshot.weaningRecords.filter((w) => w.female_animal_id === animal.id);
  const healths = snapshot.healthRecords.filter((h) => h.animal_id === animal.id);
  const treatments = snapshot.treatmentRecords.filter((t) => t.animal_id === animal.id);
  const vaccinations = snapshot.vaccinationRecords.filter((v) => v.animal_id === animal.id);

  const adg =
    weights.length >= 2
      ? calculateADG({
          startWeightKg: Number(weights[0].weight_kg),
          endWeightKg: Number(weights[weights.length - 1].weight_kg),
          startDate: String(weights[0].record_date),
          endDate: String(weights[weights.length - 1].record_date),
          outputUnit: animal.livestock_group === 'ruminant' ? 'kg/ekor/hari' : 'g/ekor/hari',
        })
      : null;

  const latestBcs = weights.length > 0 ? weights[weights.length - 1].body_condition_score : null;
  const totalFeedKg = feeds.reduce((acc, f) => acc + Number(f.quantity_consumed_kg ?? 0), 0);
  const totalMilk = milks.reduce((acc, m) => acc + Number(m.total_quantity ?? 0), 0);
  const activeWithdrawal = treatments.find(
    (t) => t.safe_consumption_date && String(t.safe_consumption_date) >= todayISODate()
  );

  const weightChartData = weights.map((w) => ({
    tanggal: formatDateID(String(w.record_date)),
    bobotKg: Number(w.weight_kg),
    bcs: w.body_condition_score ? Number(w.body_condition_score) : null,
  }));

  const milkChartData = milks.map((m) => ({
    tanggal: formatDateID(String(m.record_date)),
    pagi: Number(m.milk_morning_liters ?? 0),
    siang: Number(m.milk_noon_liters ?? 0),
    sore: Number(m.milk_evening_liters ?? 0),
    total: Number(m.total_quantity ?? 0),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${animal.animal_code} — ${animal.name ?? 'Profil Individu Ternak'}`}
        description={`Ear Tag: ${animal.ear_tag ?? '—'} • ${animal.species_name} (${animal.breed_name ?? '-'}) • Kelamin: ${animal.sex === 'female' ? 'Betina' : 'Jantan'} • Kandang: ${animal.housing_name ?? '-'}`}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: backLabel, href: backHref },
          { label: animal.animal_code },
        ]}
        badge={
          <Badge variant={animal.status === 'active' ? 'success' : 'neutral'}>
            {animal.production_stage.toUpperCase()} • {animal.status.toUpperCase()}
          </Badge>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={backHref}>
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </Link>
            </Button>
            <Button asChild size="sm" variant="subtle">
              <Link href="/livestock/weighing">
                <Scale className="h-4 w-4" />
                Timbang Individu
              </Link>
            </Button>
            <Button asChild size="sm" variant="subtle">
              <Link href="/reproduction">
                <HeartHandshake className="h-4 w-4" />
                Catat Reproduksi
              </Link>
            </Button>
            {species?.supports_milk_production && animal.sex === 'female' ? (
              <Button asChild size="sm">
                <Link href="/production">
                  <Milk className="h-4 w-4" />
                  Catat Pemerahan
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {activeWithdrawal ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-950"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-danger" />
          <div>
            <p className="font-bold">
              Peringatan Masa Henti Obat Aktif s.d.{' '}
              {formatDateID(String(activeWithdrawal.safe_consumption_date))}
            </p>
            <p className="mt-0.5">
              Ternak menerima terapi <strong>{String(activeWithdrawal.medicine_name)}</strong> (
              {String(activeWithdrawal.dosage)}). Hasil susu/daging dilarang diedarkan sebelum tanggal aman konsumsi.
            </p>
          </div>
        </div>
      ) : null}

      {/* Kartu Identitas, Silsilah, & Performa Individu */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Bobot Badan &amp; BCS Terkini</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(animal.current_weight_kg, 2, 'kg')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Awal: {formatNumberID(animal.initial_weight_kg, 1, 'kg')} &bull; BCS:{' '}
              {latestBcs ? formatNumberID(Number(latestBcs), 1) : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Pertambahan Bobot Harian (ADG)</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {adg && adg.value !== null ? formatNumberID(adg.value, 2, adg.unit) : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {weights.length} kali riwayat penimbangan
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Silsilah (Induk &amp; Pejantan)</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              Induk: {animal.dam_code ?? 'Tidak tercatat'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Pejantan: {animal.sire_code ?? 'Tidak tercatat'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">
              {species?.supports_milk_production
                ? 'Total Produksi Susu Tercatat'
                : 'Riwayat Kelahiran / Litter'}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {species?.supports_milk_production
                ? formatNumberID(totalMilk, 1, 'liter')
                : formatNumberID(births.length, 0, 'kelahiran')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Konsumsi pakan individu: {formatNumberID(totalFeedKg, 1, 'kg')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Ciri Fisik & Asal */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 text-xs sm:grid-cols-4">
          <div>
            <span className="text-slate-500">Tanggal Lahir:</span>
            <p className="font-semibold text-slate-900">{formatDateID(animal.birth_date)}</p>
          </div>
          <div>
            <span className="text-slate-500">Tanggal Masuk &amp; Asal:</span>
            <p className="font-semibold text-slate-900">
              {formatDateID(animal.entry_date)} ({animal.origin_source ?? animal.origin_type})
            </p>
          </div>
          <div>
            <span className="text-slate-500">Warna / Ciri Fisik:</span>
            <p className="font-semibold text-slate-900">{animal.color_markings ?? '—'}</p>
          </div>
          <div>
            <span className="text-slate-500">Nilai Perolehan Awal:</span>
            <p className="font-semibold text-slate-900">{formatCurrencyIDR(animal.purchase_price)}</p>
          </div>
        </CardContent>
      </Card>

      {/* Grafik Bobot Badan & Grafik Produksi Susu / Reproduksi */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Grafik Pertumbuhan Bobot Badan Individu (kg)</CardTitle>
            <CardDescription>
              Pemantauan perkembangan bobot badan dan Body Condition Score (BCS) sepanjang waktu.
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {weightChartData.length === 0 ? (
              <p className="py-16 text-center text-xs text-slate-500">
                Belum ada riwayat penimbangan individu untuk ternak ini.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weightChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" kg" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="bobotKg"
                    name="Bobot Badan (kg)"
                    stroke="#166534"
                    strokeWidth={2.5}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {species?.supports_milk_production && milkChartData.length > 0
                ? 'Grafik Pemerahan Susu Harian (Liter)'
                : 'Riwayat Reproduksi, Kelahiran & Penyapihan'}
            </CardTitle>
            <CardDescription>
              {species?.supports_milk_production && milkChartData.length > 0
                ? 'Distribusi pemerahan pagi, siang, dan sore per hari.'
                : 'Kronologi perkawinan/IB, pemeriksaan kebuntingan, kelahiran, dan sapihan.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 overflow-y-auto">
            {species?.supports_milk_production && milkChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={milkChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" L" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="pagi" stackId="a" name="Pagi (L)" fill="#166534" />
                  <Bar dataKey="siang" stackId="a" name="Siang (L)" fill="#16a34a" />
                  <Bar dataKey="sore" stackId="a" name="Sore (L)" fill="#86efac" />
                </BarChart>
              </ResponsiveContainer>
            ) : repros.length === 0 && births.length === 0 ? (
              <p className="py-16 text-center text-xs text-slate-500">
                Belum ada catatan perkawinan, kebuntingan, atau kelahiran untuk individu ini.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {repros.map((r) => (
                  <div key={String(r.id)} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>
                        {r.mating_method === 'artificial_insemination'
                          ? 'Inseminasi Buatan (IB)'
                          : 'Kawin Alami'}{' '}
                        — {formatDateID(String(r.mating_date))}
                      </span>
                      <Badge variant={r.status === 'pregnant' || r.status === 'birthed' ? 'success' : 'info'}>
                        {String(r.status).toUpperCase()}
                      </Badge>
                    </div>
                    <p className="mt-1 text-slate-600">
                      Perkiraan lahir: {formatDateID(String(r.expected_birth_date ?? ''))} &bull; Straw/Pejantan:{' '}
                      {String(r.sire_straw_or_code ?? 'Internal')}
                    </p>
                  </div>
                ))}
                {births.map((b) => {
                  const wean = weanings.find((w) => w.birth_record_id === b.id);
                  return (
                    <div key={String(b.id)} className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                      <p className="font-semibold text-emerald-950">
                        Kelahiran {formatDateID(String(b.birth_date))} — Total {String(b.total_born)} anak (
                        {String(b.born_alive)} hidup, {String(b.stillborn)} mati)
                      </p>
                      {wean ? (
                        <p className="mt-1 text-emerald-800">
                          Disapih {formatDateID(String(wean.weaning_date))}: {String(wean.weaned_count)} ekor @{' '}
                          {formatNumberID(Number(wean.avg_weaning_weight_kg ?? 0), 2, 'kg')}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Riwayat Kesehatan & Vaksinasi Individu */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Rekam Medis, Pengobatan &amp; Vaksinasi Individu</CardTitle>
            <CardDescription>
              Dokumentasi pemeriksaan dokter hewan, terapi obat, masa henti obat, dan imunisasi.
            </CardDescription>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/health">
              <Stethoscope className="h-4 w-4" />
              Catat Pemeriksaan
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold uppercase text-slate-500">
              Riwayat Kesehatan ({healths.length})
            </h4>
            {healths.length === 0 ? (
              <p className="text-slate-500">Ternak sehat, belum ada catatan penyakit.</p>
            ) : (
              healths.map((h) => (
                <div key={String(h.id)} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{String(h.tentative_diagnosis ?? 'Pemeriksaan Fisik')}</span>
                    <span>{formatDateID(String(h.checkup_date))}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{String(h.symptoms)}</p>
                  <p className="mt-1 text-slate-500">Pemeriksa: {String(h.examiner_name)}</p>
                </div>
              ))
            )}
          </div>
          <div className="space-y-2 text-xs">
            <h4 className="font-semibold uppercase text-slate-500">
              Riwayat Vaksinasi ({vaccinations.length})
            </h4>
            {vaccinations.length === 0 ? (
              <p className="text-slate-500">Belum ada vaksinasi tercatat.</p>
            ) : (
              vaccinations.map((v) => (
                <div key={String(v.id)} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{String(v.vaccine_name)}</span>
                    <span>{formatDateID(String(v.vaccination_date))}</span>
                  </div>
                  <p className="mt-1 text-slate-600">Target: {String(v.disease_target)}</p>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
