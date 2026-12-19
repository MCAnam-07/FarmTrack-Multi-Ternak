'use client';

import * as React from 'react';
import { ArrowLeftRight, Plus, Scale } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { formatDateID, formatNumberID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect, Textarea } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

const EVENT_TYPE_LABELS: Record<string, string> = {
  initial: 'Populasi Awal',
  addition: 'Penambahan Ternak',
  birth: 'Kelahiran / Penetasan',
  mortality: 'Kematian (Mortalitas)',
  cull: 'Afkir (Culling)',
  sale: 'Penjualan / Panen',
  transfer_out: 'Transfer Keluar Farm',
  transfer_in: 'Transfer Masuk Farm',
};

export function PopulationEventsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [openEvent, setOpenEvent] = React.useState(false);
  const [openMove, setOpenMove] = React.useState(false);

  const [eventForm, setEventForm] = React.useState({
    target_mode: 'group' as 'group' | 'animal',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    event_date: todayISODate(),
    event_type: 'mortality',
    quantity: '1',
    total_weight_kg: '',
    cause_or_reason: '',
    notes: '',
  });

  const [moveForm, setMoveForm] = React.useState({
    target_mode: 'animal' as 'group' | 'animal',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    to_housing_unit_id: snapshot.housingUnits[0]?.id ?? '',
    movement_date: todayISODate(),
    quantity: '1',
    reason: '',
  });

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_population_event',
      {
        target_mode: eventForm.target_mode,
        group_id: eventForm.target_mode === 'group' ? eventForm.group_id : null,
        animal_id: eventForm.target_mode === 'animal' ? eventForm.animal_id : null,
        event_date: eventForm.event_date,
        event_type: eventForm.event_type,
        quantity: eventForm.target_mode === 'animal' ? 1 : Number(eventForm.quantity),
        total_weight_kg: eventForm.total_weight_kg ? Number(eventForm.total_weight_kg) : null,
        cause_or_reason: eventForm.cause_or_reason,
        notes: eventForm.notes,
      },
      { successMessage: 'Perubahan populasi berhasil dicatat.' }
    );
    if (res.ok) setOpenEvent(false);
  }

  async function handleSaveMove(e: React.FormEvent) {
    e.preventDefault();
    const selectedAnimal = snapshot.animals.find((a) => a.id === moveForm.animal_id);
    const selectedGroup = snapshot.groups.find((g) => g.id === moveForm.group_id);

    const res = await submitMutation(
      'record_animal_movement',
      {
        target_mode: moveForm.target_mode,
        group_id: moveForm.target_mode === 'group' ? moveForm.group_id : null,
        animal_id: moveForm.target_mode === 'animal' ? moveForm.animal_id : null,
        from_housing_unit_id:
          moveForm.target_mode === 'animal'
            ? selectedAnimal?.housing_unit_id ?? null
            : selectedGroup?.housing_unit_id ?? null,
        to_housing_unit_id: moveForm.to_housing_unit_id,
        movement_date: moveForm.movement_date,
        quantity: moveForm.target_mode === 'animal' ? 1 : Number(moveForm.quantity),
        reason: moveForm.reason,
      },
      {
        successMessage:
          'Perpindahan internal antarkandang dicatat tanpa mengubah total populasi peternakan.',
      }
    );
    if (res.ok) setOpenMove(false);
  }

  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));
  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));
  const housingMap = new Map(snapshot.housingUnits.map((h) => [h.id, h]));

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'event_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.event_date)),
    },
    {
      id: 'target',
      header: 'Batch / Individu',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? (
          <div>
            <span className="font-semibold text-slate-900">{g.code}</span>
            <p className="text-xs text-slate-500">{g.name}</p>
          </div>
        ) : a ? (
          <div>
            <span className="font-semibold text-slate-900">{a.animal_code}</span>
            <p className="text-xs text-slate-500">{a.name ?? a.species_name}</p>
          </div>
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'event_type',
      header: 'Jenis Event',
      cell: ({ row }) => {
        const t = String(row.original.event_type);
        const isNegative = ['mortality', 'cull', 'sale', 'transfer_out'].includes(t);
        return (
          <Badge variant={t === 'mortality' ? 'danger' : isNegative ? 'warning' : 'success'}>
            {EVENT_TYPE_LABELS[t] ?? t}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'quantity',
      header: 'Jumlah Ekor',
      cell: ({ row }) => {
        const t = String(row.original.event_type);
        const sign = ['mortality', 'cull', 'sale', 'transfer_out'].includes(t) ? '-' : '+';
        return (
          <span className="font-semibold tabular-nums">
            {sign}
            {formatNumberID(Number(row.original.quantity), 0, 'ekor')}
          </span>
        );
      },
    },
    {
      accessorKey: 'total_weight_kg',
      header: 'Total Bobot (kg)',
      cell: ({ row }) =>
        row.original.total_weight_kg
          ? formatNumberID(Number(row.original.total_weight_kg), 2, 'kg')
          : '—',
    },
    {
      accessorKey: 'cause_or_reason',
      header: 'Penyebab / Keterangan',
      cell: ({ row }) => String(row.original.cause_or_reason ?? '—'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pencatatan Populasi & Mutasi Kandang"
        description="Ledger perubahan populasi berbasis event (mendukung mode offline) dan perpindahan internal antarkandang yang menjaga konsistensi total populasi peternakan."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Pencatatan Populasi' },
        ]}
        actions={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpenMove(true)}>
                <ArrowLeftRight className="h-4 w-4" />
                Pindah Kandang Internal
              </Button>
              <Button size="sm" onClick={() => setOpenEvent(true)}>
                <Plus className="h-4 w-4" />
                Catat Perubahan Populasi
              </Button>
            </>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Riwayat Event Perubahan Populasi</CardTitle>
          <CardDescription>
            Rumus Populasi Akhir = Awal + Masuk + Kelahiran − Kematian − Afkir − Penjualan − Transfer Keluar + Transfer Masuk.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={snapshot.populationEvents}
            searchPlaceholder="Cari batch, penyebab kematian, penjualan..."
          />
        </CardContent>
      </Card>

      {snapshot.movements.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Riwayat Perpindahan Internal Antarkandang</CardTitle>
            <CardDescription>
              Mutasi internal mengubah penempatan kandang tanpa menambah atau mengurangi populasi total peternakan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs">
              {snapshot.movements.map((m) => (
                <li
                  key={String(m.id)}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {formatDateID(String(m.movement_date))}
                    </span>{' '}
                    &bull; Dari{' '}
                    <strong>
                      {m.from_housing_unit_id
                        ? housingMap.get(String(m.from_housing_unit_id))?.name ?? '-'
                        : 'Awal'}
                    </strong>{' '}
                    ke{' '}
                    <strong>
                      {housingMap.get(String(m.to_housing_unit_id))?.name ?? '-'}
                    </strong>
                    <p className="text-slate-500">{String(m.reason ?? '')}</p>
                  </div>
                  <Badge variant="info">{formatNumberID(Number(m.quantity), 0, 'ekor')}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* Modal Event Populasi */}
      <DialogModal
        open={openEvent}
        onOpenChange={setOpenEvent}
        title="Catat Perubahan Populasi (Mendukung Offline)"
        description="Satu catatan hanya terhubung ke Kelompok ATAU Individu agar tidak bertentangan."
      >
        <form onSubmit={handleSaveEvent} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Sasaran Pencatatan" required>
              <NativeSelect
                value={eventForm.target_mode}
                onChange={(e) =>
                  setEventForm({
                    ...eventForm,
                    target_mode: e.target.value as 'group' | 'animal',
                    quantity: e.target.value === 'animal' ? '1' : eventForm.quantity,
                  })
                }
              >
                <option value="group">Batch / Kelompok Ternak</option>
                <option value="animal">Ternak Individu</option>
              </NativeSelect>
            </FormField>

            {eventForm.target_mode === 'group' ? (
              <FormField label="Pilih Batch / Kelompok" required>
                <NativeSelect
                  value={eventForm.group_id}
                  onChange={(e) => setEventForm({ ...eventForm, group_id: e.target.value })}
                >
                  {snapshot.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} — {g.name} ({g.current_population} ekor)
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="Pilih Individu Ternak" required>
                <NativeSelect
                  value={eventForm.animal_id}
                  onChange={(e) => setEventForm({ ...eventForm, animal_id: e.target.value })}
                >
                  {snapshot.animals
                    .filter((a) => a.status === 'active')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.animal_code} — {a.name ?? a.species_name}
                      </option>
                    ))}
                </NativeSelect>
              </FormField>
            )}

            <FormField label="Tanggal Kejadian" required>
              <Input
                type="date"
                required
                value={eventForm.event_date}
                onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
              />
            </FormField>

            <FormField label="Jenis Perubahan Populasi" required>
              <NativeSelect
                value={eventForm.event_type}
                onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value })}
              >
                <option value="mortality">Kematian (Mortalitas)</option>
                <option value="cull">Afkir (Culling)</option>
                <option value="sale">Penjualan / Panen</option>
                <option value="addition">Penambahan Ternak</option>
                <option value="birth">Kelahiran / Penetasan</option>
                <option value="transfer_in">Transfer Masuk Eksternal</option>
                <option value="transfer_out">Transfer Keluar Eksternal</option>
              </NativeSelect>
            </FormField>

            <FormField label="Jumlah Ekor" required>
              <Input
                type="number"
                min={1}
                unit="ekor"
                disabled={eventForm.target_mode === 'animal'}
                required
                value={eventForm.target_mode === 'animal' ? '1' : eventForm.quantity}
                onChange={(e) => setEventForm({ ...eventForm, quantity: e.target.value })}
              />
            </FormField>

            <FormField
              label="Total Bobot Hidup (Opsional)"
              hint="Disarankan diisi saat panen/kematian untuk akurasi FCR biomassa"
            >
              <Input
                type="number"
                step="0.01"
                unit="kg"
                value={eventForm.total_weight_kg}
                onChange={(e) => setEventForm({ ...eventForm, total_weight_kg: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Penyebab / Alasan" required>
            <Input
              required
              placeholder="Contoh: Panen parsial / Heat stress siang hari"
              value={eventForm.cause_or_reason}
              onChange={(e) => setEventForm({ ...eventForm, cause_or_reason: e.target.value })}
            />
          </FormField>

          <FormField label="Catatan Tambahan">
            <Textarea
              value={eventForm.notes}
              onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenEvent(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Event Populasi</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Perpindahan Kandang Internal */}
      <DialogModal
        open={openMove}
        onOpenChange={setOpenMove}
        title="Perpindahan Internal Antarkandang"
        description="Memindahkan ternak antarkandang di dalam peternakan yang sama tanpa mengubah total populasi peternakan."
      >
        <form onSubmit={handleSaveMove} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Jenis Target" required>
              <NativeSelect
                value={moveForm.target_mode}
                onChange={(e) =>
                  setMoveForm({
                    ...moveForm,
                    target_mode: e.target.value as 'group' | 'animal',
                  })
                }
              >
                <option value="animal">Ternak Individu</option>
                <option value="group">Batch / Kelompok</option>
              </NativeSelect>
            </FormField>

            {moveForm.target_mode === 'animal' ? (
              <FormField label="Pilih Individu" required>
                <NativeSelect
                  value={moveForm.animal_id}
                  onChange={(e) => setMoveForm({ ...moveForm, animal_id: e.target.value })}
                >
                  {snapshot.animals.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.animal_code} ({a.housing_name ?? 'Tanpa kandang'})
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="Pilih Kelompok" required>
                <NativeSelect
                  value={moveForm.group_id}
                  onChange={(e) => setMoveForm({ ...moveForm, group_id: e.target.value })}
                >
                  {snapshot.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} ({g.housing_name ?? 'Tanpa kandang'})
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            )}

            <FormField label="Kandang Tujuan" required>
              <NativeSelect
                value={moveForm.to_housing_unit_id}
                onChange={(e) => setMoveForm({ ...moveForm, to_housing_unit_id: e.target.value })}
              >
                {snapshot.housingUnits.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} — {h.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>

            <FormField label="Tanggal Pindah" required>
              <Input
                type="date"
                required
                value={moveForm.movement_date}
                onChange={(e) => setMoveForm({ ...moveForm, movement_date: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="Alasan Perpindahan Kandang" required>
            <Input
              required
              placeholder="Contoh: Masuk kandang laktasi / karantina pemulihan"
              value={moveForm.reason}
              onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenMove(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Perpindahan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function WeighingRecordsView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const [open, setOpen] = React.useState(false);
  const [modeFilter, setModeFilter] = React.useState<'all' | 'individual' | 'group_sampling'>('all');

  const [form, setForm] = React.useState({
    measurement_mode: 'group_sampling' as 'individual' | 'group_sampling',
    group_id: snapshot.groups[0]?.id ?? '',
    animal_id: snapshot.animals[0]?.id ?? '',
    record_date: todayISODate(),
    age_days: '29',
    sample_size: '50',
    weight_kg: '',
    min_weight_kg: '',
    max_weight_kg: '',
    height_cm: '',
    body_condition_score: '',
    weighing_method: 'Timbangan Digital',
    recorded_by_name: session.user.full_name,
    notes: '',
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const isInd = form.measurement_mode === 'individual';
    const res = await submitMutation(
      'record_weight',
      {
        measurement_mode: form.measurement_mode,
        animal_id: isInd ? form.animal_id : null,
        group_id: !isInd ? form.group_id : null,
        record_date: form.record_date,
        age_days: form.age_days ? Number(form.age_days) : null,
        sample_size: isInd ? 1 : Number(form.sample_size),
        weight_kg: Number(form.weight_kg),
        min_weight_kg: !isInd && form.min_weight_kg ? Number(form.min_weight_kg) : null,
        max_weight_kg: !isInd && form.max_weight_kg ? Number(form.max_weight_kg) : null,
        height_cm: isInd && form.height_cm ? Number(form.height_cm) : null,
        body_condition_score:
          isInd && form.body_condition_score ? Number(form.body_condition_score) : null,
        weighing_method: form.weighing_method,
        recorded_by_name: form.recorded_by_name,
        notes: form.notes,
      },
      { successMessage: 'Catatan penimbangan berhasil disimpan.' }
    );
    if (res.ok) setOpen(false);
  }

  const groupMap = new Map(snapshot.groups.map((g) => [g.id, g]));
  const animalMap = new Map(snapshot.animals.map((a) => [a.id, a]));

  const filteredData = React.useMemo(() => {
    if (modeFilter === 'all') return snapshot.weightRecords;
    if (modeFilter === 'individual') {
      return snapshot.weightRecords.filter((w) => w.measurement_mode === 'individual');
    }
    return snapshot.weightRecords.filter((w) => w.measurement_mode !== 'individual');
  }, [snapshot.weightRecords, modeFilter]);

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'record_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.record_date)),
    },
    {
      accessorKey: 'measurement_mode',
      header: 'Metode Data',
      cell: ({ row }) => (
        <Badge
          variant={row.original.measurement_mode === 'individual' ? 'ruminant' : 'avian'}
        >
          {row.original.measurement_mode === 'individual'
            ? 'Individu'
            : `Sampling Kelompok (${String(row.original.sample_size)} ekor)`}
        </Badge>
      ),
    },
    {
      id: 'target',
      header: 'Ternak / Batch',
      cell: ({ row }) => {
        const g = row.original.group_id ? groupMap.get(String(row.original.group_id)) : null;
        const a = row.original.animal_id ? animalMap.get(String(row.original.animal_id)) : null;
        return g ? `${g.code} — ${g.name}` : a ? `${a.animal_code} — ${a.name ?? a.species_name}` : '—';
      },
    },
    {
      accessorKey: 'weight_kg',
      header: 'Bobot (Rata-rata / Individu)',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatNumberID(Number(row.original.weight_kg), 3, 'kg')}
        </span>
      ),
    },
    {
      id: 'minmax_bcs',
      header: 'Rentang Sampel / BCS',
      cell: ({ row }) =>
        row.original.measurement_mode === 'individual'
          ? `BCS: ${row.original.body_condition_score ?? '—'} | Tinggi: ${
              row.original.height_cm ? `${String(row.original.height_cm)} cm` : '—'
            }`
          : `Min: ${formatNumberID(Number(row.original.min_weight_kg ?? 0), 3, 'kg')} • Maks: ${formatNumberID(
              Number(row.original.max_weight_kg ?? 0),
              3,
              'kg'
            )}`,
    },
    {
      accessorKey: 'recorded_by_name',
      header: 'Petugas Pencatat',
      cell: ({ row }) => String(row.original.recorded_by_name ?? '—'),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Penimbangan & Pemantauan Pertumbuhan"
        description="Memisahkan secara tegas hasil penimbangan individu (Ruminansia/Indukan) dari hasil sampling kelompok (Batch Unggas/Penggemukan). Mendukung pencatatan offline."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Operasional' },
          { label: 'Penimbangan' },
        ]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Scale className="h-4 w-4" />
              Catat Penimbangan Baru
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={filteredData}
            searchPlaceholder="Cari batch, kode individu, atau petugas..."
            toolbarRight={
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant={modeFilter === 'all' ? 'primary' : 'outline'}
                  onClick={() => setModeFilter('all')}
                >
                  Semua ({snapshot.weightRecords.length})
                </Button>
                <Button
                  size="sm"
                  variant={modeFilter === 'group_sampling' ? 'primary' : 'outline'}
                  onClick={() => setModeFilter('group_sampling')}
                >
                  Sampling Kelompok
                </Button>
                <Button
                  size="sm"
                  variant={modeFilter === 'individual' ? 'primary' : 'outline'}
                  onClick={() => setModeFilter('individual')}
                >
                  Bobot Individu
                </Button>
              </div>
            }
          />
        </CardContent>
      </Card>

      <DialogModal
        open={open}
        onOpenChange={setOpen}
        title="Input Data Penimbangan Ternak (Mendukung Offline)"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Mode Penimbangan" required>
              <NativeSelect
                value={form.measurement_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    measurement_mode: e.target.value as 'individual' | 'group_sampling',
                  })
                }
              >
                <option value="group_sampling">Sampling Kelompok / Batch</option>
                <option value="individual">Penimbangan Individu</option>
              </NativeSelect>
            </FormField>

            {form.measurement_mode === 'group_sampling' ? (
              <FormField label="Pilih Batch / Kelompok" required>
                <NativeSelect
                  value={form.group_id}
                  onChange={(e) => setForm({ ...form, group_id: e.target.value })}
                >
                  {snapshot.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} — {g.name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            ) : (
              <FormField label="Pilih Ternak Individu" required>
                <NativeSelect
                  value={form.animal_id}
                  onChange={(e) => setForm({ ...form, animal_id: e.target.value })}
                >
                  {snapshot.animals.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.animal_code} — {a.name ?? a.species_name}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            )}

            <FormField label="Tanggal Penimbangan" required>
              <Input
                type="date"
                required
                value={form.record_date}
                onChange={(e) => setForm({ ...form, record_date: e.target.value })}
              />
            </FormField>

            <FormField label="Umur Ternak Saat Ditimbang">
              <Input
                type="number"
                min={0}
                unit="hari"
                value={form.age_days}
                onChange={(e) => setForm({ ...form, age_days: e.target.value })}
              />
            </FormField>

            <FormField
              label={
                form.measurement_mode === 'individual' ? 'Bobot Badan' : 'Bobot Rata-rata Sampel'
              }
              required
            >
              <Input
                type="number"
                step="0.001"
                min="0.001"
                required
                unit="kg"
                placeholder="Contoh: 1.715 atau 456"
                value={form.weight_kg}
                onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
              />
            </FormField>

            {form.measurement_mode === 'group_sampling' ? (
              <>
                <FormField label="Jumlah Sampel Ditimbang" required>
                  <Input
                    type="number"
                    min={1}
                    unit="ekor"
                    required
                    value={form.sample_size}
                    onChange={(e) => setForm({ ...form, sample_size: e.target.value })}
                  />
                </FormField>
                <FormField label="Bobot Minimum Sampel">
                  <Input
                    type="number"
                    step="0.001"
                    unit="kg"
                    value={form.min_weight_kg}
                    onChange={(e) => setForm({ ...form, min_weight_kg: e.target.value })}
                  />
                </FormField>
                <FormField label="Bobot Maksimum Sampel">
                  <Input
                    type="number"
                    step="0.001"
                    unit="kg"
                    value={form.max_weight_kg}
                    onChange={(e) => setForm({ ...form, max_weight_kg: e.target.value })}
                  />
                </FormField>
              </>
            ) : (
              <>
                <FormField label="Body Condition Score (BCS 1,0–5,0)">
                  <Input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    placeholder="3.5"
                    value={form.body_condition_score}
                    onChange={(e) =>
                      setForm({ ...form, body_condition_score: e.target.value })
                    }
                  />
                </FormField>
                <FormField label="Tinggi Badan / Gumba (Opsional)">
                  <Input
                    type="number"
                    step="0.5"
                    unit="cm"
                    value={form.height_cm}
                    onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                  />
                </FormField>
              </>
            )}

            <FormField label="Metode Penimbangan">
              <Input
                value={form.weighing_method}
                onChange={(e) => setForm({ ...form, weighing_method: e.target.value })}
              />
            </FormField>

            <FormField label="Nama Petugas Pencatat" required>
              <Input
                required
                value={form.recorded_by_name}
                onChange={(e) => setForm({ ...form, recorded_by_name: e.target.value })}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Penimbangan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
