'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
  Bar,
} from 'recharts';
import { ArrowLeft, ArrowRight, Bird, Egg, Info, Plus, Scale, Wheat } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import {
  calculateADG,
  calculateEndingPopulation,
  calculateFCR,
  calculateFeedPerHead,
  calculateHDP,
  calculateMortalityRate,
} from '@/lib/calculations/livestock-metrics';
import {
  diffDays,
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

export function PoultryListView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [open, setOpen] = React.useState(false);

  const avianSpecies = snapshot.species.filter((s) => s.livestock_group === 'avian');
  const avianGroups = snapshot.groups.filter((g) => g.livestock_group === 'avian');
  const avianHousing = snapshot.housingUnits.filter((h) =>
    h.allowed_livestock_groups.includes('avian')
  );

  const [form, setForm] = React.useState({
    code: '',
    name: '',
    species_id: avianSpecies[0]?.id ?? '',
    breed_id: '',
    housing_unit_id: avianHousing[0]?.id ?? '',
    origin_source: '',
    supplier_name: '',
    entry_date: todayISODate(),
    initial_age_days: '1',
    initial_population: '1000',
    initial_avg_weight_kg: '0.042',
    seed_unit_price: '8500',
    target_harvest_date: '',
    target_harvest_weight_kg: '2.1',
    notes: '',
    allow_capacity_warning: false,
  });

  const matchingBreeds = snapshot.breeds.filter((b) => b.species_id === form.species_id);

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_animal_group',
      {
        ...form,
        group_classification: 'batch',
        breed_id: form.breed_id || null,
        housing_unit_id: form.housing_unit_id || null,
        initial_age_days: Number(form.initial_age_days),
        initial_population: Number(form.initial_population),
        initial_avg_weight_kg: form.initial_avg_weight_kg ? Number(form.initial_avg_weight_kg) : null,
        seed_unit_price: form.seed_unit_price ? Number(form.seed_unit_price) : null,
        target_harvest_weight_kg: form.target_harvest_weight_kg
          ? Number(form.target_harvest_weight_kg)
          : null,
      },
      { successMessage: 'Batch kelompok unggas baru berhasil didaftarkan.' }
    );
    if (res.ok) setOpen(false);
  }

  const columns: FarmColumnDef<WorkspaceSnapshot['groups'][number]>[] = [
    {
      accessorKey: 'code',
      header: 'Kode Batch',
      cell: ({ row }) => (
        <Link
          href={`/poultry/${row.original.id}`}
          className="font-mono text-xs font-bold text-primary hover:underline"
        >
          {row.original.code}
        </Link>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Nama Batch & Komoditas',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-xs text-slate-500">
            {row.original.species_name} &bull; {row.original.breed_name ?? 'Strain umum'}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'housing_name',
      header: 'Kandang',
      cell: ({ row }) => row.original.housing_name ?? '—',
    },
    {
      accessorKey: 'entry_date',
      header: 'Tgl Masuk (DOC/Pullet)',
      cell: ({ row }) => (
        <div>
          <p>{formatDateID(row.original.entry_date)}</p>
          <p className="text-xs text-slate-500">Umur awal: {row.original.initial_age_days} hari</p>
        </div>
      ),
    },
    {
      accessorKey: 'current_population',
      header: 'Populasi (Aktif / Awal)',
      cell: ({ row }) => {
        const mortEvents = snapshot.populationEvents.filter(
          (ev) => ev.group_id === row.original.id && ev.event_type === 'mortality'
        );
        const totalDead = mortEvents.reduce((acc, ev) => acc + Number(ev.quantity ?? 0), 0);
        const mort = calculateMortalityRate({
          mortalities: totalDead,
          initialPopulation: row.original.initial_population,
        });
        return (
          <div className="tabular-nums">
            <p className="font-semibold text-slate-900">
              {formatNumberID(row.original.current_population)} /{' '}
              {formatNumberID(row.original.initial_population)} ekor
            </p>
            <p className="text-xs text-slate-500">
              Mortalitas: {mort.value !== null ? `${formatNumberID(mort.value, 2)}%` : '—'}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: 'seed_unit_price',
      header: 'Harga Bibit',
      cell: ({ row }) =>
        row.original.seed_unit_price !== null
          ? `${formatCurrencyIDR(row.original.seed_unit_price)}/ekor`
          : '—',
    },
    {
      id: 'detail',
      header: 'Analisis',
      cell: ({ row }) => (
        <Button asChild variant="outline" size="sm">
          <Link href={`/poultry/${row.original.id}`}>
            Performa <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modul Unggas (Avian) — Berbasis Batch"
        description="Mendukung Ayam Broiler, Ayam Petelur, Ayam Kampung, Itik, Bebek, dan Puyuh dengan perhitungan otomatis Mortalitas, ADG, FCR, HDP, serta konsumsi pakan per ekor."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Ternak', href: '/livestock' },
          { label: 'Unggas' },
        ]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Chick-In / Tambah Batch Unggas
            </Button>
          ) : undefined
        }
      />

      {/* Supported Species Badges */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">Komoditas Didukung:</span>
        {avianSpecies.map((sp) => (
          <Badge key={sp.id} variant="avian">
            <Bird className="h-3 w-3" />
            {sp.name} {sp.supports_egg_production ? '(Petelur)' : '(Pedaging)'}
          </Badge>
        ))}
      </div>

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={avianGroups}
            searchPlaceholder="Cari kode batch, strain, atau kandang..."
            emptyTitle="Belum ada batch unggas"
            emptyDescription="Tambahkan batch DOC broiler, pullet ayam petelur, ayam kampung, itik, bebek, atau puyuh."
          />
        </CardContent>
      </Card>

      <DialogModal
        open={open}
        onOpenChange={setOpen}
        title="Registrasi Batch / Kelompok Unggas Baru"
        description="Mencatat identitas kelompok unggas beserta populasi awal dan pemeriksaan kapasitas kandang."
      >
        <form onSubmit={handleCreateBatch} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Kode Batch" required>
              <Input
                required
                placeholder="BATCH-BR-2612"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </FormField>
            <FormField label="Nama Kelompok / Batch" required>
              <Input
                required
                placeholder="Broiler Cobb 500 Siklus Des"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </FormField>
            <FormField label="Jenis Unggas" required>
              <NativeSelect
                value={form.species_id}
                onChange={(e) =>
                  setForm({ ...form, species_id: e.target.value, breed_id: '' })
                }
              >
                {avianSpecies.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Strain / Ras">
              <NativeSelect
                value={form.breed_id}
                onChange={(e) => setForm({ ...form, breed_id: e.target.value })}
              >
                <option value="">— Pilih Strain / Ras —</option>
                {matchingBreeds.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Kandang Penempatan" required>
              <NativeSelect
                value={form.housing_unit_id}
                onChange={(e) => setForm({ ...form, housing_unit_id: e.target.value })}
              >
                {avianHousing.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} — {h.name} (Terisi {h.occupied_count}/{h.capacity} ekor)
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Tanggal Masuk (Chick-in)" required>
              <Input
                type="date"
                required
                value={form.entry_date}
                onChange={(e) => setForm({ ...form, entry_date: e.target.value })}
              />
            </FormField>
            <FormField label="Umur Awal Masuk" required>
              <Input
                type="number"
                min={0}
                unit="hari"
                required
                value={form.initial_age_days}
                onChange={(e) => setForm({ ...form, initial_age_days: e.target.value })}
              />
            </FormField>
            <FormField label="Populasi Awal" required>
              <Input
                type="number"
                min={1}
                unit="ekor"
                required
                value={form.initial_population}
                onChange={(e) => setForm({ ...form, initial_population: e.target.value })}
              />
            </FormField>
            <FormField label="Bobot Rata-rata Awal">
              <Input
                type="number"
                step="0.001"
                unit="kg"
                value={form.initial_avg_weight_kg}
                onChange={(e) => setForm({ ...form, initial_avg_weight_kg: e.target.value })}
              />
            </FormField>
            <FormField label="Harga Bibit / DOC per Ekor">
              <Input
                type="number"
                unit="IDR"
                value={form.seed_unit_price}
                onChange={(e) => setForm({ ...form, seed_unit_price: e.target.value })}
              />
            </FormField>
            <FormField label="Asal DOC / Bibit">
              <Input
                placeholder="Hatchery Makassar"
                value={form.origin_source}
                onChange={(e) => setForm({ ...form, origin_source: e.target.value })}
              />
            </FormField>
            <FormField label="Sumber Pembelian / Supplier">
              <Input
                placeholder="PT Bibit Unggas..."
                value={form.supplier_name}
                onChange={(e) => setForm({ ...form, supplier_name: e.target.value })}
              />
            </FormField>
            <FormField label="Target Tanggal Panen (Opsional)">
              <Input
                type="date"
                value={form.target_harvest_date}
                onChange={(e) => setForm({ ...form, target_harvest_date: e.target.value })}
              />
            </FormField>
            <FormField label="Target Bobot Panen (Opsional)">
              <Input
                type="number"
                step="0.01"
                unit="kg"
                value={form.target_harvest_weight_kg}
                onChange={(e) => setForm({ ...form, target_harvest_weight_kg: e.target.value })}
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={form.allow_capacity_warning}
              onChange={(e) => setForm({ ...form, allow_capacity_warning: e.target.checked })}
            />
            Izinkan penyimpanan dengan peringatan apabila populasi melampaui kapasitas standar kandang
          </label>

          <FormField label="Catatan Pemeliharaan">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Batch Unggas</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function PoultryBatchDetailView({
  snapshot,
  groupId,
}: {
  snapshot: WorkspaceSnapshot;
  groupId: string;
}) {
  const group = snapshot.groups.find((g) => g.id === groupId);
  if (!group) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-danger">Batch unggas tidak ditemukan pada peternakan aktif ini.</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/poultry">&larr; Kembali ke Daftar Unggas</Link>
        </Button>
      </div>
    );
  }

  const species = snapshot.species.find((s) => s.id === group.species_id);
  const events = snapshot.populationEvents.filter((e) => e.group_id === group.id);
  const weights = snapshot.weightRecords
    .filter((w) => w.group_id === group.id)
    .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
  const feeds = snapshot.feedRecords.filter((f) => f.group_id === group.id);
  const eggRecords = snapshot.productionRecords
    .filter((p) => p.group_id === group.id && p.production_category === 'eggs')
    .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
  const healths = snapshot.healthRecords.filter((h) => h.group_id === group.id);
  const vaccinations = snapshot.vaccinationRecords.filter((v) => v.group_id === group.id);

  // Hitung seluruh komponen event populasi
  const sumEvent = (type: string) =>
    events
      .filter((e) => e.event_type === type)
      .reduce((acc, e) => acc + Number(e.quantity ?? 0), 0);

  const additions = sumEvent('addition');
  const births = sumEvent('birth');
  const mortalities = sumEvent('mortality');
  const culls = sumEvent('cull');
  const sales = sumEvent('sale');
  const transfersOut = sumEvent('transfer_out');
  const transfersIn = sumEvent('transfer_in');

  const endingPop = calculateEndingPopulation({
    initialPopulation: group.initial_population,
    additions,
    births,
    mortalities,
    culls,
    sales,
    transfersOut,
    transfersIn,
    periodStart: group.entry_date,
    periodEnd: todayISODate(),
  });

  const mortalityMetric = calculateMortalityRate({
    mortalities,
    initialPopulation: group.initial_population,
    additions,
    births,
    transfersIn,
    periodStart: group.entry_date,
    periodEnd: todayISODate(),
  });

  // Pisahkan sampling kelompok dari catatan individu
  const samplingWeights = weights.filter((w) => w.measurement_mode !== 'individual');
  const firstWeight = samplingWeights[0];
  const latestWeight = samplingWeights[samplingWeights.length - 1];

  const adgMetric =
    firstWeight && latestWeight && samplingWeights.length >= 2
      ? calculateADG({
          startWeightKg: Number(firstWeight.weight_kg),
          endWeightKg: Number(latestWeight.weight_kg),
          startDate: String(firstWeight.record_date),
          endDate: String(latestWeight.record_date),
          outputUnit: 'g/ekor/hari',
        })
      : null;

  // Total pakan dari ledger persediaan yang dialokasikan ke batch ATAU akumulasi feed_records
  const allocatedInvFeedTx = snapshot.costAllocations
    .filter((ca) => ca.group_id === group.id && ca.source_type === 'inventory_usage')
    .map((ca) =>
      snapshot.inventoryTransactions.find((it) => it.id === ca.inventory_transaction_id)
    )
    .filter((it): it is Record<string, unknown> => Boolean(it));

  const totalFeedFromLedgerKg = allocatedInvFeedTx.reduce((acc, it) => {
    const item = snapshot.inventoryItems.find((ii) => ii.id === it.inventory_item_id);
    if (item && (item.item_category === 'finished_feed' || item.item_category === 'raw_feed')) {
      return acc + Number(it.quantity ?? 0);
    }
    return acc;
  }, 0);

  const totalFeedRecordedKg =
    totalFeedFromLedgerKg > 0
      ? totalFeedFromLedgerKg
      : feeds.reduce((acc, f) => acc + Number(f.quantity_consumed_kg ?? 0), 0);

  const depletionWeightKg = events
    .filter((e) => e.event_type === 'mortality' || e.event_type === 'cull')
    .reduce((acc, e) => acc + Number(e.total_weight_kg ?? 0), 0);

  const soldWeightKg = events
    .filter((e) => e.event_type === 'sale')
    .reduce((acc, e) => acc + Number(e.total_weight_kg ?? 0), 0);

  const fcrMetric = calculateFCR({
    totalFeedConsumedKg: totalFeedRecordedKg,
    initialCount: group.initial_population,
    initialAvgWeightKg: group.initial_avg_weight_kg,
    endingCount: group.current_population,
    endingAvgWeightKg: latestWeight ? Number(latestWeight.weight_kg) : null,
    harvestedOrSoldCount: sales,
    harvestedOrSoldTotalWeightKg: soldWeightKg > 0 ? soldWeightKg : null,
    mortalityOrCullCount: mortalities + culls,
    mortalityOrCullTotalWeightKg: depletionWeightKg > 0 ? depletionWeightKg : null,
    periodStart: group.entry_date,
    periodEnd: latestWeight ? String(latestWeight.record_date) : todayISODate(),
  });

  const rearingDays = Math.max(
    1,
    diffDays(group.entry_date, latestWeight ? String(latestWeight.record_date) : todayISODate())
  );
  const feedPerHeadMetric = calculateFeedPerHead({
    totalFeedConsumedKg: totalFeedRecordedKg,
    averagePopulation: Math.round((group.initial_population + group.current_population) / 2),
    days: rearingDays,
    unit: 'g/ekor/hari',
  });

  const hdpMetric = calculateHDP({
    dailyRecords: eggRecords.map((er) => ({
      date: String(er.record_date),
      eggsTotal: Number(er.eggs_total ?? 0),
      liveHenPopulation: Number(er.live_hen_population ?? group.current_population),
    })),
  });

  const totalEggsGroup = eggRecords.reduce((acc, er) => acc + Number(er.eggs_total ?? 0), 0);

  const growthChartData = samplingWeights.map((w) => ({
    tanggal: formatDateID(String(w.record_date)),
    umurHari: Number(w.age_days ?? 0),
    bobotRataGram: Math.round(Number(w.weight_kg) * 1000),
    bobotMinGram: w.min_weight_kg ? Math.round(Number(w.min_weight_kg) * 1000) : null,
    bobotMaxGram: w.max_weight_kg ? Math.round(Number(w.max_weight_kg) * 1000) : null,
  }));

  const eggChartData = eggRecords.map((er) => ({
    tanggal: formatDateID(String(er.record_date)),
    telurNormal: Number(er.eggs_normal ?? 0),
    telurRetakAfkir:
      Number(er.eggs_cracked ?? 0) + Number(er.eggs_abnormal ?? 0) + Number(er.eggs_culled ?? 0),
    hdpPct:
      Number(er.live_hen_population ?? 0) > 0
        ? Number(((Number(er.eggs_total ?? 0) / Number(er.live_hen_population)) * 100).toFixed(1))
        : 0,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${group.code} — ${group.name}`}
        description={`${group.species_name} (${group.breed_name ?? 'Strain standar'}) • Kandang: ${group.housing_name ?? '-'} • Masuk: ${formatDateID(group.entry_date)}`}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Unggas', href: '/poultry' },
          { label: group.code },
        ]}
        badge={<Badge variant="avian">{group.status.toUpperCase()}</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/poultry">
                <ArrowLeft className="h-4 w-4" />
                Daftar Batch
              </Link>
            </Button>
            <Button asChild size="sm" variant="subtle">
              <Link href="/livestock/weighing">
                <Scale className="h-4 w-4" />
                Catat Sampling Bobot
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/feed">
                <Wheat className="h-4 w-4" />
                Catat Pakan
              </Link>
            </Button>
          </>
        }
      />

      {/* 7 Indikator Performa Unggas Otomatis (Bagian 7G) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">1. Populasi Akhir Aktif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(endingPop.value, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Awal: {formatNumberID(group.initial_population)} • Afkir: {culls} • Jual: {sales}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">2. Mortalitas Kumulatif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {mortalityMetric.value !== null ? `${formatNumberID(mortalityMetric.value, 2)}%` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {mortalities} mati / {formatNumberID(Number(mortalityMetric.inputs.populationAtRisk ?? 0))} ekor berisiko
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">3. Pertambahan Harian (ADG)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {adgMetric && adgMetric.value !== null
                ? formatNumberID(adgMetric.value, 1, 'g/ekor/hari')
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {adgMetric ? `Periode ${adgMetric.inputs.days} hari sampling` : 'Butuh >= 2 penimbangan'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">4. Feed Conversion Ratio (FCR)</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {fcrMetric.value !== null ? formatNumberID(fcrMetric.value, 3) : 'Belum Lengkap'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Metode: {fcrMetric.isComplete ? 'Biomassa Teradjust' : 'Data parsial'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">5. Hen Day Production (HDP)</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {species?.supports_egg_production && hdpMetric.value !== null
                ? `${formatNumberID(hdpMetric.value, 2)}%`
                : 'N/A (Pedaging)'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {species?.supports_egg_production
                ? `${hdpMetric.inputs.daysCount ?? 0} hari pencatatan telur`
                : 'Khusus unggas petelur'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">6. Konsumsi Pakan per Ekor</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {feedPerHeadMetric.value !== null
                ? formatNumberID(feedPerHeadMetric.value, 1, 'g/ekor/hari')
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Total pakan: {formatNumberID(totalFeedRecordedKg, 1, 'kg')}
            </p>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">
              7. Produksi Telur Kelompok &amp; Definisi Rumus Terverifikasi
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xl font-bold text-slate-900 tabular-nums">
                {species?.supports_egg_production
                  ? formatNumberID(totalEggsGroup, 0, 'butir')
                  : 'Komoditas Pedaging'}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800">
                <Info className="h-3.5 w-3.5" />
                {fcrMetric.formula}
              </span>
            </div>
            {fcrMetric.warnings.length > 0 ? (
              <p className="mt-1 text-[11px] text-amber-700">{fcrMetric.warnings[0]}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Grafik Pertumbuhan & Produksi Telur */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Kurva Pertumbuhan Sampling Kelompok (gram/ekor)</CardTitle>
            <CardDescription>
              Menampilkan rata-rata, bobot minimum, dan bobot maksimum hasil sampling kelompok (terpisah dari penimbangan individu).
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {growthChartData.length === 0 ? (
              <p className="py-16 text-center text-xs text-slate-500">
                Belum ada catatan penimbangan sampling untuk batch ini.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={growthChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" g" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="bobotRataGram"
                    name="Bobot Rata-rata (g)"
                    stroke="#166534"
                    strokeWidth={2.5}
                  />
                  <Line
                    type="monotone"
                    dataKey="bobotMaxGram"
                    name="Maksimum (g)"
                    stroke="#16a34a"
                    strokeDasharray="4 4"
                  />
                  <Line
                    type="monotone"
                    dataKey="bobotMinGram"
                    name="Minimum (g)"
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {species?.supports_egg_production
                ? 'Grafik Produksi Telur Harian (Butir)'
                : 'Jejak Event Perubahan Populasi Batch'}
            </CardTitle>
            <CardDescription>
              {species?.supports_egg_production
                ? 'Perbandingan telur normal layak jual terhadap telur retak/abnormal/afkir.'
                : 'Seluruh mutasi populasi berbasis event dapat ditelusuri waktu dan penyebabnya.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 overflow-y-auto">
            {species?.supports_egg_production && eggChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eggChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="telurNormal" name="Telur Normal (butir)" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="telurRetakAfkir" name="Retak/Abnormal/Afkir" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {events.map((ev) => (
                  <li
                    key={String(ev.id)}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 uppercase">
                        {String(ev.event_type)}
                      </span>{' '}
                      &bull; {formatDateID(String(ev.event_date))}
                      <p className="text-slate-500">{String(ev.cause_or_reason ?? '—')}</p>
                    </div>
                    <Badge
                      variant={
                        ['mortality', 'cull'].includes(String(ev.event_type)) ? 'danger' : 'success'
                      }
                    >
                      {formatNumberID(Number(ev.quantity), 0, 'ekor')}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Riwayat Vaksinasi & Kesehatan Batch */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Riwayat Kesehatan &amp; Vaksinasi Batch</CardTitle>
            <CardDescription>
              Catatan gejala, evaluasi dokter hewan, pengobatan, serta jadwal vaksinasi berikutnya.
            </CardDescription>
          </div>
          {species?.supports_egg_production ? (
            <Button asChild size="sm" variant="subtle">
              <Link href="/production">
                <Egg className="h-4 w-4" />
                Catat Telur Harian
              </Link>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Riwayat Vaksinasi ({vaccinations.length})
            </h4>
            {vaccinations.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada riwayat vaksinasi tercatat.</p>
            ) : (
              vaccinations.map((v) => (
                <div key={String(v.id)} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{String(v.vaccine_name)}</span>
                    <span>{formatDateID(String(v.vaccination_date))}</span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Target: {String(v.disease_target)} &bull; Metode: {String(v.method ?? '-')} ({String(v.dosage)})
                  </p>
                  {v.next_schedule_date ? (
                    <p className="mt-1 font-medium text-emerald-700">
                      Jadwal berikutnya: {formatDateID(String(v.next_schedule_date))}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pemeriksaan Kesehatan ({healths.length})
            </h4>
            {healths.length === 0 ? (
              <p className="text-xs text-slate-500">Tidak ada kasus penyakit tercatat.</p>
            ) : (
              healths.map((h) => (
                <div key={String(h.id)} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex justify-between font-semibold text-slate-900">
                    <span>{String(h.tentative_diagnosis ?? 'Observasi Gejala')}</span>
                    <Badge variant={h.recovery_status === 'recovered' ? 'success' : 'warning'}>
                      {String(h.recovery_status)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-slate-600">Gejala: {String(h.symptoms)}</p>
                  <p className="mt-1 text-slate-500">
                    Terdampak: {String(h.affected_count)} ekor &bull; Pemeriksa: {String(h.examiner_name)}
                  </p>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
