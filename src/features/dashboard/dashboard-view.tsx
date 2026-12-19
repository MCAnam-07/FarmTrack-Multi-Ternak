'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Beef,
  Bird,
  Egg,
  FileSpreadsheet,
  Layers,
  Package,
  Rabbit,
  Stethoscope,
  Wallet,
  Wheat,
} from 'lucide-react';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { calculateHPP, type HppCostLine } from '@/lib/calculations/finance-hpp';
import { calculateMortalityRate } from '@/lib/calculations/livestock-metrics';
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
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';

const CHART_COLORS = ['#166534', '#16a34a', '#0d9488', '#f59e0b', '#dc2626', '#475569'];

export function DashboardAnalyticsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const [dateFrom, setDateFrom] = React.useState('2026-06-01');
  const [dateTo, setDateTo] = React.useState(todayISODate());
  const [groupTypeFilter, setGroupTypeFilter] = React.useState<
    'all' | 'avian' | 'ruminant' | 'monogastric'
  >('all');
  const [locationFilter, setLocationFilter] = React.useState('all');
  const [housingFilter, setHousingFilter] = React.useState('all');
  const [batchFilter, setBatchFilter] = React.useState('all');
  const [cycleFilter, setCycleFilter] = React.useState('all');

  const allowedHousingIds = React.useMemo(() => {
    return new Set(
      snapshot.housingUnits
        .filter((h) => (locationFilter === 'all' ? true : h.location_id === locationFilter))
        .filter((h) => (housingFilter === 'all' ? true : h.id === housingFilter))
        .map((h) => h.id)
    );
  }, [snapshot.housingUnits, locationFilter, housingFilter]);

  const filteredGroups = React.useMemo(() => {
    return snapshot.groups.filter((g) => {
      if (groupTypeFilter !== 'all' && g.livestock_group !== groupTypeFilter) return false;
      if (batchFilter !== 'all' && g.id !== batchFilter) return false;
      if (cycleFilter !== 'all' && g.cycle_id !== cycleFilter) return false;
      if (
        (locationFilter !== 'all' || housingFilter !== 'all') &&
        (!g.housing_unit_id || !allowedHousingIds.has(g.housing_unit_id))
      ) {
        return false;
      }
      return true;
    });
  }, [
    snapshot.groups,
    groupTypeFilter,
    batchFilter,
    cycleFilter,
    locationFilter,
    housingFilter,
    allowedHousingIds,
  ]);

  const filteredAnimals = React.useMemo(() => {
    return snapshot.animals.filter((a) => {
      if (groupTypeFilter !== 'all' && a.livestock_group !== groupTypeFilter) return false;
      if (batchFilter !== 'all' && a.group_id !== batchFilter) return false;
      if (cycleFilter !== 'all' && a.cycle_id !== cycleFilter) return false;
      if (
        (locationFilter !== 'all' || housingFilter !== 'all') &&
        (!a.housing_unit_id || !allowedHousingIds.has(a.housing_unit_id))
      ) {
        return false;
      }
      return true;
    });
  }, [
    snapshot.animals,
    groupTypeFilter,
    batchFilter,
    cycleFilter,
    locationFilter,
    housingFilter,
    allowedHousingIds,
  ]);

  const filteredGroupIds = new Set(filteredGroups.map((g) => g.id));
  const filteredAnimalIds = new Set(filteredAnimals.map((a) => a.id));

  const inDateRange = (dateStr: unknown) => {
    const d = String(dateStr ?? '');
    if (!d) return true;
    return d >= dateFrom && d <= dateTo;
  };

  const matchesTarget = (rec: Record<string, unknown>) => {
    if (rec.group_id) return filteredGroupIds.has(String(rec.group_id));
    if (rec.animal_id) return filteredAnimalIds.has(String(rec.animal_id));
    return groupTypeFilter === 'all' && batchFilter === 'all';
  };

  // 1-4. Populasi per kelompok komoditas
  const avianPopulation = filteredGroups
    .filter((g) => g.livestock_group === 'avian' && g.status === 'active')
    .reduce((acc, g) => acc + g.current_population, 0);

  const ruminantPopulation =
    filteredAnimals.filter(
      (a) => a.livestock_group === 'ruminant' && a.status === 'active' && !a.group_id
    ).length +
    filteredGroups
      .filter((g) => g.livestock_group === 'ruminant' && g.status === 'active')
      .reduce((acc, g) => acc + g.current_population, 0);

  const monogastricPopulation =
    filteredAnimals.filter(
      (a) => a.livestock_group === 'monogastric' && a.status === 'active' && !a.group_id
    ).length +
    filteredGroups
      .filter((g) => g.livestock_group === 'monogastric' && g.status === 'active')
      .reduce((acc, g) => acc + g.current_population, 0);

  const totalPopulation = avianPopulation + ruminantPopulation + monogastricPopulation;

  // 5. Total Kematian pada periode filter
  const filteredPopEvents = snapshot.populationEvents.filter(
    (e) => inDateRange(e.event_date) && matchesTarget(e)
  );
  const totalMortality = filteredPopEvents
    .filter((e) => e.event_type === 'mortality')
    .reduce((acc, e) => acc + Number(e.quantity ?? 0), 0);
  const totalInitialAtRisk =
    filteredGroups.reduce((acc, g) => acc + g.initial_population, 0) +
    filteredAnimals.filter((a) => !a.group_id).length;
  const overallMortalityPct = calculateMortalityRate({
    mortalities: totalMortality,
    initialPopulation: Math.max(totalInitialAtRisk, 1),
  });

  // 6. Pemakaian Pakan (ledger out_usage pakan + feed_records tanpa ledger)
  const filteredFeedRecords = snapshot.feedRecords.filter(
    (f) => inDateRange(f.feed_date) && matchesTarget(f)
  );
  const feedConsumedDailyLogsKg = filteredFeedRecords.reduce(
    (acc, f) => acc + Number(f.quantity_consumed_kg ?? 0),
    0
  );
  const feedLedgerUsageKg =
    groupTypeFilter === 'all' && batchFilter === 'all'
      ? snapshot.inventoryTransactions
          .filter((tx) => {
            if (tx.transaction_type !== 'out_usage' || !inDateRange(tx.transaction_date))
              return false;
            const item = snapshot.inventoryItems.find((i) => i.id === tx.inventory_item_id);
            return (
              item?.item_category === 'finished_feed' || item?.item_category === 'raw_feed'
            );
          })
          .reduce((acc, tx) => acc + Number(tx.quantity ?? 0), 0)
      : 0;
  const totalFeedUsageKg = Math.max(feedLedgerUsageKg, feedConsumedDailyLogsKg);

  // 7. Jumlah Ternak Sakit (belum recovered)
  const sickCount = snapshot.healthRecords
    .filter(
      (h) =>
        inDateRange(h.checkup_date) &&
        matchesTarget(h) &&
        !['recovered', 'deceased'].includes(String(h.recovery_status))
    )
    .reduce((acc, h) => acc + Number(h.affected_count ?? 0), 0);

  // 8. Produksi Harian / Periode (TERPISAH SATUAN: Butir Telur vs Liter Susu!)
  const filteredProd = snapshot.productionRecords.filter(
    (p) => inDateRange(p.record_date) && matchesTarget(p)
  );
  const totalEggsPeriod = filteredProd
    .filter((p) => p.production_category === 'eggs')
    .reduce((acc, p) => acc + Number(p.eggs_total ?? 0), 0);
  const totalMilkPeriod = filteredProd
    .filter((p) => p.production_category === 'milk')
    .reduce((acc, p) => acc + Number(p.total_quantity ?? 0), 0);

  // 9. Stok Bahan & Pakan Jadi (kg)
  const totalFeedStockKg = snapshot.inventoryItems
    .filter(
      (i) =>
        (i.item_category === 'raw_feed' || i.item_category === 'finished_feed') &&
        i.unit === 'kg'
    )
    .reduce((acc, i) => acc + Number(i.current_stock ?? 0), 0);

  // 10. Total Biaya Operasional (Teralokasi tanpa hitung ganda)
  const catMap = new Map(snapshot.financialCategories.map((c) => [String(c.id), c]));
  const filteredFinTx = snapshot.financialTransactions.filter((t) =>
    inDateRange(t.transaction_date)
  );
  const totalAllocatedCosts = snapshot.costAllocations
    .filter((ca) => inDateRange(ca.allocation_date) && matchesTarget(ca))
    .reduce((acc, ca) => acc + Number(ca.allocated_amount ?? 0), 0);

  // Data untuk 9 Grafik Analitik
  const chart1Population = [
    { komoditas: 'Unggas (ekor)', populasi: avianPopulation },
    { komoditas: 'Ruminansia (ekor)', populasi: ruminantPopulation },
    { komoditas: 'Monogastrik (ekor)', populasi: monogastricPopulation },
  ];

  const chart2Mortality = filteredGroups.map((g) => {
    const dead = snapshot.populationEvents
      .filter((e) => e.group_id === g.id && e.event_type === 'mortality')
      .reduce((acc, e) => acc + Number(e.quantity ?? 0), 0);
    const rate = g.initial_population > 0 ? Number(((dead / g.initial_population) * 100).toFixed(2)) : 0;
    return { batch: g.code, kematianEkor: dead, mortalitasPct: rate };
  });

  const chart3Growth = snapshot.weightRecords
    .filter((w) => inDateRange(w.record_date) && matchesTarget(w))
    .slice()
    .reverse()
    .map((w) => ({
      tanggal: formatDateID(String(w.record_date)),
      bobotKg: Number(w.weight_kg),
      mode: w.measurement_mode === 'individual' ? 'Individu' : 'Sampling Kelompok',
    }));

  const chart4Feed = filteredFeedRecords
    .slice()
    .reverse()
    .map((f) => ({
      tanggal: formatDateID(String(f.feed_date)),
      konsumsiKg: Number(f.quantity_consumed_kg),
    }));

  const chart5Eggs = filteredProd
    .filter((p) => p.production_category === 'eggs')
    .slice()
    .reverse()
    .map((p) => ({
      tanggal: formatDateID(String(p.record_date)),
      telurButir: Number(p.eggs_total ?? 0),
      layakJualButir: Number(p.marketable_quantity ?? 0),
    }));

  const chart6Milk = filteredProd
    .filter((p) => p.production_category === 'milk')
    .slice()
    .reverse()
    .map((p) => ({
      tanggal: formatDateID(String(p.record_date)),
      susuLiter: Number(p.total_quantity ?? 0),
    }));

  const expenseByCategoryMap = new Map<string, number>();
  for (const tx of filteredFinTx.filter((t) => t.flow_type === 'expense')) {
    const cName = String(catMap.get(String(tx.category_id))?.name ?? 'Lainnya');
    expenseByCategoryMap.set(cName, (expenseByCategoryMap.get(cName) ?? 0) + Number(tx.amount ?? 0));
  }
  const chart7Expenses = Array.from(expenseByCategoryMap.entries()).map(([kategori, nominal]) => ({
    kategori: kategori.length > 22 ? `${kategori.slice(0, 22)}…` : kategori,
    nominal,
  }));

  const totalIncomePeriod = filteredFinTx
    .filter((t) => t.flow_type === 'income')
    .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
  const totalExpensePeriod = filteredFinTx
    .filter((t) => t.flow_type === 'expense')
    .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);

  const chart8IncomeVsExpense = [
    { arus: 'Pendapatan (IDR)', nominal: totalIncomePeriod },
    { arus: 'Biaya Produksi Teralokasi (IDR)', nominal: totalAllocatedCosts },
    { arus: 'Total Kas Keluar (IDR)', nominal: totalExpensePeriod },
  ];

  // Chart 9: HPP per Batch dengan label satuan eksplisit di sumbu kategori!
  const chart9Hpp = filteredGroups.map((g) => {
    const sp = snapshot.species.find((s) => s.id === g.species_id);
    const allocs: HppCostLine[] = snapshot.costAllocations
      .filter((ca) => ca.group_id === g.id)
      .map((ca) => ({
        id: String(ca.id),
        sourceType: ca.source_type as HppCostLine['sourceType'],
        amount: Number(ca.allocated_amount ?? 0),
        costBehavior: (ca.cost_behavior as 'fixed' | 'variable') ?? 'variable',
        costTraceability: (ca.cost_traceability as 'direct' | 'indirect') ?? 'direct',
      }));

    if (sp?.supports_egg_production) {
      const eggs = snapshot.productionRecords
        .filter((p) => p.group_id === g.id && p.production_category === 'eggs')
        .reduce((acc, p) => acc + Number(p.marketable_quantity ?? 0), 0);
      const res = calculateHPP({
        costLines: allocs,
        outputs: [{ marketableQuantity: eggs, unit: 'butir' }],
      });
      return {
        labelSatuan: `${g.code} (IDR/butir)`,
        hpp: res.value.hppPerUnit ?? 0,
      };
    }

    const latestW = snapshot.weightRecords
      .filter((w) => w.group_id === g.id)
      .sort((a, b) => String(b.record_date).localeCompare(String(a.record_date)))[0];
    const estKg = latestW ? g.current_population * Number(latestW.weight_kg) : 0;
    const res = calculateHPP({
      costLines: allocs,
      outputs: [{ marketableQuantity: estKg, unit: 'kg' }],
    });
    return {
      labelSatuan: `${g.code} (IDR/kg)`,
      hpp: res.value.hppPerUnit ?? 0,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Operasional & Analitik Multi-Ternak"
        description={`Sumber Data: Database PostgreSQL (${snapshot.farm.name}) • Periode Filter: ${formatDateID(dateFrom)} s.d. ${formatDateID(dateTo)} (WITA)`}
        badge={snapshot.farm.is_demo ? <Badge variant="demo">DATA DEMO</Badge> : undefined}
        actions={
          <Button asChild size="sm">
            <Link href="/reports">
              <FileSpreadsheet className="h-4 w-4" />
              Pusat Laporan &amp; Ekspor
            </Link>
          </Button>
        }
      />

      {/* Panel Filter Dashboard Lengkap (Bagian 12) */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <FormField label="Dari Tanggal">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 text-xs"
            />
          </FormField>
          <FormField label="Sampai Tanggal">
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 text-xs"
            />
          </FormField>
          <FormField label="Kelompok Ternak">
            <NativeSelect
              value={groupTypeFilter}
              onChange={(e) =>
                setGroupTypeFilter(
                  e.target.value as 'all' | 'avian' | 'ruminant' | 'monogastric'
                )
              }
              className="h-9 text-xs"
            >
              <option value="all">Semua Komoditas</option>
              <option value="avian">Unggas (Avian)</option>
              <option value="ruminant">Ruminansia</option>
              <option value="monogastric">Monogastrik Non-Unggas</option>
            </NativeSelect>
          </FormField>
          <FormField label="Lokasi / Zona">
            <NativeSelect
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="h-9 text-xs"
            >
              <option value="all">Semua Lokasi</option>
              {snapshot.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Kandang">
            <NativeSelect
              value={housingFilter}
              onChange={(e) => setHousingFilter(e.target.value)}
              className="h-9 text-xs"
            >
              <option value="all">Semua Kandang</option>
              {snapshot.housingUnits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Siklus / Batch">
            <NativeSelect
              value={cycleFilter}
              onChange={(e) => {
                setCycleFilter(e.target.value);
                setBatchFilter('all');
              }}
              className="h-9 text-xs"
            >
              <option value="all">Semua Siklus</option>
              {snapshot.cycles.map((c) => (
                <option key={String(c.id)} value={String(c.id)}>
                  {String(c.code)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </CardContent>
      </Card>

      {/* 10 Kartu Ringkasan Utama (Bagian 12) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">1. Total Populasi</span>
              <Layers className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalPopulation, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Seluruh ternak aktif terfilter</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">2. Populasi Unggas</span>
              <Bird className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(avianPopulation, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Broiler, Layer &amp; Itik aktif</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">3. Populasi Ruminansia</span>
              <Beef className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(ruminantPopulation, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Sapi, Kambing &amp; Domba</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">4. Monogastrik</span>
              <Rabbit className="h-4 w-4 text-teal-700" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(monogastricPopulation, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Babi &amp; Kelinci aktif</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">5. Total Kematian</span>
              <AlertTriangle className="h-4 w-4 text-danger" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalMortality, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Mortalitas: {formatNumberID(overallMortalityPct.value, 2)}%
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">6. Pemakaian Pakan</span>
              <Wheat className="h-4 w-4 text-amber-700" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalFeedUsageKg, 1, 'kg')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Konsumsi pakan periode filter</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">7. Ternak Sakit</span>
              <Stethoscope className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(sickCount, 0, 'ekor')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Dalam perawatan / pemulihan</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">8. Produksi (Terpisah)</span>
              <Egg className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalEggsPeriod, 0, 'butir')} &bull;{' '}
              {formatNumberID(totalMilkPeriod, 1, 'liter')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Telur &amp; susu tidak digabung</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">9. Stok Bahan Pakan</span>
              <Package className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(totalFeedStockKg, 0, 'kg')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Saldo aktual ledger gudang</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">10. Biaya Operasional</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-1.5 text-base font-bold text-primary tabular-nums">
              {formatCurrencyIDR(totalAllocatedCosts)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Biaya produksi teralokasi</p>
          </CardContent>
        </Card>
      </div>

      {/* 9 Grafik Analitik Terkonteks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Grafik 1: Populasi */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">1. Komposisi Populasi Ternak (ekor)</CardTitle>
            <CardDescription>Sumber: animal_groups &amp; animals aktif</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chart1Population}
                  dataKey="populasi"
                  nameKey="komoditas"
                  innerRadius={45}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {chart1Population.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 2: Mortalitas */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">2. Tingkat Mortalitas per Kelompok (%)</CardTitle>
            <CardDescription>Sumber: population_events (metode initial_plus_additions)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart2Mortality}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="batch" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Bar dataKey="mortalitasPct" name="Mortalitas (%)" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 3: Pertumbuhan Bobot */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">3. Tren Penimbangan Bobot (kg)</CardTitle>
            <CardDescription>Sumber: weight_records pada periode filter</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart3Growth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" kg" />
                <Tooltip />
                <Line type="monotone" dataKey="bobotKg" name="Bobot (kg)" stroke="#166534" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 4: Konsumsi Pakan */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">4. Konsumsi Pakan Tercatat (kg)</CardTitle>
            <CardDescription>Sumber: feed_records (diberikan dikurangi sisa)</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart4Feed}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" kg" />
                <Tooltip />
                <Bar dataKey="konsumsiKg" name="Konsumsi Pakan (kg)" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 5: Produksi Telur */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">5. Produksi Telur Unggas (butir)</CardTitle>
            <CardDescription>Sumber: production_records kategori telur</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart5Eggs}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="telurButir" name="Total (butir)" stroke="#166534" strokeWidth={2} />
                <Line type="monotone" dataKey="layakJualButir" name="Layak Jual" stroke="#16a34a" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 6: Produksi Susu */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">6. Produksi Susu Perah (liter)</CardTitle>
            <CardDescription>Sumber: production_records kategori susu</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart6Milk}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="tanggal" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} unit=" L" />
                <Tooltip />
                <Bar dataKey="susuLiter" name="Susu Segar (liter)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 7: Pengeluaran */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">7. Distribusi Pengeluaran Kas (IDR)</CardTitle>
            <CardDescription>Sumber: financial_transactions kategori beban</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart7Expenses} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="kategori" type="category" width={110} tick={{ fontSize: 9 }} />
                <Tooltip />
                <Bar dataKey="nominal" name="Pengeluaran (IDR)" fill="#475569" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 8: Pendapatan vs Biaya */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">8. Pendapatan vs Biaya Operasional (IDR)</CardTitle>
            <CardDescription>Sumber: financial_transactions &amp; cost_allocations</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart8IncomeVsExpense}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="arus" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="nominal" name="Nominal (IDR)" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Grafik 9: HPP */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">9. HPP per Satuan Output Komoditas</CardTitle>
            <CardDescription>Setiap bar menggunakan satuan output spesifiknya</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart9Hpp}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="labelSatuan" tick={{ fontSize: 9 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="hpp" name="HPP per Satuan (IDR)" fill="#166534" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Ringkasan Jadwal Mendesak */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-primary" />
              Agenda &amp; Pengingat Mendatang ({snapshot.tasks.filter((t) => t.status !== 'completed').length})
            </CardTitle>
            <CardDescription>Jadwal vaksinasi, pemeriksaan kesehatan, dan panen terdekat</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/reminders">Buka Semua Jadwal</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {snapshot.tasks
              .filter((t) => t.status !== 'completed')
              .slice(0, 3)
              .map((t) => (
                <div
                  key={String(t.id)}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={t.priority === 'urgent' ? 'danger' : 'warning'}>
                      {formatDateID(String(t.due_date))}
                    </Badge>
                    <span className="uppercase text-[10px] font-semibold text-slate-500">
                      {String(t.task_category)}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-slate-900">{String(t.title)}</p>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
