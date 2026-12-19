'use client';

import * as React from 'react';
import { Baby, CheckCircle2, HeartHandshake, Milk } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { calculateReproductionMetrics } from '@/lib/calculations/livestock-metrics';
import { formatDateID, formatNumberID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export function ReproductionManagementView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'reproduction.write');

  const [tab, setTab] = React.useState<'mating' | 'pregnancy' | 'birth' | 'weaning'>('mating');
  const [openMating, setOpenMating] = React.useState(false);
  const [openPreg, setOpenPreg] = React.useState(false);
  const [openBirth, setOpenBirth] = React.useState(false);
  const [openWean, setOpenWean] = React.useState(false);

  const females = snapshot.animals.filter((a) => a.sex === 'female' && a.status === 'active');
  const males = snapshot.animals.filter((a) => a.sex === 'male' && a.status === 'active');

  const [matingForm, setMatingForm] = React.useState({
    female_animal_id: females[0]?.id ?? '',
    male_animal_id: '',
    sire_straw_or_code: '',
    estrus_date: todayISODate(),
    mating_date: todayISODate(),
    mating_method: 'artificial_insemination',
    inseminator_name: '',
    service_number: '1',
    expected_birth_date: '',
    notes: '',
  });

  const [pregForm, setPregForm] = React.useState({
    reproduction_record_id: String(snapshot.reproductionRecords[0]?.id ?? ''),
    check_date: todayISODate(),
    method: 'rectal_palpation',
    result: 'positive',
    estimated_gestation_days: '60',
    examiner_name: session.user.full_name,
    notes: '',
  });

  const [birthForm, setBirthForm] = React.useState({
    reproduction_record_id: '',
    female_animal_id: females[0]?.id ?? '',
    birth_date: todayISODate(),
    born_alive: '1',
    stillborn: '0',
    dam_condition: 'normal',
    offspring_condition: 'Sehat aktif menyusu kolostrum',
    avg_birth_weight_kg: '',
    target_weaning_date: '',
    notes: '',
  });

  const [weanForm, setWeanForm] = React.useState({
    birth_record_id: String(snapshot.birthRecords[0]?.id ?? ''),
    weaning_date: todayISODate(),
    weaned_count: '1',
    pre_weaning_mortality: '0',
    avg_weaning_weight_kg: '',
    destination_group_id: '',
    notes: '',
  });

  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));

  const metrics = calculateReproductionMetrics({
    checkedMatingsCount: snapshot.pregnancyChecks.length,
    positivePregnanciesCount: snapshot.pregnancyChecks.filter((p) => p.result === 'positive')
      .length,
    births: snapshot.birthRecords.map((b) => ({
      femaleAnimalId: String(b.female_animal_id),
      birthDate: String(b.birth_date),
      totalBorn: Number(b.total_born ?? 0),
      bornAlive: Number(b.born_alive ?? 0),
    })),
    weanings: snapshot.weaningRecords.map((w) => {
      const b = snapshot.birthRecords.find((br) => br.id === w.birth_record_id);
      return {
        weanedCount: Number(w.weaned_count ?? 0),
        preWeaningMortality: Number(w.pre_weaning_mortality ?? 0),
        correspondingBornAlive: Number(b?.born_alive ?? w.weaned_count ?? 0),
      };
    }),
  });

  async function submitMating(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_mating',
      {
        ...matingForm,
        male_animal_id: matingForm.male_animal_id || null,
        service_number: Number(matingForm.service_number),
      },
      { successMessage: 'Catatan perkawinan / IB berhasil disimpan.' }
    );
    if (res.ok) setOpenMating(false);
  }

  async function submitPregCheck(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_pregnancy_check',
      {
        ...pregForm,
        estimated_gestation_days: pregForm.estimated_gestation_days
          ? Number(pregForm.estimated_gestation_days)
          : null,
      },
      { successMessage: 'Hasil pemeriksaan kebuntingan berhasil disimpan.' }
    );
    if (res.ok) setOpenPreg(false);
  }

  async function submitBirth(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_birth',
      {
        ...birthForm,
        reproduction_record_id: birthForm.reproduction_record_id || null,
        born_alive: Number(birthForm.born_alive),
        stillborn: Number(birthForm.stillborn),
        avg_birth_weight_kg: birthForm.avg_birth_weight_kg
          ? Number(birthForm.avg_birth_weight_kg)
          : null,
      },
      { successMessage: 'Catatan kelahiran berhasil disimpan.' }
    );
    if (res.ok) setOpenBirth(false);
  }

  async function submitWeaning(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_weaning',
      {
        ...weanForm,
        weaned_count: Number(weanForm.weaned_count),
        pre_weaning_mortality: Number(weanForm.pre_weaning_mortality),
        avg_weaning_weight_kg: weanForm.avg_weaning_weight_kg
          ? Number(weanForm.avg_weaning_weight_kg)
          : null,
        destination_group_id: weanForm.destination_group_id || null,
      },
      { successMessage: 'Catatan penyapihan berhasil disimpan.' }
    );
    if (res.ok) setOpenWean(false);
  }

  const matingColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'mating_date',
      header: 'Tgl Kawin / IB',
      cell: ({ row }) => formatDateID(String(row.original.mating_date)),
    },
    {
      id: 'dam',
      header: 'Induk Betina',
      cell: ({ row }) => {
        const a = animalMap.get(String(row.original.female_animal_id));
        return a ? `${a.animal_code} — ${a.name ?? a.species_name}` : '—';
      },
    },
    {
      accessorKey: 'mating_method',
      header: 'Metode',
      cell: ({ row }) =>
        row.original.mating_method === 'artificial_insemination'
          ? `IB (${String(row.original.sire_straw_or_code ?? 'Straw')})`
          : 'Kawin Alami',
    },
    {
      accessorKey: 'expected_birth_date',
      header: 'Perkiraan Lahir',
      cell: ({ row }) => formatDateID(row.original.expected_birth_date as string | null),
    },
    {
      accessorKey: 'status',
      header: 'Status Siklus',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.status === 'pregnant' || row.original.status === 'birthed'
              ? 'success'
              : row.original.status === 'not_pregnant'
                ? 'danger'
                : 'info'
          }
        >
          {String(row.original.status).toUpperCase()}
        </Badge>
      ),
    },
  ];

  const pregColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'check_date',
      header: 'Tanggal PKB',
      cell: ({ row }) => formatDateID(String(row.original.check_date)),
    },
    {
      id: 'dam',
      header: 'Induk',
      cell: ({ row }) => animalMap.get(String(row.original.female_animal_id))?.animal_code ?? '—',
    },
    { accessorKey: 'method', header: 'Metode Pemeriksaan' },
    {
      accessorKey: 'result',
      header: 'Hasil',
      cell: ({ row }) => (
        <Badge variant={row.original.result === 'positive' ? 'success' : 'warning'}>
          {String(row.original.result).toUpperCase()}
        </Badge>
      ),
    },
    {
      accessorKey: 'estimated_gestation_days',
      header: 'Umur Kebuntingan',
      cell: ({ row }) =>
        row.original.estimated_gestation_days
          ? `${String(row.original.estimated_gestation_days)} hari`
          : '—',
    },
    { accessorKey: 'examiner_name', header: 'Pemeriksa' },
  ];

  const birthColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'birth_date',
      header: 'Tgl Kelahiran',
      cell: ({ row }) => formatDateID(String(row.original.birth_date)),
    },
    {
      id: 'dam',
      header: 'Induk',
      cell: ({ row }) => {
        const a = animalMap.get(String(row.original.female_animal_id));
        return a ? `${a.animal_code} (${a.species_name})` : '—';
      },
    },
    {
      accessorKey: 'total_born',
      header: 'Total / Hidup / Mati',
      cell: ({ row }) =>
        `${String(row.original.total_born)} ekor (${String(row.original.born_alive)} hidup, ${String(row.original.stillborn)} mati)`,
    },
    {
      accessorKey: 'avg_birth_weight_kg',
      header: 'Bobot Lahir Rata-rata',
      cell: ({ row }) =>
        row.original.avg_birth_weight_kg
          ? formatNumberID(Number(row.original.avg_birth_weight_kg), 3, 'kg')
          : '—',
    },
    { accessorKey: 'dam_condition', header: 'Kondisi Induk' },
  ];

  const weanColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'weaning_date',
      header: 'Tgl Penyapihan',
      cell: ({ row }) => formatDateID(String(row.original.weaning_date)),
    },
    {
      id: 'dam',
      header: 'Induk',
      cell: ({ row }) => animalMap.get(String(row.original.female_animal_id))?.animal_code ?? '—',
    },
    {
      accessorKey: 'weaned_count',
      header: 'Jumlah Disapih',
      cell: ({ row }) => formatNumberID(Number(row.original.weaned_count), 0, 'ekor'),
    },
    {
      accessorKey: 'pre_weaning_mortality',
      header: 'Mati Pra-Sapih',
      cell: ({ row }) => formatNumberID(Number(row.original.pre_weaning_mortality), 0, 'ekor'),
    },
    {
      accessorKey: 'avg_weaning_weight_kg',
      header: 'Bobot Sapih Rata-rata',
      cell: ({ row }) =>
        row.original.avg_weaning_weight_kg
          ? formatNumberID(Number(row.original.avg_weaning_weight_kg), 2, 'kg')
          : '—',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Reproduksi Multi-Spesies"
        description="Memisahkan pencatatan Perkawinan/Inseminasi Buatan (IB), Pemeriksaan Kebuntingan (PKB), Kelahiran (Calving/Farrowing/Kindling), dan Penyapihan sesuai karakteristik spesies."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Reproduksi' },
        ]}
        actions={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpenPreg(true)}>
                <CheckCircle2 className="h-4 w-4" />
                Catat PKB
              </Button>
              <Button size="sm" variant="outline" onClick={() => setOpenBirth(true)}>
                <Baby className="h-4 w-4" />
                Catat Kelahiran
              </Button>
              <Button size="sm" variant="outline" onClick={() => setOpenWean(true)}>
                <Milk className="h-4 w-4" />
                Catat Penyapihan
              </Button>
              <Button size="sm" onClick={() => setOpenMating(true)}>
                <HeartHandshake className="h-4 w-4" />
                Catat Kawin / IB
              </Button>
            </>
          ) : undefined
        }
      />

      {/* KPI Reproduksi */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Tingkat Kebuntingan</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {metrics.pregnancyRatePct !== null ? `${formatNumberID(metrics.pregnancyRatePct, 1)}%` : '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Rata-rata Anak per Kelahiran</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {metrics.avgLitterSize !== null ? formatNumberID(metrics.avgLitterSize, 1, 'ekor') : '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Keberhasilan Penyapihan</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {metrics.weaningSuccessRatePct !== null
                ? `${formatNumberID(metrics.weaningSuccessRatePct, 1)}%`
                : '—'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Jarak Antar Kelahiran</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {metrics.avgBirthIntervalDays !== null
                ? formatNumberID(metrics.avgBirthIntervalDays, 0, 'hari')
                : 'Data belum cukup'}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button size="sm" variant={tab === 'mating' ? 'primary' : 'outline'} onClick={() => setTab('mating')}>
          Perkawinan &amp; IB ({snapshot.reproductionRecords.length})
        </Button>
        <Button size="sm" variant={tab === 'pregnancy' ? 'primary' : 'outline'} onClick={() => setTab('pregnancy')}>
          Pemeriksaan Kebuntingan ({snapshot.pregnancyChecks.length})
        </Button>
        <Button size="sm" variant={tab === 'birth' ? 'primary' : 'outline'} onClick={() => setTab('birth')}>
          Kelahiran ({snapshot.birthRecords.length})
        </Button>
        <Button size="sm" variant={tab === 'weaning' ? 'primary' : 'outline'} onClick={() => setTab('weaning')}>
          Penyapihan ({snapshot.weaningRecords.length})
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Data Siklus Reproduksi Terintegrasi</CardTitle>
          <CardDescription>
            Perkiraan kelahiran dihitung otomatis berdasarkan masa kebuntingan biologis masing-masing spesies (Sapi ~280 hr, Kambing ~150 hr, Babi ~114 hr, Kelinci ~31 hr).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tab === 'mating' ? (
            <DataTable columns={matingColumns} data={snapshot.reproductionRecords} />
          ) : tab === 'pregnancy' ? (
            <DataTable columns={pregColumns} data={snapshot.pregnancyChecks} />
          ) : tab === 'birth' ? (
            <DataTable columns={birthColumns} data={snapshot.birthRecords} />
          ) : (
            <DataTable columns={weanColumns} data={snapshot.weaningRecords} />
          )}
        </CardContent>
      </Card>

      {/* Modal Perkawinan / IB */}
      <DialogModal open={openMating} onOpenChange={setOpenMating} title="Catat Perkawinan Alami / Inseminasi Buatan (IB)">
        <form onSubmit={submitMating} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Induk Betina" required>
            <NativeSelect
              value={matingForm.female_animal_id}
              onChange={(e) => setMatingForm({ ...matingForm, female_animal_id: e.target.value })}
            >
              {females.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.animal_code} — {f.name ?? f.species_name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Metode Perkawinan" required>
            <NativeSelect
              value={matingForm.mating_method}
              onChange={(e) => setMatingForm({ ...matingForm, mating_method: e.target.value })}
            >
              <option value="artificial_insemination">Inseminasi Buatan (IB)</option>
              <option value="natural">Perkawinan Alami</option>
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Birahi (Opsional)">
            <Input
              type="date"
              value={matingForm.estrus_date}
              onChange={(e) => setMatingForm({ ...matingForm, estrus_date: e.target.value })}
            />
          </FormField>
          <FormField label="Tanggal Kawin / IB" required>
            <Input
              type="date"
              required
              value={matingForm.mating_date}
              onChange={(e) => setMatingForm({ ...matingForm, mating_date: e.target.value })}
            />
          </FormField>
          {matingForm.mating_method === 'natural' ? (
            <FormField label="Pejantan Internal">
              <NativeSelect
                value={matingForm.male_animal_id}
                onChange={(e) => setMatingForm({ ...matingForm, male_animal_id: e.target.value })}
              >
                <option value="">— Pilih Pejantan —</option>
                {males.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.animal_code} — {m.name ?? m.species_name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ) : (
            <>
              <FormField label="Kode Straw Semen Beku">
                <Input
                  placeholder="STRAW-LIM-SGSR-109"
                  value={matingForm.sire_straw_or_code}
                  onChange={(e) =>
                    setMatingForm({ ...matingForm, sire_straw_or_code: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Identitas Inseminator">
                <Input
                  placeholder="Nama petugas IB / SIM-IB"
                  value={matingForm.inseminator_name}
                  onChange={(e) =>
                    setMatingForm({ ...matingForm, inseminator_name: e.target.value })
                  }
                />
              </FormField>
            </>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenMating(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Perkawinan / IB</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Pemeriksaan Kebuntingan */}
      <DialogModal open={openPreg} onOpenChange={setOpenPreg} title="Catat Pemeriksaan Kebuntingan (PKB)">
        <form onSubmit={submitPregCheck} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Riwayat Perkawinan / IB" required className="sm:col-span-2">
            <NativeSelect
              value={pregForm.reproduction_record_id}
              onChange={(e) =>
                setPregForm({ ...pregForm, reproduction_record_id: e.target.value })
              }
            >
              {snapshot.reproductionRecords.map((r) => {
                const dam = animalMap.get(String(r.female_animal_id));
                return (
                  <option key={String(r.id)} value={String(r.id)}>
                    {dam?.animal_code ?? '-'} — Kawin {formatDateID(String(r.mating_date))}
                  </option>
                );
              })}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Pemeriksaan" required>
            <Input
              type="date"
              required
              value={pregForm.check_date}
              onChange={(e) => setPregForm({ ...pregForm, check_date: e.target.value })}
            />
          </FormField>
          <FormField label="Metode PKB" required>
            <NativeSelect
              value={pregForm.method}
              onChange={(e) => setPregForm({ ...pregForm, method: e.target.value })}
            >
              <option value="rectal_palpation">Palpasi Rektal (Sapi/Kerbau)</option>
              <option value="ultrasound_usg">Ultrasonografi (USG)</option>
              <option value="abdominal_palpation">Palpasi Abdomen (Kelinci/Kambing)</option>
              <option value="non_return_estrus">Non-Return Estrus</option>
            </NativeSelect>
          </FormField>
          <FormField label="Hasil Pemeriksaan" required>
            <NativeSelect
              value={pregForm.result}
              onChange={(e) => setPregForm({ ...pregForm, result: e.target.value })}
            >
              <option value="positive">Positif Bunting</option>
              <option value="negative">Negatif (Tidak Bunting)</option>
              <option value="doubtful">Meragukan (Ulangi PKB)</option>
            </NativeSelect>
          </FormField>
          <FormField label="Pemeriksa" required>
            <Input
              required
              value={pregForm.examiner_name}
              onChange={(e) => setPregForm({ ...pregForm, examiner_name: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenPreg(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Hasil PKB</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Kelahiran */}
      <DialogModal open={openBirth} onOpenChange={setOpenBirth} title="Catat Kelahiran Ternak">
        <form onSubmit={submitBirth} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Induk yang Melahirkan" required>
            <NativeSelect
              value={birthForm.female_animal_id}
              onChange={(e) => setBirthForm({ ...birthForm, female_animal_id: e.target.value })}
            >
              {females.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.animal_code} — {f.name ?? f.species_name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Kelahiran" required>
            <Input
              type="date"
              required
              value={birthForm.birth_date}
              onChange={(e) => setBirthForm({ ...birthForm, birth_date: e.target.value })}
            />
          </FormField>
          <FormField label="Anak Lahir Hidup" required>
            <Input
              type="number"
              min={0}
              unit="ekor"
              required
              value={birthForm.born_alive}
              onChange={(e) => setBirthForm({ ...birthForm, born_alive: e.target.value })}
            />
          </FormField>
          <FormField label="Anak Lahir Mati (Stillborn)" required>
            <Input
              type="number"
              min={0}
              unit="ekor"
              required
              value={birthForm.stillborn}
              onChange={(e) => setBirthForm({ ...birthForm, stillborn: e.target.value })}
            />
          </FormField>
          <FormField label="Bobot Lahir Rata-rata">
            <Input
              type="number"
              step="0.01"
              unit="kg"
              value={birthForm.avg_birth_weight_kg}
              onChange={(e) => setBirthForm({ ...birthForm, avg_birth_weight_kg: e.target.value })}
            />
          </FormField>
          <FormField label="Kondisi Induk">
            <NativeSelect
              value={birthForm.dam_condition}
              onChange={(e) => setBirthForm({ ...birthForm, dam_condition: e.target.value })}
            >
              <option value="normal">Normal Sehat</option>
              <option value="assisted_dystocia">Dibantu (Distokia)</option>
              <option value="retained_placenta">Retensi Plasenta</option>
              <option value="weak">Lemah Pasca Melahirkan</option>
            </NativeSelect>
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenBirth(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Kelahiran</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Penyapihan */}
      <DialogModal open={openWean} onOpenChange={setOpenWean} title="Catat Penyapihan Anakan">
        <form onSubmit={submitWeaning} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Pilih Riwayat Kelahiran" required className="sm:col-span-2">
            <NativeSelect
              value={weanForm.birth_record_id}
              onChange={(e) => setWeanForm({ ...weanForm, birth_record_id: e.target.value })}
            >
              {snapshot.birthRecords.map((b) => {
                const dam = animalMap.get(String(b.female_animal_id));
                return (
                  <option key={String(b.id)} value={String(b.id)}>
                    {dam?.animal_code ?? '-'} — Lahir {formatDateID(String(b.birth_date))} ({String(b.born_alive)} hidup)
                  </option>
                );
              })}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Penyapihan" required>
            <Input
              type="date"
              required
              value={weanForm.weaning_date}
              onChange={(e) => setWeanForm({ ...weanForm, weaning_date: e.target.value })}
            />
          </FormField>
          <FormField label="Jumlah Anak Disapih" required>
            <Input
              type="number"
              min={0}
              unit="ekor"
              required
              value={weanForm.weaned_count}
              onChange={(e) => setWeanForm({ ...weanForm, weaned_count: e.target.value })}
            />
          </FormField>
          <FormField label="Kematian Sebelum Sapih">
            <Input
              type="number"
              min={0}
              unit="ekor"
              value={weanForm.pre_weaning_mortality}
              onChange={(e) =>
                setWeanForm({ ...weanForm, pre_weaning_mortality: e.target.value })
              }
            />
          </FormField>
          <FormField label="Bobot Sapih Rata-rata">
            <Input
              type="number"
              step="0.05"
              unit="kg"
              value={weanForm.avg_weaning_weight_kg}
              onChange={(e) =>
                setWeanForm({ ...weanForm, avg_weaning_weight_kg: e.target.value })
              }
            />
          </FormField>
          <FormField label="Masukkan ke Kelompok Pembesaran (Opsional)" className="sm:col-span-2">
            <NativeSelect
              value={weanForm.destination_group_id}
              onChange={(e) =>
                setWeanForm({ ...weanForm, destination_group_id: e.target.value })
              }
            >
              <option value="">— Tidak ditransfer ke kelompok —</option>
              {snapshot.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenWean(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Penyapihan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
