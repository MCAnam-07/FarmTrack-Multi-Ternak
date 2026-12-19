'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Calculator, CheckCircle2, Plus, Wallet } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { calculateHPP, type HppCostLine, type HppOutputUnit } from '@/lib/calculations/finance-hpp';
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
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export function FinanceTransactionsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const searchParams = useSearchParams();
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'finance.write');
  const rawTab = searchParams.get('tab');
  const urlTab: 'all' | 'income' | 'expense' | 'allocations' =
    rawTab === 'income' || rawTab === 'expense' || rawTab === 'allocations' ? rawTab : 'all';
  const [tabOverride, setTabOverride] = React.useState<{
    baseUrlTab: string;
    value: 'all' | 'income' | 'expense' | 'allocations';
  } | null>(null);
  const tab = tabOverride && tabOverride.baseUrlTab === urlTab ? tabOverride.value : urlTab;
  const setTab = (next: 'all' | 'income' | 'expense' | 'allocations') =>
    setTabOverride({ baseUrlTab: urlTab, value: next });
  const [openModal, setOpenModal] = React.useState(false);

  const catMap = new Map(snapshot.financialCategories.map((c) => [String(c.id), c]));
  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));

  const [form, setForm] = React.useState({
    flow_type: 'expense' as 'income' | 'expense',
    category_id: String(
      snapshot.financialCategories.find((c) => c.flow_type === 'expense')?.id ?? ''
    ),
    transaction_date: todayISODate(),
    amount: '',
    payment_method: 'transfer',
    counterparty: '',
    group_id: '',
    allocate_to_hpp: true,
    target_output_type: 'live_weight_kg',
    description: '',
  });

  const totalIncome = snapshot.financialTransactions
    .filter((t) => t.flow_type === 'income')
    .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);

  const totalCashExpense = snapshot.financialTransactions
    .filter((t) => t.flow_type === 'expense')
    .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);

  const inventoryPurchaseCash = snapshot.financialTransactions
    .filter((t) => {
      if (t.flow_type !== 'expense') return false;
      const cat = catMap.get(String(t.category_id));
      return Boolean(cat?.is_inventory_purchase);
    })
    .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);

  const totalAllocatedProductionCost = snapshot.costAllocations.reduce(
    (acc, ca) => acc + Number(ca.allocated_amount ?? 0),
    0
  );

  // Laba rugi akrual sederhana = Pendapatan - Biaya Produksi Teralokasi - Biaya Non-Persediaan yang belum dialokasikan
  const nonInventoryDirectExpense = totalCashExpense - inventoryPurchaseCash;
  const operatingCostRecognized = Math.max(totalAllocatedProductionCost, nonInventoryDirectExpense);
  const operatingProfitSimple = totalIncome - operatingCostRecognized;

  const filteredTransactions = React.useMemo(() => {
    if (tab === 'income') {
      return snapshot.financialTransactions.filter((t) => t.flow_type === 'income');
    }
    if (tab === 'expense') {
      return snapshot.financialTransactions.filter((t) => t.flow_type === 'expense');
    }
    return snapshot.financialTransactions;
  }, [snapshot.financialTransactions, tab]);

  async function handleSaveTransaction(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_financial_transaction',
      {
        ...form,
        amount: Number(form.amount),
        group_id: form.group_id || null,
        animal_id: null,
        target_output_type:
          form.flow_type === 'expense' && form.allocate_to_hpp ? form.target_output_type : null,
      },
      { successMessage: 'Transaksi keuangan berhasil dicatat.' }
    );
    if (res.ok) setOpenModal(false);
  }

  const txColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'transaction_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.transaction_date)),
    },
    { accessorKey: 'transaction_code', header: 'Kode' },
    {
      id: 'category',
      header: 'Kategori & Klasifikasi Biaya',
      cell: ({ row }) => {
        const cat = catMap.get(String(row.original.category_id));
        return (
          <div>
            <p className="font-semibold text-slate-900">{String(cat?.name ?? '—')}</p>
            {cat?.cost_behavior ? (
              <p className="text-[11px] text-slate-500">
                {cat.cost_behavior === 'fixed' ? 'Biaya Tetap' : 'Biaya Variabel'} &bull;{' '}
                {cat.cost_traceability === 'direct' ? 'Langsung' : 'Tidak Langsung'}
                {cat.is_inventory_purchase ? ' • Pembelian Stok Persediaan' : ''}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      accessorKey: 'flow_type',
      header: 'Arus Kas',
      cell: ({ row }) => (
        <Badge variant={row.original.flow_type === 'income' ? 'success' : 'warning'}>
          {row.original.flow_type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
        </Badge>
      ),
    },
    {
      accessorKey: 'amount',
      header: 'Nominal (IDR)',
      cell: ({ row }) => (
        <span
          className={`font-bold tabular-nums ${
            row.original.flow_type === 'income' ? 'text-emerald-800' : 'text-slate-900'
          }`}
        >
          {formatCurrencyIDR(Number(row.original.amount))}
        </span>
      ),
    },
    { accessorKey: 'counterparty', header: 'Pihak Terkait' },
    { accessorKey: 'description', header: 'Deskripsi' },
  ];

  const allocColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'allocation_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.allocation_date)),
    },
    {
      id: 'group',
      header: 'Batch / Kelompok Target',
      cell: ({ row }) =>
        row.original.group_id
          ? groupMap.get(String(row.original.group_id))?.code ?? '—'
          : 'Umum Siklus',
    },
    {
      accessorKey: 'source_type',
      header: 'Sumber Biaya',
      cell: ({ row }) => <Badge variant="info">{String(row.original.source_type)}</Badge>,
    },
    {
      id: 'classification',
      header: 'Sifat Biaya',
      cell: ({ row }) =>
        `${row.original.cost_behavior === 'fixed' ? 'Tetap' : 'Variabel'} / ${
          row.original.cost_traceability === 'direct' ? 'Langsung' : 'Tidak Langsung'
        }`,
    },
    { accessorKey: 'target_output_type', header: 'Satuan Output HPP' },
    {
      accessorKey: 'allocated_amount',
      header: 'Biaya Teralokasi',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatCurrencyIDR(Number(row.original.allocated_amount))}
        </span>
      ),
    },
    { accessorKey: 'notes', header: 'Rincian' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Keuangan, Arus Kas & Alokasi Biaya"
        description="Memisahkan arus kas pembelian stok persediaan dari alokasi biaya pemakaian stok (WAC) agar tidak terjadi penghitungan ganda dalam biaya produksi."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Keuangan' }]}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/finance/hpp">
                <Calculator className="h-4 w-4" />
                Analisis HPP per Komoditas
              </Link>
            </Button>
            {canWrite ? (
              <Button size="sm" onClick={() => setOpenModal(true)}>
                <Plus className="h-4 w-4" />
                Catat Transaksi Keuangan
              </Button>
            ) : null}
          </>
        }
      />

      {/* Ringkasan Arus Kas & Laba Rugi Sederhana */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Pemasukan Kas</p>
            <p className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
              {formatCurrencyIDR(totalIncome)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Penjualan ternak, telur &amp; susu</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total Pengeluaran Kas</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatCurrencyIDR(totalCashExpense)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Termasuk pembelian stok: {formatCurrencyIDR(inventoryPurchaseCash)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Biaya Produksi Teralokasi (HPP)</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {formatCurrencyIDR(totalAllocatedProductionCost)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Tanpa hitung ganda pembelian stok</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Estimasi Laba/Rugi Operasional</p>
              <Badge variant="warning">Sementara</Badge>
            </div>
            <p
              className={`mt-1 text-xl font-bold tabular-nums ${
                operatingProfitSimple >= 0 ? 'text-emerald-800' : 'text-danger'
              }`}
            >
              {formatCurrencyIDR(operatingProfitSimple)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Batch broiler aktif belum dipanen penuh
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button size="sm" variant={tab === 'all' ? 'primary' : 'outline'} onClick={() => setTab('all')}>
          Semua Transaksi ({snapshot.financialTransactions.length})
        </Button>
        <Button size="sm" variant={tab === 'income' ? 'primary' : 'outline'} onClick={() => setTab('income')}>
          Pemasukan
        </Button>
        <Button size="sm" variant={tab === 'expense' ? 'primary' : 'outline'} onClick={() => setTab('expense')}>
          Pengeluaran
        </Button>
        <Button
          size="sm"
          variant={tab === 'allocations' ? 'primary' : 'outline'}
          onClick={() => setTab('allocations')}
        >
          Alokasi Biaya Produksi ({snapshot.costAllocations.length})
        </Button>
      </div>

      <Card>
        <CardContent className="p-5">
          {tab === 'allocations' ? (
            <DataTable columns={allocColumns} data={snapshot.costAllocations} />
          ) : (
            <DataTable columns={txColumns} data={filteredTransactions} />
          )}
        </CardContent>
      </Card>

      {/* Modal Tambah Transaksi */}
      <DialogModal open={openModal} onOpenChange={setOpenModal} title="Catat Transaksi Pemasukan / Pengeluaran">
        <form onSubmit={handleSaveTransaction} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Jenis Arus Kas" required>
            <NativeSelect
              value={form.flow_type}
              onChange={(e) => {
                const ft = e.target.value as 'income' | 'expense';
                const firstCat = snapshot.financialCategories.find((c) => c.flow_type === ft);
                setForm({
                  ...form,
                  flow_type: ft,
                  category_id: String(firstCat?.id ?? ''),
                });
              }}
            >
              <option value="income">Pemasukan (Pendapatan)</option>
              <option value="expense">Pengeluaran (Biaya / Pembelian)</option>
            </NativeSelect>
          </FormField>

          <FormField label="Kategori Keuangan" required>
            <NativeSelect
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            >
              {snapshot.financialCategories
                .filter((c) => c.flow_type === form.flow_type)
                .map((c) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {String(c.name)}
                    {c.is_inventory_purchase ? ' (Stok Persediaan)' : ''}
                  </option>
                ))}
            </NativeSelect>
          </FormField>

          <FormField label="Tanggal Transaksi" required>
            <Input
              type="date"
              required
              value={form.transaction_date}
              onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
            />
          </FormField>

          <FormField label="Nominal Transaksi" required>
            <Input
              type="number"
              min={1}
              unit="IDR"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </FormField>

          <FormField label="Metode Pembayaran">
            <NativeSelect
              value={form.payment_method}
              onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            >
              <option value="transfer">Transfer Bank</option>
              <option value="cash">Tunai</option>
              <option value="credit">Tempo / Kredit</option>
            </NativeSelect>
          </FormField>

          <FormField label="Pembeli / Supplier / Penerima">
            <Input
              value={form.counterparty}
              onChange={(e) => setForm({ ...form, counterparty: e.target.value })}
            />
          </FormField>

          <FormField label="Hubungkan dengan Batch / Kelompok (Opsional)">
            <NativeSelect
              value={form.group_id}
              onChange={(e) => setForm({ ...form, group_id: e.target.value })}
            >
              <option value="">— Tingkat Peternakan Umum —</option>
              {snapshot.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          {form.flow_type === 'expense' ? (
            <FormField label="Jenis Output HPP Sasaran">
              <NativeSelect
                value={form.target_output_type}
                onChange={(e) => setForm({ ...form, target_output_type: e.target.value })}
              >
                <option value="live_weight_kg">Bobot Hidup (kg)</option>
                <option value="eggs_butir">Telur Layak Jual (butir)</option>
                <option value="milk_liter">Susu Segar Layak Jual (liter)</option>
                <option value="head_ekor">Anakan / Ternak Hidup (ekor)</option>
              </NativeSelect>
            </FormField>
          ) : null}

          <FormField label="Deskripsi Transaksi" required className="sm:col-span-2">
            <Input
              required
              placeholder="Contoh: Pembayaran listrik kandang atau penjualan telur..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </FormField>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Transaksi</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function HppAnalysisView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  // Bangun kartu analisis HPP terpisah per Batch / Jenis Output (DILARANG mencampur kg, butir, liter!)
  const hppProfiles = React.useMemo(() => {
    const cards: Array<{
      id: string;
      title: string;
      subtitle: string;
      outputUnitLabel: string;
      result: ReturnType<typeof calculateHPP>;
    }> = [];

    // 1. HPP per Batch Kelompok Aktif
    for (const grp of snapshot.groups) {
      const sp = snapshot.species.find((s) => s.id === grp.species_id);
      const allocs = snapshot.costAllocations.filter((ca) => ca.group_id === grp.id);

      const costLines: HppCostLine[] = allocs.map((ca) => ({
        id: String(ca.id),
        sourceType: ca.source_type as HppCostLine['sourceType'],
        amount: Number(ca.allocated_amount ?? 0),
        costBehavior: (ca.cost_behavior as 'fixed' | 'variable') ?? 'variable',
        costTraceability: (ca.cost_traceability as 'direct' | 'indirect') ?? 'direct',
      }));

      // Jika belum ada alokasi formal, ambil pemakaian pakan langsung dari feed_records batch tersebut
      if (costLines.length === 0) {
        const directFeeds = snapshot.feedRecords.filter((f) => f.group_id === grp.id);
        for (const f of directFeeds) {
          costLines.push({
            id: String(f.id),
            sourceType: 'inventory_usage',
            amount: Number(f.total_cost ?? 0),
            costBehavior: 'variable',
            costTraceability: 'direct',
          });
        }
      }

      let unit: HppOutputUnit = 'kg';
      let marketableOutput = 0;

      if (sp?.supports_egg_production) {
        unit = 'butir';
        marketableOutput = snapshot.productionRecords
          .filter((p) => p.group_id === grp.id && p.production_category === 'eggs')
          .reduce((acc, p) => acc + Number(p.marketable_quantity ?? 0), 0);
      } else {
        unit = 'kg';
        const latestW = snapshot.weightRecords
          .filter((w) => w.group_id === grp.id)
          .sort((a, b) => String(b.record_date).localeCompare(String(a.record_date)))[0];
        if (latestW) {
          marketableOutput = Number(
            (grp.current_population * Number(latestW.weight_kg)).toFixed(2)
          );
        }
      }

      const result = calculateHPP({
        costLines,
        outputs: [{ marketableQuantity: marketableOutput, unit }],
        requireSeedCost: !sp?.supports_egg_production,
        requireFeedOrUsageCost: true,
        periodStart: grp.entry_date,
        periodEnd: todayISODate(),
      });

      cards.push({
        id: grp.id,
        title: `${grp.code} — ${grp.name}`,
        subtitle: `${grp.species_name} • Populasi aktif: ${formatNumberID(grp.current_population)} ekor`,
        outputUnitLabel: unit === 'butir' ? 'butir telur layak jual' : 'kg estimasi bobot hidup',
        result,
      });
    }

    // 2. HPP Susu Perah Ruminansia (Output: liter susu layak jual)
    const milkRecords = snapshot.productionRecords.filter((p) => p.production_category === 'milk');
    if (milkRecords.length > 0) {
      const marketableLiters = milkRecords.reduce(
        (acc, m) => acc + Number(m.marketable_quantity ?? 0),
        0
      );
      const dairyFeedCosts: HppCostLine[] = snapshot.feedRecords
        .filter((f) => {
          const anim = snapshot.animals.find((a) => a.id === f.animal_id);
          return anim?.production_stage === 'laktasi';
        })
        .map((f) => ({
          id: String(f.id),
          sourceType: 'inventory_usage',
          amount: Number(f.total_cost ?? 0),
          costBehavior: 'variable',
          costTraceability: 'direct',
        }));

      const milkHpp = calculateHPP({
        costLines: dairyFeedCosts,
        outputs: [{ marketableQuantity: marketableLiters, unit: 'liter' }],
        requireSeedCost: false,
        requireFeedOrUsageCost: true,
      });

      cards.push({
        id: 'dairy-milk-hpp',
        title: 'Unit Pemerahan Susu Ruminansia Laktasi',
        subtitle: 'Sapi Perah FH & Kambing PE Laktasi Aktif',
        outputUnitLabel: 'liter susu layak jual',
        result: milkHpp,
      });
    }

    return cards;
  }, [snapshot]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Perhitungan Harga Pokok Produksi (HPP)"
        description="Rumus: HPP per satuan = Total biaya produksi teralokasi / Total output layak jual. Setiap jenis output (kg daging/bobot hidup, butir telur, liter susu) dihitung terpisah tanpa pencampuran satuan."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Keuangan', href: '/finance' },
          { label: 'Harga Pokok Produksi' },
        ]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/finance">
              <Wallet className="h-4 w-4" />
              Transaksi &amp; Alokasi Biaya
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {hppProfiles.map((card) => {
          const br = card.result.value;
          return (
            <Card key={card.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{card.title}</CardTitle>
                    <CardDescription>{card.subtitle}</CardDescription>
                  </div>
                  <Badge variant={card.result.isComplete ? 'success' : 'warning'}>
                    {card.result.isComplete ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Data Lengkap
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-3 w-3" /> Data Sementara
                      </>
                    )}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="flex items-baseline justify-between rounded-xl bg-emerald-50/80 p-4 border border-emerald-200">
                  <div>
                    <p className="font-semibold text-emerald-950">HPP per Satuan Output</p>
                    <p className="text-[11px] text-emerald-800">{card.result.formula}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-primary tabular-nums">
                      {br.hppPerUnit !== null
                        ? `${formatCurrencyIDR(br.hppPerUnit)} / ${br.outputUnit}`
                        : 'Belum Tersedia'}
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      Output: {formatNumberID(br.totalMarketableOutput, 2)} {card.outputUnitLabel}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <span className="text-slate-500">Total Biaya Teralokasi</span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrencyIDR(br.totalAllocatedCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <span className="text-slate-500">Biaya Variabel vs Tetap</span>
                    <p className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                      {formatCurrencyIDR(br.variableCostTotal)} / {formatCurrencyIDR(br.fixedCostTotal)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <span className="text-slate-500">Biaya Langsung</span>
                    <p className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                      {formatCurrencyIDR(br.directCostTotal)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <span className="text-slate-500">Biaya Tidak Langsung</span>
                    <p className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                      {formatCurrencyIDR(br.indirectCostTotal)}
                    </p>
                  </div>
                </div>

                {card.result.warnings.length > 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
                    {card.result.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
