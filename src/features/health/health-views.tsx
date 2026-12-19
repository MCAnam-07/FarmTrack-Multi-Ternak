'use client';

import * as React from 'react';
import { AlertTriangle, ShieldPlus, Stethoscope, Syringe } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { formatCurrencyIDR, formatDateID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect, Textarea } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export function HealthManagementView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'health.write');
  const [tab, setTab] = React.useState<'health' | 'vaccinations' | 'treatments'>('health');
  const [openHealth, setOpenHealth] = React.useState(false);
  const [openVacc, setOpenVacc] = React.useState(false);

  const [healthForm, setHealthForm] = React.useState({
    target_mode: 'group' as 'group' | 'animal',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    checkup_date: todayISODate(),
    record_type: 'illness',
    affected_count: '1',
    symptoms: '',
    tentative_diagnosis: '',
    diagnosis_status: 'observation',
    action_taken: '',
    recovery_status: 'under_treatment',
    examiner_name: session.user.full_name,
    follow_up_date: '',
    medicine_name: '',
    dosage: '',
    withdrawal_period_days: '0',
    treatment_cost: '0',
    notes: '',
  });

  const [vaccForm, setVaccForm] = React.useState({
    target_mode: 'group' as 'group' | 'animal',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    vaccination_date: todayISODate(),
    vaccine_name: '',
    disease_target: '',
    batch_number: '',
    dosage: '1 dosis/ekor',
    method: 'Air minum / Tetes mata',
    vaccinated_count: '100',
    administered_by: session.user.full_name,
    next_schedule_date: '',
    cost: '0',
    notes: '',
  });

  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));
  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));

  const activeWithdrawals = snapshot.treatmentRecords.filter(
    (t) => t.safe_consumption_date && String(t.safe_consumption_date) >= todayISODate()
  );

  async function handleSaveHealth(e: React.FormEvent) {
    e.preventDefault();
    const isInd = healthForm.target_mode === 'animal';
    const res = await submitMutation(
      'record_health',
      {
        ...healthForm,
        group_id: !isInd ? healthForm.group_id : null,
        animal_id: isInd ? healthForm.animal_id : null,
        affected_count: isInd ? 1 : Number(healthForm.affected_count),
        withdrawal_period_days: Number(healthForm.withdrawal_period_days || 0),
        treatment_cost: Number(healthForm.treatment_cost || 0),
      },
      { successMessage: 'Catatan pemeriksaan kesehatan berhasil disimpan.' }
    );
    if (res.ok) setOpenHealth(false);
  }

  async function handleSaveVaccination(e: React.FormEvent) {
    e.preventDefault();
    const isInd = vaccForm.target_mode === 'animal';
    const res = await submitMutation(
      'record_vaccination',
      {
        ...vaccForm,
        group_id: !isInd ? vaccForm.group_id : null,
        animal_id: isInd ? vaccForm.animal_id : null,
        vaccinated_count: isInd ? 1 : Number(vaccForm.vaccinated_count),
        cost: Number(vaccForm.cost || 0),
      },
      { successMessage: 'Riwayat vaksinasi & jadwal pengingat berhasil disimpan.' }
    );
    if (res.ok) setOpenVacc(false);
  }

  const healthColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'checkup_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.checkup_date)),
    },
    {
      id: 'target',
      header: 'Ternak / Batch',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? `${g.code} (${String(row.original.affected_count)} ekor)` : a ? `${a.animal_code} (${a.name ?? a.species_name})` : '—';
      },
    },
    { accessorKey: 'symptoms', header: 'Gejala & Observasi' },
    {
      accessorKey: 'tentative_diagnosis',
      header: 'Catatan Diagnosis',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-slate-900">
            {String(row.original.tentative_diagnosis ?? 'Belum ditetapkan')}
          </p>
          <p className="text-[11px] text-slate-500">
            Status:{' '}
            {row.original.diagnosis_status === 'confirmed_vet'
              ? 'Ditetapkan Dokter Hewan'
              : row.original.diagnosis_status === 'suspected'
                ? 'Suspek Lapangan'
                : 'Observasi Petugas'}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'recovery_status',
      header: 'Kondisi',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.recovery_status === 'recovered'
              ? 'success'
              : row.original.recovery_status === 'deceased'
                ? 'danger'
                : 'warning'
          }
        >
          {String(row.original.recovery_status)}
        </Badge>
      ),
    },
    { accessorKey: 'examiner_name', header: 'Dokter Hewan / Petugas' },
    {
      accessorKey: 'follow_up_date',
      header: 'Periksa Ulang',
      cell: ({ row }) => formatDateID(row.original.follow_up_date as string | null),
    },
  ];

  const vaccColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'vaccination_date',
      header: 'Tgl Vaksinasi',
      cell: ({ row }) => formatDateID(String(row.original.vaccination_date)),
    },
    {
      id: 'target',
      header: 'Ternak / Batch',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? `${g.code} (${String(row.original.vaccinated_count)} ekor)` : a ? a.animal_code : '—';
      },
    },
    { accessorKey: 'vaccine_name', header: 'Nama Vaksin' },
    { accessorKey: 'disease_target', header: 'Target Penyakit' },
    { accessorKey: 'dosage', header: 'Dosis & Metode' },
    { accessorKey: 'administered_by', header: 'Vaksinator' },
    {
      accessorKey: 'next_schedule_date',
      header: 'Jadwal Booster Berikutnya',
      cell: ({ row }) =>
        row.original.next_schedule_date ? (
          <Badge variant="info">{formatDateID(String(row.original.next_schedule_date))}</Badge>
        ) : (
          '—'
        ),
    },
  ];

  const treatColumns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'treatment_date',
      header: 'Tgl Pengobatan',
      cell: ({ row }) => formatDateID(String(row.original.treatment_date)),
    },
    {
      id: 'target',
      header: 'Ternak / Batch',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? g.code : a ? `${a.animal_code} (${a.name ?? ''})` : '—';
      },
    },
    { accessorKey: 'medicine_name', header: 'Obat / Terapi' },
    { accessorKey: 'dosage', header: 'Dosis Sesuai Petunjuk Medis' },
    {
      accessorKey: 'withdrawal_period_days',
      header: 'Masa Henti Obat',
      cell: ({ row }) => `${String(row.original.withdrawal_period_days)} hari`,
    },
    {
      accessorKey: 'safe_consumption_date',
      header: 'Aman Konsumsi / Jual',
      cell: ({ row }) =>
        row.original.safe_consumption_date
          ? formatDateID(String(row.original.safe_consumption_date))
          : 'Tanpa masa henti',
    },
    {
      accessorKey: 'cost',
      header: 'Biaya',
      cell: ({ row }) => formatCurrencyIDR(Number(row.original.cost ?? 0)),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Kesehatan, Pengobatan & Vaksinasi"
        description="Sistem pencatatan, dokumentasi medis veteriner, pengawasan masa henti obat (withdrawal time), dan jadwal vaksinasi terintegrasi (bukan alat diagnosis otomatis)."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Kesehatan' },
        ]}
        actions={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpenVacc(true)}>
                <Syringe className="h-4 w-4" />
                Catat Vaksinasi
              </Button>
              <Button size="sm" onClick={() => setOpenHealth(true)}>
                <Stethoscope className="h-4 w-4" />
                Catat Pemeriksaan &amp; Pengobatan
              </Button>
            </>
          ) : undefined
        }
      />

      {activeWithdrawals.length > 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Pengawasan Masa Henti Obat Aktif ({activeWithdrawals.length} catatan terapi)
            </p>
            <p className="mt-0.5">
              Pastikan susu, telur, atau daging dari ternak yang sedang dalam masa henti antibiotik tidak dipasarkan untuk konsumsi sebelum tanggal bebas residu.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          size="sm"
          variant={tab === 'health' ? 'primary' : 'outline'}
          onClick={() => setTab('health')}
        >
          Pemeriksaan &amp; Kasus ({snapshot.healthRecords.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'treatments' ? 'primary' : 'outline'}
          onClick={() => setTab('treatments')}
        >
          Pengobatan &amp; Masa Henti Obat ({snapshot.treatmentRecords.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'vaccinations' ? 'primary' : 'outline'}
          onClick={() => setTab('vaccinations')}
        >
          <ShieldPlus className="h-4 w-4" />
          Riwayat Vaksinasi ({snapshot.vaccinationRecords.length})
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {tab === 'health'
              ? 'Daftar Pemeriksaan Kesehatan & Gejala'
              : tab === 'treatments'
                ? 'Daftar Terapi Pengobatan & Masa Henti Obat'
                : 'Riwayat Vaksinasi & Pengingat Booster'}
          </CardTitle>
          <CardDescription>
            Diagnosis klinis definitif dan dosis obat wajib mengacu pada penetapan Dokter Hewan berwenang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tab === 'health' ? (
            <DataTable columns={healthColumns} data={snapshot.healthRecords} />
          ) : tab === 'treatments' ? (
            <DataTable columns={treatColumns} data={snapshot.treatmentRecords} />
          ) : (
            <DataTable columns={vaccColumns} data={snapshot.vaccinationRecords} />
          )}
        </CardContent>
      </Card>

      {/* Modal Pemeriksaan Kesehatan */}
      <DialogModal
        open={openHealth}
        onOpenChange={setOpenHealth}
        title="Catat Pemeriksaan Kesehatan & Pengobatan (Mendukung Offline)"
      >
        <form onSubmit={handleSaveHealth} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Sasaran Pemeriksaan" required>
              <NativeSelect
                value={healthForm.target_mode}
                onChange={(e) =>
                  setHealthForm({
                    ...healthForm,
                    target_mode: e.target.value as 'group' | 'animal',
                  })
                }
              >
                <option value="group">Batch / Kelompok</option>
                <option value="animal">Ternak Individu</option>
              </NativeSelect>
            </FormField>

            {healthForm.target_mode === 'group' ? (
              <FormField label="Pilih Kelompok" required>
                <NativeSelect
                  value={healthForm.group_id}
                  onChange={(e) => setHealthForm({ ...healthForm, group_id: e.target.value })}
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
                  value={healthForm.animal_id}
                  onChange={(e) => setHealthForm({ ...healthForm, animal_id: e.target.value })}
                >
                  {snapshot.animals.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.animal_code} — {a.name ?? a.species_name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            )}

            <FormField label="Tanggal Pemeriksaan" required>
              <Input
                type="date"
                required
                value={healthForm.checkup_date}
                onChange={(e) => setHealthForm({ ...healthForm, checkup_date: e.target.value })}
              />
            </FormField>

            <FormField label="Jumlah Ternak Terdampak" required>
              <Input
                type="number"
                min={1}
                unit="ekor"
                disabled={healthForm.target_mode === 'animal'}
                value={healthForm.target_mode === 'animal' ? '1' : healthForm.affected_count}
                onChange={(e) => setHealthForm({ ...healthForm, affected_count: e.target.value })}
              />
            </FormField>

            <FormField label="Gejala yang Diamati" required className="sm:col-span-2">
              <Textarea
                required
                placeholder="Deskripsikan gejala klinis secara objektif..."
                value={healthForm.symptoms}
                onChange={(e) => setHealthForm({ ...healthForm, symptoms: e.target.value })}
              />
            </FormField>

            <FormField label="Diagnosis (Jika Sudah Ditetapkan)">
              <Input
                placeholder="Kosongkan bila masih observasi gejala"
                value={healthForm.tentative_diagnosis}
                onChange={(e) =>
                  setHealthForm({ ...healthForm, tentative_diagnosis: e.target.value })
                }
              />
            </FormField>

            <FormField label="Status Validasi Diagnosis">
              <NativeSelect
                value={healthForm.diagnosis_status}
                onChange={(e) =>
                  setHealthForm({ ...healthForm, diagnosis_status: e.target.value })
                }
              >
                <option value="observation">Observasi Gejala oleh Petugas</option>
                <option value="suspected">Suspek Lapangan (Menunggu drh.)</option>
                <option value="confirmed_vet">Ditetapkan oleh Dokter Hewan</option>
              </NativeSelect>
            </FormField>

            <FormField label="Nama Obat / Terapi (Opsional)">
              <Input
                placeholder="Contoh: Multivitamin / Antibiotik resep drh."
                value={healthForm.medicine_name}
                onChange={(e) => setHealthForm({ ...healthForm, medicine_name: e.target.value })}
              />
            </FormField>

            <FormField label="Dosis Sesuai Petunjuk Tenaga Kesehatan Hewan">
              <Input
                placeholder="Contoh: 1 ml / 10 kg BB IM"
                value={healthForm.dosage}
                onChange={(e) => setHealthForm({ ...healthForm, dosage: e.target.value })}
              />
            </FormField>

            <FormField label="Masa Henti Obat (Withdrawal)">
              <Input
                type="number"
                min={0}
                unit="hari"
                value={healthForm.withdrawal_period_days}
                onChange={(e) =>
                  setHealthForm({ ...healthForm, withdrawal_period_days: e.target.value })
                }
              />
            </FormField>

            <FormField label="Jadwal Pemeriksaan Ulang">
              <Input
                type="date"
                value={healthForm.follow_up_date}
                onChange={(e) => setHealthForm({ ...healthForm, follow_up_date: e.target.value })}
              />
            </FormField>

            <FormField label="Dokter Hewan / Petugas Pemeriksa" required>
              <Input
                required
                value={healthForm.examiner_name}
                onChange={(e) => setHealthForm({ ...healthForm, examiner_name: e.target.value })}
              />
            </FormField>

            <FormField label="Status Pemulihan">
              <NativeSelect
                value={healthForm.recovery_status}
                onChange={(e) => setHealthForm({ ...healthForm, recovery_status: e.target.value })}
              >
                <option value="under_treatment">Dalam Penanganan</option>
                <option value="improving">Membaik</option>
                <option value="recovered">Sembuh / Pulih</option>
                <option value="chronic">Kronis / Isolasi</option>
              </NativeSelect>
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenHealth(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Catatan Kesehatan</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Vaksinasi */}
      <DialogModal open={openVacc} onOpenChange={setOpenVacc} title="Catat Vaksinasi & Pengingat Booster">
        <form onSubmit={handleSaveVaccination} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Sasaran Vaksinasi" required>
            <NativeSelect
              value={vaccForm.target_mode}
              onChange={(e) =>
                setVaccForm({ ...vaccForm, target_mode: e.target.value as 'group' | 'animal' })
              }
            >
              <option value="group">Batch / Kelompok</option>
              <option value="animal">Ternak Individu</option>
            </NativeSelect>
          </FormField>

          {vaccForm.target_mode === 'group' ? (
            <FormField label="Pilih Batch" required>
              <NativeSelect
                value={vaccForm.group_id}
                onChange={(e) => setVaccForm({ ...vaccForm, group_id: e.target.value })}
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
                value={vaccForm.animal_id}
                onChange={(e) => setVaccForm({ ...vaccForm, animal_id: e.target.value })}
              >
                {snapshot.animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.animal_code} — {a.name ?? a.species_name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          <FormField label="Tanggal Vaksinasi" required>
            <Input
              type="date"
              required
              value={vaccForm.vaccination_date}
              onChange={(e) => setVaccForm({ ...vaccForm, vaccination_date: e.target.value })}
            />
          </FormField>

          <FormField label="Nama Vaksin" required>
            <Input
              required
              placeholder="Contoh: Medivac ND-IB / Aftopor PMK"
              value={vaccForm.vaccine_name}
              onChange={(e) => setVaccForm({ ...vaccForm, vaccine_name: e.target.value })}
            />
          </FormField>

          <FormField label="Penyakit Target" required>
            <Input
              required
              placeholder="Newcastle Disease / PMK / Hog Cholera"
              value={vaccForm.disease_target}
              onChange={(e) => setVaccForm({ ...vaccForm, disease_target: e.target.value })}
            />
          </FormField>

          <FormField label="Dosis" required>
            <Input
              required
              value={vaccForm.dosage}
              onChange={(e) => setVaccForm({ ...vaccForm, dosage: e.target.value })}
            />
          </FormField>

          <FormField label="Jumlah Ternak Divaksin" required>
            <Input
              type="number"
              min={1}
              unit="ekor"
              disabled={vaccForm.target_mode === 'animal'}
              value={vaccForm.target_mode === 'animal' ? '1' : vaccForm.vaccinated_count}
              onChange={(e) => setVaccForm({ ...vaccForm, vaccinated_count: e.target.value })}
            />
          </FormField>

          <FormField label="Jadwal Vaksinasi Berikutnya (Pengingat Otomatis)">
            <Input
              type="date"
              value={vaccForm.next_schedule_date}
              onChange={(e) => setVaccForm({ ...vaccForm, next_schedule_date: e.target.value })}
            />
          </FormField>

          <FormField label="Nama Vaksinator / Dokter Hewan" required className="sm:col-span-2">
            <Input
              required
              value={vaccForm.administered_by}
              onChange={(e) => setVaccForm({ ...vaccForm, administered_by: e.target.value })}
            />
          </FormField>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenVacc(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Vaksinasi</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
