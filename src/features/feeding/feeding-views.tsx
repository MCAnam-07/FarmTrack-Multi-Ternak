'use client';

import * as React from 'react';
import { AlertCircle, Calculator, Plus, Wheat } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import type { LivestockGroup } from '@/types/domain';
import {
  calculateFormulationNutrients,
  NUTRIENT_STANDARDS_BY_GROUP,
} from '@/lib/calculations/finance-hpp';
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

const FEED_CATEGORIES = [
  { value: 'pakan_jadi', label: 'Pakan Jadi / Komplit' },
  { value: 'konsentrat', label: 'Konsentrat' },
  { value: 'biji_bijian', label: 'Biji-bijian (Jagung, dll.)' },
  { value: 'sumber_protein', label: 'Sumber Protein (SBM, Tepung Ikan)' },
  { value: 'hijauan', label: 'Hijauan Segar' },
  { value: 'rumput', label: 'Rumput Unggul' },
  { value: 'leguminosa', label: 'Leguminosa (Indigofera, Gamal)' },
  { value: 'silase', label: 'Silase Fermentasi' },
  { value: 'hay', label: 'Hay Kering' },
  { value: 'mineral', label: 'Mineral Premix' },
  { value: 'suplemen', label: 'Suplemen / Aditif' },
];

