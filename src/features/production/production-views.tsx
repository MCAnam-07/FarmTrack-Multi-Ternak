'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Egg, Milk } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { calculateHDP, calculateMilkProductivity } from '@/lib/calculations/livestock-metrics';
import { formatDateID, formatNumberID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export function ProductionManagementView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [tab, setTab] = React.useState<'eggs' | 'milk'>('eggs');
  const [openEgg, setOpenEgg] = React.useState(false);
  const [openMilk, setOpenMilk] = React.useState(false);

  const layerGroups = snapshot.groups.filter((g) => {
    const sp = snapshot.species.find((s) => s.id === g.species_id);
    return sp?.supports_egg_production;
  });

  const dairyFemales = snapshot.animals.filter((a) => {
    const sp = snapshot.species.find((s) => s.id === a.species_id);
    return sp?.supports_milk_production && a.sex === 'female' && a.status === 'active';
  });

  const [eggForm, setEggForm] = React.useState({
    group_id: layerGroups[0]?.id ?? '',
    record_date: todayISODate(),
    live_hen_population: String(layerGroups[0]?.current_population ?? 985),
    eggs_normal: '880',
    eggs_cracked: '10',
    eggs_abnormal: '4',
    eggs_culled: '2',
    eggs_weight_kg: '56.0',
    eggs_sold: '875',
    notes: '',
  });

  const [milkForm, setMilkForm] = React.useState({
    animal_id: dairyFemales[0]?.id ?? '',
    record_date: todayISODate(),
    lactation_period: '2',
    milk_morning_liters: '11.0',
    milk_noon_liters: '0',
    milk_evening_liters: '8.0',
    marketable_liters: '19.0',
    milk_quality_grade: 'Grade A (Uji Alkohol Negatif)',
    notes: '',
  });

  const eggRecords = React.useMemo(
    () => snapshot.productionRecords.filter((p) => p.production_category === 'eggs'),
    [snapshot.productionRecords]
  );
  const milkRecords = React.useMemo(
    () => snapshot.productionRecords.filter((p) => p.production_category === 'milk'),
    [snapshot.productionRecords]
  );

  const hdp = calculateHDP({
    dailyRecords: eggRecords.map((er) => ({
      date: String(er.record_date),
      eggsTotal: Number(er.eggs_total ?? 0),
      liveHenPopulation: Number(er.live_hen_population ?? 1),
    })),
  });

  const distinctMilkDays = new Set(milkRecords.map((m) => String(m.record_date))).size;
  const distinctLactatingIds = new Set(milkRecords.map((m) => String(m.animal_id))).size;
  const totalMilkLiters = milkRecords.reduce(
    (acc, m) => acc + Number(m.total_quantity ?? 0),
    0
  );
  const milkProductivity = calculateMilkProductivity({
    totalMilkLiters,
    lactatingAnimalsCount: Math.max(distinctLactatingIds, 1),
    measurementDays: Math.max(distinctMilkDays, 1),
  });

  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));
  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));

  const eggChartByDate = React.useMemo(() => {
    const map = new Map<string, { tanggal: string; normal: number; nonNormal: number }>();
    for (const r of [...eggRecords].reverse()) {
      const d = formatDateID(String(r.record_date));
      const prev = map.get(d) ?? { tanggal: d, normal: 0, nonNormal: 0 };
      prev.normal += Number(r.eggs_normal ?? 0);
      prev.nonNormal +=
        Number(r.eggs_cracked ?? 0) +
        Number(r.eggs_abnormal ?? 0) +
        Number(r.eggs_culled ?? 0);
      map.set(d, prev);
    }
    return Array.from(map.values());
  }, [eggRecords]);

  const milkChartByDate = React.useMemo(() => {
    const map = new Map<string, { tanggal: string; totalLiter: number; layakJual: number }>();
    for (const r of [...milkRecords].reverse()) {
      const d = formatDateID(String(r.record_date));
      const prev = map.get(d) ?? { tanggal: d, totalLiter: 0, layakJual: 0 };
      prev.totalLiter = Number((prev.totalLiter + Number(r.total_quantity ?? 0)).toFixed(2));
      prev.layakJual = Number((prev.layakJual + Number(r.marketable_quantity ?? 0)).toFixed(2));
      map.set(d, prev);
    }
    return Array.from(map.values());
  }, [milkRecords]);

  async function submitEgg(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_egg_production',
      {
        ...eggForm,
        live_hen_population: Number(eggForm.live_hen_population),
        eggs_normal: Number(eggForm.eggs_normal),
        eggs_cracked: Number(eggForm.eggs_cracked),
        eggs_abnormal: Number(eggForm.eggs_abnormal),
        eggs_culled: Number(eggForm.eggs_culled),
        eggs_weight_kg: eggForm.eggs_weight_kg ? Number(eggForm.eggs_weight_kg) : null,
        eggs_sold: Number(eggForm.eggs_sold),
      },
      { successMessage: 'Produksi telur harian berhasil dicatat.' }
    );
    if (res.ok) setOpenEgg(false);
  }

  async function submitMilk(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_milk_production',
      {
        ...milkForm,
        lactation_period: Number(milkForm.lactation_period),
        milk_morning_liters: Number(milkForm.milk_morning_liters),
        milk_noon_liters: Number(milkForm.milk_noon_liters),
        milk_evening_liters: Number(milkForm.milk_evening_liters),
        marketable_liters: Number(milkForm.marketable_liters),
      },
      { successMessage: 'Produksi pemerahan susu berhasil dicatat.' }
    );
    if (res.ok) setOpenMilk(false);
  }

  const eggColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'record_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.record_date)),
    },
    {
      id: 'flock',
      header: 'Flock / Batch Petelur',
      cell: ({ row }) => groupMap.get(String(row.original.group_id))?.code ?? '—',
    },
    {
      accessorKey: 'live_hen_population',
      header: 'Populasi Hidup',
      cell: ({ row }) => formatNumberID(Number(row.original.live_hen_population), 0, 'ekor'),
    },
    {
      accessorKey: 'eggs_total',
      header: 'Total Telur',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatNumberID(Number(row.original.eggs_total), 0, 'butir')}
        </span>
      ),
    },
    {
      id: 'breakdown',
      header: 'Normal / Retak / Abnormal / Afkir',
      cell: ({ row }) =>
        `${String(row.original.eggs_normal)} / ${String(row.original.eggs_cracked)} / ${String(
          row.original.eggs_abnormal
        )} / ${String(row.original.eggs_culled)}`,
    },
    {
      id: 'hdp',
      header: 'HDP Harian',
      cell: ({ row }) => {
        const pop = Number(row.original.live_hen_population ?? 0);
        const tot = Number(row.original.eggs_total ?? 0);
        return pop > 0 ? <Badge variant="avian">{formatNumberID((tot / pop) * 100, 2)}%</Badge> : '—';
      },
    },
    {
      accessorKey: 'eggs_weight_kg',
      header: 'Berat Total',
      cell: ({ row }) =>
        row.original.eggs_weight_kg
          ? formatNumberID(Number(row.original.eggs_weight_kg), 2, 'kg')
          : '—',
    },
  ];

  const milkColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'record_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.record_date)),
    },
    {
      id: 'animal',
      header: 'Ternak Laktasi',
      cell: ({ row }) => {
        const a = animalMap.get(String(row.original.animal_id));
        return a ? `${a.animal_code} — ${a.name ?? a.species_name}` : '—';
      },
    },
    {
      accessorKey: 'lactation_period',
      header: 'Laktasi Ke-',
      cell: ({ row }) => `Laktasi ${String(row.original.lactation_period ?? 1)}`,
    },
    {
      id: 'sessions',
      header: 'Pagi / Siang / Sore (L)',
      cell: ({ row }) =>
        `${formatNumberID(Number(row.original.milk_morning_liters ?? 0), 1)} / ${formatNumberID(
          Number(row.original.milk_noon_liters ?? 0),
          1
        )} / ${formatNumberID(Number(row.original.milk_evening_liters ?? 0), 1)}`,
    },
    {
      accessorKey: 'total_quantity',
      header: 'Total Susu',
      cell: ({ row }) => (
        <span className="font-semibold text-primary tabular-nums">
          {formatNumberID(Number(row.original.total_quantity), 2, 'liter')}
        </span>
      ),
    },
    {
      accessorKey: 'marketable_quantity',
      header: 'Layak Jual',
      cell: ({ row }) => formatNumberID(Number(row.original.marketable_quantity), 2, 'liter'),
    },
    { accessorKey: 'milk_quality_grade', header: 'Kualitas Susu' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pencatatan & Analisis Hasil Produksi"
        description="Memisahkan indikator produksi berdasarkan satuan komoditas yang relevan: Produksi Telur (butir & HDP %) dan Produksi Susu Segar (liter & liter/ekor/hari). Mendukung input offline."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Produksi' },
        ]}
        actions={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpenMilk(true)}>
                <Milk className="h-4 w-4" />
                Catat Susu Perah
              </Button>
              <Button size="sm" onClick={() => setOpenEgg(true)}>
                <Egg className="h-4 w-4" />
                Catat Produksi Telur
              </Button>
            </>
          ) : undefined
        }
      />

      {/* KPI Terpisah Satuan (Tidak Menjumlahkan Butir & Liter!) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Telur Tercatat</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(
                eggRecords.reduce((acc, e) => acc + Number(e.eggs_total ?? 0), 0),
                0,
                'butir'
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">Satuan: butir telur unggas</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Rata-rata Hen Day Production</p>
            <p className="mt-1 text-xl font-bold text-amber-700 tabular-nums">
              {hdp.value !== null ? `${formatNumberID(hdp.value, 2)}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">{hdp.formula}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Susu Segar Tercatat</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalMilkLiters, 2, 'liter')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Satuan: liter susu ruminansia</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Produktivitas Susu Laktasi</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {milkRecords.length > 0 && milkProductivity.value !== null
                ? formatNumberID(milkProductivity.value, 2, 'liter/ekor/hari')
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Populasi laktasi aktif</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-3">
        <Button size="sm" variant={tab === 'eggs' ? 'primary' : 'outline'} onClick={() => setTab('eggs')}>
          Produksi Telur Unggas ({eggRecords.length})
        </Button>
        <Button size="sm" variant={tab === 'milk' ? 'primary' : 'outline'} onClick={() => setTab('milk')}>
          Produksi Susu Ruminansia ({milkRecords.length})
        </Button>
      </div>

      {tab === 'eggs' ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Grafik Produksi Telur Harian (Butir)</CardTitle>
              <CardDescription>Perbandingan telur normal layak jual dengan telur retak/afkir.</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eggChartByDate}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="normal" name="Telur Normal (butir)" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="nonNormal" name="Retak/Abnormal/Afkir (butir)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <DataTable columns={eggColumns} data={eggRecords} />
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Grafik Produksi Susu Seluruh Populasi Laktasi (Liter)</CardTitle>
              <CardDescription>Total liter pemerahan harian dibanding volume susu layak jual.</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={milkChartByDate}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit=" L" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="totalLiter" name="Total Pemerahan (liter)" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="layakJual" name="Layak Jual (liter)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <DataTable columns={milkColumns} data={milkRecords} />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Telur */}
      <DialogModal open={openEgg} onOpenChange={setOpenEgg} title="Catat Produksi Telur Harian (Mendukung Offline)">
        <form onSubmit={submitEgg} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Flock / Kelompok Petelur" required>
            <NativeSelect
              value={eggForm.group_id}
              onChange={(e) => {
                const grp = layerGroups.find((g) => g.id === e.target.value);
                setEggForm({
                  ...eggForm,
                  group_id: e.target.value,
                  live_hen_population: grp ? String(grp.current_population) : eggForm.live_hen_population,
                });
              }}
            >
              {layerGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Produksi" required>
            <Input
              type="date"
              required
              value={eggForm.record_date}
              onChange={(e) => setEggForm({ ...eggForm, record_date: e.target.value })}
            />
          </FormField>
          <FormField label="Populasi Ayam/Unggas Hidup" required>
            <Input
              type="number"
              min={1}
              unit="ekor"
              required
              value={eggForm.live_hen_population}
              onChange={(e) => setEggForm({ ...eggForm, live_hen_population: e.target.value })}
            />
          </FormField>
          <FormField label="Telur Normal" required>
            <Input
              type="number"
              min={0}
              unit="butir"
              required
              value={eggForm.eggs_normal}
              onChange={(e) => setEggForm({ ...eggForm, eggs_normal: e.target.value })}
            />
          </FormField>
          <FormField label="Telur Retak">
            <Input
              type="number"
              min={0}
              unit="butir"
              value={eggForm.eggs_cracked}
              onChange={(e) => setEggForm({ ...eggForm, eggs_cracked: e.target.value })}
            />
          </FormField>
          <FormField label="Telur Abnormal">
            <Input
              type="number"
              min={0}
              unit="butir"
              value={eggForm.eggs_abnormal}
              onChange={(e) => setEggForm({ ...eggForm, eggs_abnormal: e.target.value })}
            />
          </FormField>
          <FormField label="Telur Afkir">
            <Input
              type="number"
              min={0}
              unit="butir"
              value={eggForm.eggs_culled}
              onChange={(e) => setEggForm({ ...eggForm, eggs_culled: e.target.value })}
            />
          </FormField>
          <FormField label="Berat Total Telur (Opsional)">
            <Input
              type="number"
              step="0.05"
              unit="kg"
              value={eggForm.eggs_weight_kg}
              onChange={(e) => setEggForm({ ...eggForm, eggs_weight_kg: e.target.value })}
            />
          </FormField>
          <FormField label="Jumlah Telur Dijual">
            <Input
              type="number"
              min={0}
              unit="butir"
              value={eggForm.eggs_sold}
              onChange={(e) => setEggForm({ ...eggForm, eggs_sold: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenEgg(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Produksi Telur</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Susu */}
      <DialogModal open={openMilk} onOpenChange={setOpenMilk} title="Catat Produksi Pemerahan Susu (Mendukung Offline)">
        <form onSubmit={submitMilk} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Individu Ternak Perah" required>
            <NativeSelect
              value={milkForm.animal_id}
              onChange={(e) => setMilkForm({ ...milkForm, animal_id: e.target.value })}
            >
              {dairyFemales.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.animal_code} — {a.name ?? a.species_name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Pemerahan" required>
            <Input
              type="date"
              required
              value={milkForm.record_date}
              onChange={(e) => setMilkForm({ ...milkForm, record_date: e.target.value })}
            />
          </FormField>
          <FormField label="Pemerahan Pagi" required>
            <Input
              type="number"
              step="0.1"
              min={0}
              unit="liter"
              required
              value={milkForm.milk_morning_liters}
              onChange={(e) => setMilkForm({ ...milkForm, milk_morning_liters: e.target.value })}
            />
          </FormField>
          <FormField label="Pemerahan Siang (Jika Ada)">
            <Input
              type="number"
              step="0.1"
              min={0}
              unit="liter"
              value={milkForm.milk_noon_liters}
              onChange={(e) => setMilkForm({ ...milkForm, milk_noon_liters: e.target.value })}
            />
          </FormField>
          <FormField label="Pemerahan Sore" required>
            <Input
              type="number"
              step="0.1"
              min={0}
              unit="liter"
              required
              value={milkForm.milk_evening_liters}
              onChange={(e) => setMilkForm({ ...milkForm, milk_evening_liters: e.target.value })}
            />
          </FormField>
          <FormField label="Volume Susu Layak Jual" required>
            <Input
              type="number"
              step="0.1"
              min={0}
              unit="liter"
              required
              value={milkForm.marketable_liters}
              onChange={(e) => setMilkForm({ ...milkForm, marketable_liters: e.target.value })}
            />
          </FormField>
          <FormField label="Periode Laktasi Ke-">
            <Input
              type="number"
              min={1}
              value={milkForm.lactation_period}
              onChange={(e) => setMilkForm({ ...milkForm, lactation_period: e.target.value })}
            />
          </FormField>
          <FormField label="Kualitas Susu (BJ / Uji Alkohol)">
            <Input
              value={milkForm.milk_quality_grade}
              onChange={(e) => setMilkForm({ ...milkForm, milk_quality_grade: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenMilk(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Pemerahan Susu</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
