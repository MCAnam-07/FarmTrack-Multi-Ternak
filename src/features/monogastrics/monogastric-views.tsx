'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Rabbit, Users } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import {
  calculateADG,
  calculateFCR,
  calculateReproductionMetrics,
} from '@/lib/calculations/livestock-metrics';
import { formatDateID, formatNumberID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

const MONO_CLASSIFICATIONS = [
  { value: 'indukan', label: 'Indukan' },
  { value: 'pejantan', label: 'Pejantan' },
  { value: 'pembibitan', label: 'Pembibitan' },
  { value: 'anakan', label: 'Anakan (Pra-Sapih)' },
  { value: 'pembesaran', label: 'Pembesaran (Grower)' },
  { value: 'penggemukan', label: 'Penggemukan (Finisher)' },
  { value: 'siap_jual', label: 'Siap Jual' },
  { value: 'afkir', label: 'Afkir' },
] as const;

export function MonogastricListView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [openIndividual, setOpenIndividual] = React.useState(false);
  const [openGroup, setOpenGroup] = React.useState(false);

  const monoSpecies = snapshot.species.filter((s) => s.livestock_group === 'monogastric');
  const monoAnimals = snapshot.animals.filter((a) => a.livestock_group === 'monogastric');
  const monoGroups = snapshot.groups.filter((g) => g.livestock_group === 'monogastric');
  const monoHousing = snapshot.housingUnits.filter((h) =>
    h.allowed_livestock_groups.includes('monogastric')
  );

  const [indForm, setIndForm] = React.useState({
    animal_code: '',
    ear_tag: '',
    name: '',
    species_id: monoSpecies[0]?.id ?? '',
    breed_id: '',
    housing_unit_id: monoHousing[0]?.id ?? '',
    sex: 'female',
    birth_date: '',
    entry_date: todayISODate(),
    initial_weight_kg: '',
    origin_source: '',
    dam_code: '',
    sire_code: '',
    production_stage: 'indukan',
  });

  const [grpForm, setGrpForm] = React.useState({
    code: '',
    name: '',
    species_id: monoSpecies[0]?.id ?? '',
    breed_id: '',
    housing_unit_id: monoHousing[0]?.id ?? '',
    group_classification: 'penggemukan',
    entry_date: todayISODate(),
    initial_age_days: '35',
    initial_population: '15',
    initial_avg_weight_kg: '8.0',
  });

  // Hitung indikator reproduksi babi & kelinci
  const monoBirths = snapshot.birthRecords.filter((b) =>
    monoAnimals.some((a) => a.id === b.female_animal_id)
  );
  const monoPregChecks = snapshot.pregnancyChecks.filter((p) =>
    monoAnimals.some((a) => a.id === p.female_animal_id)
  );
  const monoWeanings = snapshot.weaningRecords
    .filter((w) => monoAnimals.some((a) => a.id === w.female_animal_id))
    .map((w) => {
      const birth = monoBirths.find((b) => b.id === w.birth_record_id);
      return {
        weanedCount: Number(w.weaned_count ?? 0),
        preWeaningMortality: Number(w.pre_weaning_mortality ?? 0),
        correspondingBornAlive: Number(birth?.born_alive ?? w.weaned_count ?? 0),
      };
    });

  const reproSummary = calculateReproductionMetrics({
    checkedMatingsCount: monoPregChecks.length,
    positivePregnanciesCount: monoPregChecks.filter((p) => p.result === 'positive').length,
    births: monoBirths.map((b) => ({
      femaleAnimalId: String(b.female_animal_id),
      birthDate: String(b.birth_date),
      totalBorn: Number(b.total_born ?? 0),
      bornAlive: Number(b.born_alive ?? 0),
    })),
    weanings: monoWeanings,
  });

  async function handleCreateIndividual(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_animal',
      {
        ...indForm,
        breed_id: indForm.breed_id || null,
        housing_unit_id: indForm.housing_unit_id || null,
        initial_weight_kg: indForm.initial_weight_kg ? Number(indForm.initial_weight_kg) : null,
      },
      { successMessage: 'Ternak monogastrik individu berhasil ditambahkan.' }
    );
    if (res.ok) setOpenIndividual(false);
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_animal_group',
      {
        ...grpForm,
        breed_id: grpForm.breed_id || null,
        housing_unit_id: grpForm.housing_unit_id || null,
        initial_age_days: Number(grpForm.initial_age_days),
        initial_population: Number(grpForm.initial_population),
        initial_avg_weight_kg: grpForm.initial_avg_weight_kg
          ? Number(grpForm.initial_avg_weight_kg)
          : null,
      },
      { successMessage: 'Kelompok produksi monogastrik berhasil dibuat.' }
    );
    if (res.ok) setOpenGroup(false);
  }

  const animalColumns: FarmColumnDef<WorkspaceSnapshot['animals'][number]>[] = [
    {
      accessorKey: 'animal_code',
      header: 'ID / Tato / Ear Tag',
      cell: ({ row }) => (
        <Link
          href={`/monogastrics/${row.original.id}`}
          className="font-mono text-xs font-bold text-primary hover:underline"
        >
          {row.original.animal_code}
        </Link>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Ternak & Ras',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">
            {row.original.name ?? row.original.animal_code}
          </p>
          <p className="text-xs text-slate-500">
            {row.original.species_name} &bull; {row.original.breed_name ?? '-'}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'production_stage',
      header: 'Kelompok Produksi',
      cell: ({ row }) => (
        <Badge variant="monogastric">{row.original.production_stage.toUpperCase()}</Badge>
      ),
    },
    {
      accessorKey: 'current_weight_kg',
      header: 'Bobot Badan',
      cell: ({ row }) => formatNumberID(row.original.current_weight_kg, 2, 'kg'),
    },
    {
      accessorKey: 'housing_name',
      header: 'Kandang / Hutch',
      cell: ({ row }) => row.original.housing_name ?? '—',
    },
    {
      id: 'detail',
      header: 'Profil & Litter',
      cell: ({ row }) => (
        <Button asChild variant="outline" size="sm">
          <Link href={`/monogastrics/${row.original.id}`}>
            Profil <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  const groupColumns: FarmColumnDef<WorkspaceSnapshot['groups'][number]>[] = [
    { accessorKey: 'code', header: 'Kode Kelompok' },
    {
      accessorKey: 'name',
      header: 'Nama Kelompok & Spesies',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-xs text-slate-500">{row.original.species_name}</p>
        </div>
      ),
    },
    {
      accessorKey: 'group_classification',
      header: 'Klasifikasi Produksi',
      cell: ({ row }) => (
        <Badge variant="monogastric">{row.original.group_classification.toUpperCase()}</Badge>
      ),
    },
    {
      accessorKey: 'current_population',
      header: 'Populasi (Aktif / Awal)',
      cell: ({ row }) =>
        `${formatNumberID(row.original.current_population)} / ${formatNumberID(row.original.initial_population)} ekor`,
    },
    {
      id: 'adg_fcr',
      header: 'ADG & FCR Kelompok',
      cell: ({ row }) => {
        const wRecs = snapshot.weightRecords
          .filter((w) => w.group_id === row.original.id)
          .sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
        const adg =
          wRecs.length >= 2
            ? calculateADG({
                startWeightKg: Number(wRecs[0].weight_kg),
                endWeightKg: Number(wRecs[wRecs.length - 1].weight_kg),
                startDate: String(wRecs[0].record_date),
                endDate: String(wRecs[wRecs.length - 1].record_date),
                outputUnit: 'g/ekor/hari',
              })
            : null;
        const feedKg = snapshot.feedRecords
          .filter((f) => f.group_id === row.original.id)
          .reduce((acc, f) => acc + Number(f.quantity_consumed_kg ?? 0), 0);
        const fcr =
          wRecs.length >= 2 && feedKg > 0
            ? calculateFCR({
                totalFeedConsumedKg: feedKg,
                initialCount: row.original.initial_population,
                initialAvgWeightKg: row.original.initial_avg_weight_kg,
                endingCount: row.original.current_population,
                endingAvgWeightKg: Number(wRecs[wRecs.length - 1].weight_kg),
              })
            : null;
        return (
          <div className="text-xs tabular-nums">
            <p className="font-semibold text-slate-900">
              ADG: {adg && adg.value !== null ? formatNumberID(adg.value, 1, 'g/hari') : '—'}
            </p>
            <p className="text-slate-500">
              FCR: {fcr && fcr.value !== null ? formatNumberID(fcr.value, 2) : 'Data parsial'}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: 'entry_date',
      header: 'Tgl Mulai',
      cell: ({ row }) => formatDateID(row.original.entry_date),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modul Monogastrik Non-Unggas (Babi, Kelinci & Lainnya)"
        description="Arsitektur fleksibel mendukung pencatatan individu (Indukan/Pejantan) maupun klasifikasi kelompok produksi (Pembibitan, Anakan, Pembesaran, Penggemukan, Siap Jual, Afkir)."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Ternak', href: '/livestock' },
          { label: 'Monogastrik' },
        ]}
        actions={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpenGroup(true)}>
                <Users className="h-4 w-4" />
                Tambah Kelompok Produksi
              </Button>
              <Button size="sm" onClick={() => setOpenIndividual(true)}>
                <Plus className="h-4 w-4" />
                Tambah Indukan / Individu
              </Button>
            </>
          ) : undefined
        }
      />

      {/* KPI Produktivitas Induk & Litter Monogastrik */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Populasi Monogastrik Aktif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {formatNumberID(
                monoAnimals.filter((a) => a.status === 'active').length +
                  monoGroups
                    .filter((g) => g.status === 'active')
                    .reduce((acc, g) => acc + g.current_population, 0),
                0,
                'ekor'
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {monoAnimals.length} individu bibit + {monoGroups.length} kelompok
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Rata-rata Anak per Kelahiran</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {reproSummary.avgLitterSize !== null
                ? formatNumberID(reproSummary.avgLitterSize, 1, 'ekor/litter')
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Lahir hidup rata-rata: {formatNumberID(reproSummary.avgBornAlive, 1, 'ekor')}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Keberhasilan Penyapihan</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {reproSummary.weaningSuccessRatePct !== null
                ? `${formatNumberID(reproSummary.weaningSuccessRatePct, 1)}%`
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mortalitas pra-sapih:{' '}
              {reproSummary.preWeaningMortalityPct !== null
                ? `${formatNumberID(reproSummary.preWeaningMortalityPct, 1)}%`
                : '—'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Interval Antar Kelahiran Induk</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {reproSummary.avgBirthIntervalDays !== null
                ? formatNumberID(reproSummary.avgBirthIntervalDays, 0, 'hari')
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Farrowing / kindling interval</p>
          </CardContent>
        </Card>
      </div>

      {/* Klasifikasi Kelompok Produksi Badges */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-slate-500 mr-1">Klasifikasi Kelompok Produksi:</span>
        {MONO_CLASSIFICATIONS.map((c) => (
          <Badge key={c.value} variant="monogastric">
            <Rabbit className="h-3 w-3" />
            {c.label}
          </Badge>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Indukan &amp; Pejantan Individu (Babi &amp; Kelinci)</CardTitle>
          <CardDescription>
            Setiap indukan dan pejantan dicatat secara individual untuk pemantauan siklus birahi, kebuntingan, litter size, dan penyapihan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={animalColumns}
            data={monoAnimals}
            searchPlaceholder="Cari ID indukan/pejantan, spesies, atau ras..."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kelompok Produksi Sapihan, Pembesaran &amp; Penggemukan</CardTitle>
          <CardDescription>
            Pemantauan populasi, pertumbuhan ADG, dan konsumsi pakan kelompok anakan pasca-sapih hingga siap jual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={groupColumns}
            data={monoGroups}
            searchPlaceholder="Cari kelompok pembesaran/penggemukan..."
          />
        </CardContent>
      </Card>

      {/* Modal Tambah Individu Monogastrik */}
      <DialogModal
        open={openIndividual}
        onOpenChange={setOpenIndividual}
        title="Tambah Ternak Monogastrik Individu (Indukan / Pejantan)"
      >
        <form onSubmit={handleCreateIndividual} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Nomor Identitas" required>
            <Input
              required
              placeholder="BB-IND-002 / KL-IND-002"
              value={indForm.animal_code}
              onChange={(e) => setIndForm({ ...indForm, animal_code: e.target.value })}
            />
          </FormField>
          <FormField label="Jenis Ternak" required>
            <NativeSelect
              value={indForm.species_id}
              onChange={(e) => setIndForm({ ...indForm, species_id: e.target.value, breed_id: '' })}
            >
              {monoSpecies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Ras">
            <NativeSelect
              value={indForm.breed_id}
              onChange={(e) => setIndForm({ ...indForm, breed_id: e.target.value })}
            >
              <option value="">— Pilih Ras —</option>
              {snapshot.breeds
                .filter((b) => b.species_id === indForm.species_id)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </NativeSelect>
          </FormField>
          <FormField label="Jenis Kelamin" required>
            <NativeSelect
              value={indForm.sex}
              onChange={(e) => setIndForm({ ...indForm, sex: e.target.value })}
            >
              <option value="female">Betina</option>
              <option value="male">Jantan</option>
            </NativeSelect>
          </FormField>
          <FormField label="Kelompok Produksi" required>
            <NativeSelect
              value={indForm.production_stage}
              onChange={(e) => setIndForm({ ...indForm, production_stage: e.target.value })}
            >
              {MONO_CLASSIFICATIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Kandang / Hutch">
            <NativeSelect
              value={indForm.housing_unit_id}
              onChange={(e) => setIndForm({ ...indForm, housing_unit_id: e.target.value })}
            >
              {monoHousing.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Lahir">
            <Input
              type="date"
              value={indForm.birth_date}
              onChange={(e) => setIndForm({ ...indForm, birth_date: e.target.value })}
            />
          </FormField>
          <FormField label="Tanggal Masuk" required>
            <Input
              type="date"
              required
              value={indForm.entry_date}
              onChange={(e) => setIndForm({ ...indForm, entry_date: e.target.value })}
            />
          </FormField>
          <FormField label="Bobot Awal">
            <Input
              type="number"
              step="0.05"
              unit="kg"
              value={indForm.initial_weight_kg}
              onChange={(e) => setIndForm({ ...indForm, initial_weight_kg: e.target.value })}
            />
          </FormField>
          <FormField label="Asal Ternak">
            <Input
              placeholder="Breeding Farm / Internal"
              value={indForm.origin_source}
              onChange={(e) => setIndForm({ ...indForm, origin_source: e.target.value })}
            />
          </FormField>
          <FormField label="ID Induk">
            <Input
              value={indForm.dam_code}
              onChange={(e) => setIndForm({ ...indForm, dam_code: e.target.value })}
            />
          </FormField>
          <FormField label="ID Pejantan">
            <Input
              value={indForm.sire_code}
              onChange={(e) => setIndForm({ ...indForm, sire_code: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenIndividual(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Individu</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Tambah Kelompok Produksi Monogastrik */}
      <DialogModal
        open={openGroup}
        onOpenChange={setOpenGroup}
        title="Tambah Kelompok Produksi Monogastrik"
      >
        <form onSubmit={handleCreateGroup} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Kode Kelompok" required>
            <Input
              required
              placeholder="GRP-BB-FIN02"
              value={grpForm.code}
              onChange={(e) => setGrpForm({ ...grpForm, code: e.target.value })}
            />
          </FormField>
          <FormField label="Nama Kelompok" required>
            <Input
              required
              placeholder="Kelompok Sapihan Babi Des"
              value={grpForm.name}
              onChange={(e) => setGrpForm({ ...grpForm, name: e.target.value })}
            />
          </FormField>
          <FormField label="Spesies Monogastrik" required>
            <NativeSelect
              value={grpForm.species_id}
              onChange={(e) => setGrpForm({ ...grpForm, species_id: e.target.value })}
            >
              {monoSpecies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Klasifikasi Kelompok Produksi" required>
            <NativeSelect
              value={grpForm.group_classification}
              onChange={(e) => setGrpForm({ ...grpForm, group_classification: e.target.value })}
            >
              {MONO_CLASSIFICATIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Kandang Penempatan">
            <NativeSelect
              value={grpForm.housing_unit_id}
              onChange={(e) => setGrpForm({ ...grpForm, housing_unit_id: e.target.value })}
            >
              {monoHousing.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Mulai" required>
            <Input
              type="date"
              required
              value={grpForm.entry_date}
              onChange={(e) => setGrpForm({ ...grpForm, entry_date: e.target.value })}
            />
          </FormField>
          <FormField label="Populasi Awal" required>
            <Input
              type="number"
              min={1}
              unit="ekor"
              required
              value={grpForm.initial_population}
              onChange={(e) => setGrpForm({ ...grpForm, initial_population: e.target.value })}
            />
          </FormField>
          <FormField label="Bobot Rata-rata Awal">
            <Input
              type="number"
              step="0.05"
              unit="kg"
              value={grpForm.initial_avg_weight_kg}
              onChange={(e) => setGrpForm({ ...grpForm, initial_avg_weight_kg: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenGroup(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Kelompok</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