export function FeedingManagementView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWriteOps = hasPermission(session.activeRole, 'ops.write');
  const canWriteMaster = hasPermission(session.activeRole, 'master.write');
  const canFormulate = hasPermission(session.activeRole, 'formulation.write');

  const [tab, setTab] = React.useState<'records' | 'materials' | 'formulations'>('records');
  const [openFeedModal, setOpenFeedModal] = React.useState(false);
  const [openMaterialModal, setOpenMaterialModal] = React.useState(false);

  const feedInvItems = snapshot.inventoryItems.filter(
    (i) => i.item_category === 'finished_feed' || i.item_category === 'raw_feed'
  );

  const [feedForm, setFeedForm] = React.useState({
    target_mode: 'group' as 'group' | 'animal',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    feed_material_id: String(snapshot.feedMaterials[0]?.id ?? ''),
    inventory_item_id: String(feedInvItems[0]?.id ?? ''),
    feed_date: todayISODate(),
    feed_name: String(snapshot.feedMaterials[0]?.name ?? 'Pakan Harian'),
    feed_category: String(snapshot.feedMaterials[0]?.category ?? 'pakan_jadi'),
    quantity_offered_kg: '50',
    quantity_leftover_kg: '0',
    water_consumed_liters: '',
    unit_cost: String(snapshot.feedMaterials[0]?.unit_price ?? '8500'),
    deduct_inventory: false,
    notes: '',
  });

  const [matForm, setMatForm] = React.useState({
    code: '',
    name: '',
    category: 'konsentrat',
    unit: 'kg',
    dry_matter_pct: '',
    energy_kcal_per_kg: '',
    tdn_pct: '',
    crude_protein_pct: '',
    crude_fiber_pct: '',
    crude_fat_pct: '',
    unit_price: '5000',
    supplier_name: '',
  });

  // Kalkulator interaktif formulasi ransum per kelompok ternak
  const [calcTargetGroup, setCalcTargetGroup] = React.useState<LivestockGroup>('ruminant');
  const [calcName, setCalcName] = React.useState('');
  const [calcCode, setCalcCode] = React.useState('');
  const [calcPhase, setCalcPhase] = React.useState('Fase Produksi / Penggemukan');
  const [calcRows, setCalcRows] = React.useState<
    Array<{ feed_material_id: string; percentage: number }>
  >(() =>
    snapshot.feedMaterials.slice(0, 3).map((m, idx) => ({
      feed_material_id: String(m.id),
      percentage: idx === 0 ? 50 : idx === 1 ? 30 : 20,
    }))
  );

  const liveAnalysis = React.useMemo(() => {
    const items = calcRows
      .map((r) => {
        const mat = snapshot.feedMaterials.find((m) => String(m.id) === r.feed_material_id);
        if (!mat) return null;
        return {
          materialName: String(mat.name),
          percentage: Number(r.percentage) || 0,
          unitPrice: Number(mat.unit_price ?? 0),
          dryMatterPct: mat.dry_matter_pct !== null ? Number(mat.dry_matter_pct) : null,
          energyKcalPerKg:
            mat.energy_kcal_per_kg !== null ? Number(mat.energy_kcal_per_kg) : null,
          tdnPct: mat.tdn_pct !== null ? Number(mat.tdn_pct) : null,
          crudeProteinPct:
            mat.crude_protein_pct !== null ? Number(mat.crude_protein_pct) : null,
          crudeFiberPct: mat.crude_fiber_pct !== null ? Number(mat.crude_fiber_pct) : null,
          crudeFatPct: mat.crude_fat_pct !== null ? Number(mat.crude_fat_pct) : null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return calculateFormulationNutrients({
      targetLivestockGroup: calcTargetGroup,
      items,
    });
  }, [calcRows, calcTargetGroup, snapshot.feedMaterials]);

  async function handleSaveFeedRecord(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_feed',
      {
        target_mode: feedForm.target_mode,
        group_id: feedForm.target_mode === 'group' ? feedForm.group_id : null,
        animal_id: feedForm.target_mode === 'animal' ? feedForm.animal_id : null,
        feed_material_id: feedForm.feed_material_id || null,
        inventory_item_id: feedForm.deduct_inventory ? feedForm.inventory_item_id || null : null,
        feed_date: feedForm.feed_date,
        feed_name: feedForm.feed_name,
        feed_category: feedForm.feed_category,
        quantity_offered_kg: Number(feedForm.quantity_offered_kg),
        quantity_leftover_kg: Number(feedForm.quantity_leftover_kg || 0),
        water_consumed_liters: feedForm.water_consumed_liters
          ? Number(feedForm.water_consumed_liters)
          : null,
        unit_cost: Number(feedForm.unit_cost),
        deduct_inventory: feedForm.deduct_inventory,
        notes: feedForm.notes,
      },
      { successMessage: 'Catatan pemberian pakan & air minum berhasil disimpan.' }
    );
    if (res.ok) setOpenFeedModal(false);
  }

  async function handleSaveMaterial(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_feed_material',
      {
        ...matForm,
        // Kandungan nutrisi yang tidak diketahui dikirim sebagai string kosong -> dipetakan ke NULL oleh Zod (bukan 0!)
        unit_price: Number(matForm.unit_price),
      },
      { successMessage: 'Bahan pakan baru berhasil ditambahkan ke master data.' }
    );
    if (res.ok) setOpenMaterialModal(false);
  }

  async function handleSaveFormulation(e: React.FormEvent) {
    e.preventDefault();
    await submitMutation(
      'create_feed_formulation',
      {
        code: calcCode,
        name: calcName,
        target_livestock_group: calcTargetGroup,
        production_phase: calcPhase,
        batch_size_kg: 100,
        items: calcRows,
      },
      { successMessage: 'Resep formulasi ransum berhasil disimpan.' }
    );
  }

  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));
  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));

  const feedColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'feed_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.feed_date)),
    },
    {
      id: 'target',
      header: 'Sasaran Ternak',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? `${g.code} (${g.species_name})` : a ? `${a.animal_code} (${a.name ?? a.species_name})` : '—';
      },
    },
    { accessorKey: 'feed_name', header: 'Jenis Pakan' },
    {
      accessorKey: 'quantity_offered_kg',
      header: 'Diberikan / Sisa',
      cell: ({ row }) =>
        `${formatNumberID(Number(row.original.quantity_offered_kg), 1, 'kg')} / ${formatNumberID(
          Number(row.original.quantity_leftover_kg ?? 0),
          1,
          'kg'
        )}`,
    },
    {
      accessorKey: 'quantity_consumed_kg',
      header: 'Konsumsi Aktual',
      cell: ({ row }) => (
        <span className="font-semibold text-primary tabular-nums">
          {formatNumberID(Number(row.original.quantity_consumed_kg), 1, 'kg')}
        </span>
      ),
    },
    {
      accessorKey: 'water_consumed_liters',
      header: 'Air Minum',
      cell: ({ row }) =>
        row.original.water_consumed_liters !== null
          ? formatNumberID(Number(row.original.water_consumed_liters), 1, 'liter')
          : '—',
    },
    {
      accessorKey: 'total_cost',
      header: 'Biaya Pakan',
      cell: ({ row }) => formatCurrencyIDR(Number(row.original.total_cost)),
    },
  ];

  const materialColumns: FarmColumnDef<Record<string, unknown>>[] = [
    { accessorKey: 'code', header: 'Kode' },
    { accessorKey: 'name', header: 'Nama Bahan Pakan' },
    {
      accessorKey: 'category',
      header: 'Kategori',
      cell: ({ row }) => <Badge variant="neutral">{String(row.original.category)}</Badge>,
    },
    {
      accessorKey: 'crude_protein_pct',
      header: 'PK (%)',
      cell: ({ row }) =>
        row.original.crude_protein_pct !== null
          ? `${formatNumberID(Number(row.original.crude_protein_pct), 1)}%`
          : 'Belum diuji',
    },
    {
      id: 'energy_tdn',
      header: 'Energi ME / TDN',
      cell: ({ row }) => {
        const me = row.original.energy_kcal_per_kg;
        const tdn = row.original.tdn_pct;
        if (me !== null && me !== undefined) return `${formatNumberID(Number(me), 0)} kcal/kg`;
        if (tdn !== null && tdn !== undefined) return `TDN ${formatNumberID(Number(tdn), 1)}%`;
        return 'Belum diuji';
      },
    },
    {
      accessorKey: 'crude_fiber_pct',
      header: 'SK (%)',
      cell: ({ row }) =>
        row.original.crude_fiber_pct !== null
          ? `${formatNumberID(Number(row.original.crude_fiber_pct), 1)}%`
          : 'Belum diuji',
    },
    {
      accessorKey: 'unit_price',
      header: 'Harga / Satuan',
      cell: ({ row }) =>
        `${formatCurrencyIDR(Number(row.original.unit_price))}/${String(row.original.unit)}`,
    },
  ];

  const activeStd = NUTRIENT_STANDARDS_BY_GROUP[calcTargetGroup];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Pakan, Air Minum & Formulasi Ransum"
        description="Catat konsumsi pakan & air harian (mendukung offline), kelola master bahan pakan hijauan/konsentrat/mineral, serta hitung formulasi ransum spesifik komoditas."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Manajemen Pakan' },
        ]}
        actions={
          <>
            {canWriteMaster ? (
              <Button size="sm" variant="outline" onClick={() => setOpenMaterialModal(true)}>
                <Plus className="h-4 w-4" />
                Tambah Bahan Pakan
              </Button>
            ) : null}
            {canWriteOps ? (
              <Button size="sm" onClick={() => setOpenFeedModal(true)}>
                <Wheat className="h-4 w-4" />
                Catat Pemberian Pakan
              </Button>
            ) : null}
          </>
        }
      />

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          size="sm"
          variant={tab === 'records' ? 'primary' : 'outline'}
          onClick={() => setTab('records')}
        >
          Riwayat Pemberian Pakan ({snapshot.feedRecords.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'materials' ? 'primary' : 'outline'}
          onClick={() => setTab('materials')}
        >
          Master Bahan Pakan ({snapshot.feedMaterials.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'formulations' ? 'primary' : 'outline'}
          onClick={() => setTab('formulations')}
        >
          <Calculator className="h-4 w-4" />
          Formulasi Ransum &amp; Kalkulator Biaya ({snapshot.feedFormulations.length})
        </Button>
      </div>

      {tab === 'records' ? (
        <Card>
          <CardContent className="p-5">
            <DataTable
              columns={feedColumns}
              data={snapshot.feedRecords}
              searchPlaceholder="Cari batch, nama pakan, atau tanggal..."
            />
          </CardContent>
        </Card>
      ) : null}

      {tab === 'materials' ? (
        <Card>
          <CardHeader>
            <CardTitle>Master Bahan Pakan &amp; Kandungan Nutrisi</CardTitle>
            <CardDescription>
              Kandungan nutrien yang belum diuji laboratorium disimpan kosong (NULL), bukan diisi angka asumsi 0.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={materialColumns}
              data={snapshot.feedMaterials}
              searchPlaceholder="Cari jagung, silase, indigofera, konsentrat..."
            />
          </CardContent>
        </Card>
      ) : null}

      {tab === 'formulations' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Kalkulator &amp; Penyusun Formulasi Ransum Spesifik Spesies</CardTitle>
              <CardDescription>
                Standar referensi nutrisi dibedakan tegas antara Unggas, Ruminansia, dan Monogastrik Non-Unggas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveFormulation} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField label="Kelompok Ternak Target" required>
                    <NativeSelect
                      value={calcTargetGroup}
                      onChange={(e) => setCalcTargetGroup(e.target.value as LivestockGroup)}
                    >
                      <option value="avian">Unggas (ME kcal/kg)</option>
                      <option value="ruminant">Ruminansia (TDN %)</option>
                      <option value="monogastric">Monogastrik Non-Unggas</option>
                    </NativeSelect>
                  </FormField>
                  <FormField label="Fase Pemeliharaan" required>
                    <Input
                      placeholder="Laktasi / Grower / Finisher"
                      required
                      value={calcPhase}
                      onChange={(e) => setCalcPhase(e.target.value)}
                    />
                  </FormField>
                  <FormField label="Kode Resep" required>
                    <Input
                      placeholder="FORM-BARU-01"
                      required
                      value={calcCode}
                      onChange={(e) => setCalcCode(e.target.value)}
                    />
                  </FormField>
                  <FormField label="Nama Resep Ransum" required>
                    <Input
                      placeholder="Ransum Penggemukan..."
                      required
                      value={calcName}
                      onChange={(e) => setCalcName(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Komposisi Bahan Penyusun (% dari 100 kg ransum)
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCalcRows([
                          ...calcRows,
                          {
                            feed_material_id: String(snapshot.feedMaterials[0]?.id ?? ''),
                            percentage: 10,
                          },
                        ])
                      }
                    >
                      + Tambah Bahan
                    </Button>
                  </div>

                  {calcRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <NativeSelect
                        value={row.feed_material_id}
                        onChange={(e) => {
                          const next = [...calcRows];
                          next[idx] = { ...next[idx], feed_material_id: e.target.value };
                          setCalcRows(next);
                        }}
                      >
                        {snapshot.feedMaterials.map((m) => (
                          <option key={String(m.id)} value={String(m.id)}>
                            {String(m.code)} — {String(m.name)} ({formatCurrencyIDR(Number(m.unit_price))}/kg)
                          </option>
                        ))}
                      </NativeSelect>
                      <div className="w-32 shrink-0">
                        <Input
                          type="number"
                          step="0.5"
                          unit="%"
                          value={String(row.percentage)}
                          onChange={(e) => {
                            const next = [...calcRows];
                            next[idx] = { ...next[idx], percentage: Number(e.target.value) };
                            setCalcRows(next);
                          }}
                        />
                      </div>
                      {calcRows.length > 1 ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setCalcRows(calcRows.filter((_, i) => i !== idx))}
                        >
                          Hapus
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>

                {canFormulate ? (
                  <Button type="submit" disabled={!calcCode || !calcName}>
                    Simpan Resep Formulasi
                  </Button>
                ) : null}
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Hasil Analisis Nutrisi &amp; Biaya Pakan</CardTitle>
              <CardDescription>{activeStd.groupLabel}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50 p-3">
                <span className="font-semibold text-emerald-950">Estimasi Biaya Ransum / kg</span>
                <span className="text-base font-bold text-primary tabular-nums">
                  {formatCurrencyIDR(liveAnalysis.costPerKg)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <span className="text-slate-500">Total Proporsi</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatNumberID(liveAnalysis.totalPercentage, 1, '%')}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <span className="text-slate-500">Protein Kasar (PK)</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums">
                    {liveAnalysis.nutrients.crudeProteinPct !== null
                      ? formatNumberID(liveAnalysis.nutrients.crudeProteinPct, 2, '%')
                      : 'Data Parsial (NULL)'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <span className="text-slate-500">
                    {calcTargetGroup === 'ruminant' ? 'TDN (%)' : 'Energi ME (kcal/kg)'}
                  </span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums">
                    {calcTargetGroup === 'ruminant'
                      ? liveAnalysis.nutrients.tdnPct !== null
                        ? formatNumberID(liveAnalysis.nutrients.tdnPct, 2, '%')
                        : 'Data Parsial (NULL)'
                      : liveAnalysis.nutrients.energyKcalPerKg !== null
                        ? formatNumberID(liveAnalysis.nutrients.energyKcalPerKg, 0, 'kcal/kg')
                        : 'Data Parsial (NULL)'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <span className="text-slate-500">Serat Kasar (SK)</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums">
                    {liveAnalysis.nutrients.crudeFiberPct !== null
                      ? formatNumberID(liveAnalysis.nutrients.crudeFiberPct, 2, '%')
                      : 'Data Parsial (NULL)'}
                  </p>
                </div>
              </div>

              {liveAnalysis.evaluationNotes.length > 0 ? (
                <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertCircle className="h-4 w-4 text-amber-600" />
                    Catatan Evaluasi Nutrisi:
                  </p>
                  <ul className="list-disc pl-4 space-y-1">
                    {liveAnalysis.evaluationNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="pt-2 border-t border-slate-100">
                <p className="font-semibold text-slate-800 mb-2">
                  Daftar Resep Ransum Tersimpan ({snapshot.feedFormulations.length})
                </p>
                <div className="space-y-2">
                  {snapshot.feedFormulations.map((ff) => (
                    <div key={String(ff.id)} className="rounded-lg border border-slate-200 p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{String(ff.name)}</span>
                        <Badge variant={String(ff.target_livestock_group) as LivestockGroup}>
                          {String(ff.target_livestock_group)}
                        </Badge>
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Kode: {String(ff.code)} &bull; Fase: {String(ff.production_phase)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Modal Catat Pemberian Pakan */}
      <DialogModal
        open={openFeedModal}
        onOpenChange={setOpenFeedModal}
        title="Catat Pemberian Pakan & Air Minum (Mendukung Offline)"
      >
        <form onSubmit={handleSaveFeedRecord} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Sasaran Pemberian" required>
              <NativeSelect
                value={feedForm.target_mode}
                onChange={(e) =>
                  setFeedForm({
                    ...feedForm,
                    target_mode: e.target.value as 'group' | 'animal',
                  })
                }
              >
                <option value="group">Batch / Kelompok</option>
                <option value="animal">Ternak Individu</option>
              </NativeSelect>
            </FormField>

            {feedForm.target_mode === 'group' ? (
              <FormField label="Pilih Batch / Kelompok" required>
                <NativeSelect
                  value={feedForm.group_id}
                  onChange={(e) => setFeedForm({ ...feedForm, group_id: e.target.value })}
                >
                  {snapshot.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} — {g.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="Pilih Individu" required>
                <NativeSelect
                  value={feedForm.animal_id}
                  onChange={(e) => setFeedForm({ ...feedForm, animal_id: e.target.value })}
                >
                  {snapshot.animals.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.animal_code} — {a.name ?? a.species_name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            )}

            <FormField label="Tanggal Pemberian" required>
              <Input
                type="date"
                required
                value={feedForm.feed_date}
                onChange={(e) => setFeedForm({ ...feedForm, feed_date: e.target.value })}
              />
            </FormField>

            <FormField label="Pilih dari Master Bahan Pakan">
              <NativeSelect
                value={feedForm.feed_material_id}
                onChange={(e) => {
                  const mat = snapshot.feedMaterials.find((m) => String(m.id) === e.target.value);
                  setFeedForm({
                    ...feedForm,
                    feed_material_id: e.target.value,
                    feed_name: mat ? String(mat.name) : feedForm.feed_name,
                    feed_category: mat ? String(mat.category) : feedForm.feed_category,
                    unit_cost: mat ? String(mat.unit_price) : feedForm.unit_cost,
                  });
                }}
              >
                {snapshot.feedMaterials.map((m) => (
                  <option key={String(m.id)} value={String(m.id)}>
                    {String(m.name)} ({formatCurrencyIDR(Number(m.unit_price))}/kg)
                  </option>
                ))}
              </NativeSelect>
            </FormField>

            <FormField label="Jumlah Pakan Diberikan" required>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                required
                unit="kg"
                value={feedForm.quantity_offered_kg}
                onChange={(e) => setFeedForm({ ...feedForm, quantity_offered_kg: e.target.value })}
              />
            </FormField>

            <FormField label="Pakan Tersisa (Jika Dicatat)">
              <Input
                type="number"
                step="0.1"
                min="0"
                unit="kg"
                value={feedForm.quantity_leftover_kg}
                onChange={(e) =>
                  setFeedForm({ ...feedForm, quantity_leftover_kg: e.target.value })
                }
              />
            </FormField>

            <FormField label="Konsumsi Air Minum (Opsional)">
              <Input
                type="number"
                step="0.5"
                min="0"
                unit="liter"
                value={feedForm.water_consumed_liters}
                onChange={(e) =>
                  setFeedForm({ ...feedForm, water_consumed_liters: e.target.value })
                }
              />
            </FormField>

            <FormField label="Harga Pakan per kg">
              <Input
                type="number"
                unit="IDR"
                value={feedForm.unit_cost}
                onChange={(e) => setFeedForm({ ...feedForm, unit_cost: e.target.value })}
              />
            </FormField>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={feedForm.deduct_inventory}
              onChange={(e) => setFeedForm({ ...feedForm, deduct_inventory: e.target.checked })}
            />
            Potong otomatis dari saldo stok Gudang Persediaan (menggunakan Weighted Average Cost)
          </label>

          {feedForm.deduct_inventory ? (
            <FormField label="Item Gudang Persediaan yang Dipotong">
              <NativeSelect
                value={feedForm.inventory_item_id}
                onChange={(e) => setFeedForm({ ...feedForm, inventory_item_id: e.target.value })}
              >
                {feedInvItems.map((i) => (
                  <option key={String(i.id)} value={String(i.id)}>
                    {String(i.name)} — Sisa: {String(i.current_stock)} {String(i.unit)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenFeedModal(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Catatan Pakan</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Tambah Bahan Pakan */}
      <DialogModal
        open={openMaterialModal}
        onOpenChange={setOpenMaterialModal}
        title="Tambah Master Bahan Pakan"
        description="Kosongkan nilai kandungan nutrisi apabila belum ada hasil analisis proksimat (jangan diisi angka asumsi)."
      >
        <form onSubmit={handleSaveMaterial} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Kode Bahan" required>
            <Input
              required
              placeholder="FM-RUM-ODOT"
              value={matForm.code}
              onChange={(e) => setMatForm({ ...matForm, code: e.target.value })}
            />
          </FormField>
          <FormField label="Nama Bahan Pakan" required>
            <Input
              required
              placeholder="Rumput Odot Segar"
              value={matForm.name}
              onChange={(e) => setMatForm({ ...matForm, name: e.target.value })}
            />
          </FormField>
          <FormField label="Kategori Bahan" required>
            <NativeSelect
              value={matForm.category}
              onChange={(e) => setMatForm({ ...matForm, category: e.target.value })}
            >
              {FEED_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Harga per kg" required>
            <Input
              type="number"
              unit="IDR"
              required
              value={matForm.unit_price}
              onChange={(e) => setMatForm({ ...matForm, unit_price: e.target.value })}
            />
          </FormField>
          <FormField label="Bahan Kering / BK (Opsional)">
            <Input
              type="number"
              step="0.1"
              unit="%"
              placeholder="Kosongkan jika belum diketahui"
              value={matForm.dry_matter_pct}
              onChange={(e) => setMatForm({ ...matForm, dry_matter_pct: e.target.value })}
            />
          </FormField>
          <FormField label="Protein Kasar / PK (Opsional)">
            <Input
              type="number"
              step="0.1"
              unit="%"
              placeholder="Kosongkan jika belum diketahui"
              value={matForm.crude_protein_pct}
              onChange={(e) => setMatForm({ ...matForm, crude_protein_pct: e.target.value })}
            />
          </FormField>
          <FormField label="Energi ME Unggas/Mono (Opsional)">
            <Input
              type="number"
              unit="kcal"
              value={matForm.energy_kcal_per_kg}
              onChange={(e) => setMatForm({ ...matForm, energy_kcal_per_kg: e.target.value })}
            />
          </FormField>
          <FormField label="TDN Ruminansia (Opsional)">
            <Input
              type="number"
              step="0.1"
              unit="%"
              value={matForm.tdn_pct}
              onChange={(e) => setMatForm({ ...matForm, tdn_pct: e.target.value })}
            />
          </FormField>
          <FormField label="Serat Kasar / SK (Opsional)">
            <Input
              type="number"
              step="0.1"
              unit="%"
              value={matForm.crude_fiber_pct}
              onChange={(e) => setMatForm({ ...matForm, crude_fiber_pct: e.target.value })}
            />
          </FormField>
          <FormField label="Lemak Kasar / LK (Opsional)">
            <Input
              type="number"
              step="0.1"
              unit="%"
              value={matForm.crude_fat_pct}
              onChange={(e) => setMatForm({ ...matForm, crude_fat_pct: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenMaterialModal(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Bahan Pakan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
