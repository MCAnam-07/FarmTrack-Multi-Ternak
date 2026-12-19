'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { CalendarClock, CheckCircle2, Edit3, Plus } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { formatDateID, todayISODate } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect, Textarea } from '@/components/ui/form-fields';
import { DialogModal } from '@/components/ui/dialog';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

const CATEGORY_LABELS: Record<string, string> = {
  vaccination: 'Jadwal Vaksinasi',
  health_checkup: 'Pemeriksaan Kesehatan',
  reproduction: 'Jadwal Reproduksi',
  feeding: 'Pakan & Formulasi',
  weighing: 'Penimbangan Rutin',
  harvest: 'Panen / Penjualan',
  inventory: 'Restock Persediaan',
  other: 'Pengingat Lainnya',
};

export function RemindersCalendarView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const searchParams = useSearchParams();
  const { session, submitMutation } = useFarmSync();
  const canWrite = hasPermission(session.activeRole, 'ops.write');
  const urlCategory = searchParams.get('category') ?? 'all';
  const [catOverride, setCatOverride] = React.useState<{
    baseUrlCategory: string;
    value: string;
  } | null>(null);
  const catFilter =
    catOverride && catOverride.baseUrlCategory === urlCategory ? catOverride.value : urlCategory;
  const setCatFilter = (next: string) =>
    setCatOverride({ baseUrlCategory: urlCategory, value: next });
  const [openCreate, setOpenCreate] = React.useState(false);
  const [editTask, setEditTask] = React.useState<Record<string, unknown> | null>(null);

  const [form, setForm] = React.useState({
    task_category: 'vaccination',
    title: '',
    description: '',
    due_date: todayISODate(),
    priority: 'high',
    group_id: '',
    animal_id: '',
  });

  const [editForm, setEditForm] = React.useState({
    title: '',
    priority: 'medium',
    status: 'pending',
    base_version: 1,
  });

  const filteredTasks =
    catFilter === 'all'
      ? snapshot.tasks
      : catFilter === 'other'
        ? snapshot.tasks.filter(
            (t) =>
              !['vaccination', 'health_checkup', 'reproduction'].includes(String(t.task_category))
          )
        : snapshot.tasks.filter((t) => String(t.task_category) === catFilter);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_task',
      {
        ...form,
        group_id: form.group_id || null,
        animal_id: form.animal_id || null,
      },
      { successMessage: 'Jadwal kegiatan berhasil ditambahkan.' }
    );
    if (res.ok) setOpenCreate(false);
  }

  async function handleVersionedEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTask) return;
    const res = await submitMutation(
      'update_task_versioned',
      {
        id: editTask.id,
        title: editForm.title,
        priority: editForm.priority,
        status: editForm.status,
        base_version: editForm.base_version,
      },
      {
        operationType: 'update',
        entityId: String(editTask.id),
        baseVersion: editForm.base_version,
        successMessage: 'Jadwal kegiatan diperbarui dengan pemeriksaan versi.',
      }
    );
    if (res.ok) setEditTask(null);
  }

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'due_date',
      header: 'Jatuh Tempo',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatDateID(String(row.original.due_date))}
        </span>
      ),
    },
    {
      accessorKey: 'task_category',
      header: 'Kategori',
      cell: ({ row }) => (
        <Badge variant="info">
          {CATEGORY_LABELS[String(row.original.task_category)] ?? String(row.original.task_category)}
        </Badge>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Judul Kegiatan & Rincian',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{String(row.original.title)}</p>
          {row.original.description ? (
            <p className="text-xs text-slate-500">{String(row.original.description)}</p>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: 'priority',
      header: 'Prioritas',
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.priority === 'urgent'
              ? 'danger'
              : row.original.priority === 'high'
                ? 'warning'
                : 'neutral'
          }
        >
          {String(row.original.priority).toUpperCase()}
        </Badge>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status (Versi)',
      cell: ({ row }) => (
        <Badge variant={row.original.status === 'completed' ? 'success' : 'neutral'}>
          {row.original.status === 'completed' ? 'Selesai' : 'Menunggu'} (v{String(row.original.version ?? 1)})
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Tindakan',
      cell: ({ row }) =>
        canWrite ? (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void submitMutation('toggle_task_status', {
                  id: row.original.id,
                  status: row.original.status === 'completed' ? 'pending' : 'completed',
                })
              }
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {row.original.status === 'completed' ? 'Buka' : 'Selesai'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditTask(row.original);
                setEditForm({
                  title: String(row.original.title),
                  priority: String(row.original.priority),
                  status: String(row.original.status),
                  base_version: Number(row.original.version ?? 1),
                });
              }}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Ubah
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kalender Kegiatan, Jadwal & Pengingat"
        description="Agenda terpusat jadwal vaksinasi, pemeriksaan ulang kesehatan, pemasangan kotak sarang/PKB reproduksi, penimbangan, serta restock persediaan."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Jadwal dan Pengingat' }]}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setOpenCreate(true)}>
              <Plus className="h-4 w-4" />
              Tambah Jadwal / Pengingat
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            Daftar Jadwal Operasional Peternakan
          </CardTitle>
          <CardDescription>
            Mendukung pembuatan &amp; pembaruan saat offline dengan pelacakan versi (`version`) anti-penimpaan diam-diam.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={filteredTasks}
            searchPlaceholder="Cari judul pengingat, vaksinasi, pemeriksaan..."
            toolbarRight={
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['all', 'Semua Kegiatan'],
                  ['vaccination', 'Vaksinasi'],
                  ['health_checkup', 'Pemeriksaan'],
                  ['reproduction', 'Reproduksi'],
                  ['other', 'Pengingat Lainnya'],
                ].map(([val, label]) => (
                  <Button
                    key={val}
                    size="sm"
                    variant={catFilter === val ? 'primary' : 'outline'}
                    onClick={() => setCatFilter(val)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            }
          />
        </CardContent>
      </Card>

      {/* Modal Tambah Jadwal */}
      <DialogModal open={openCreate} onOpenChange={setOpenCreate} title="Tambah Jadwal / Pengingat Baru (Mendukung Offline)">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Kategori Kegiatan" required>
            <NativeSelect
              value={form.task_category}
              onChange={(e) => setForm({ ...form, task_category: e.target.value })}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Tanggal Jatuh Tempo" required>
            <Input
              type="date"
              required
              value={form.due_date}
              onChange={(e) => setForm({ ...form, due_date: e.target.value })}
            />
          </FormField>
          <FormField label="Judul Kegiatan" required className="sm:col-span-2">
            <Input
              required
              placeholder="Contoh: Booster Vaksin ND / Pemeriksaan Kebuntingan Sapi"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </FormField>
          <FormField label="Tingkat Prioritas">
            <NativeSelect
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="low">Rendah</option>
              <option value="medium">Sedang</option>
              <option value="high">Tinggi</option>
              <option value="urgent">Mendesak (Urgent)</option>
            </NativeSelect>
          </FormField>
          <FormField label="Terkait Batch (Opsional)">
            <NativeSelect
              value={form.group_id}
              onChange={(e) => setForm({ ...form, group_id: e.target.value, animal_id: '' })}
            >
              <option value="">— Tanpa Batch —</option>
              {snapshot.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {g.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Rincian Kegiatan" className="sm:col-span-2">
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Jadwal</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Edit Ber-versi */}
      <DialogModal
        open={Boolean(editTask)}
        onOpenChange={(v) => !v && setEditTask(null)}
        title="Ubah Jadwal Kegiatan (Pelacakan Versi Konflik)"
        description={`Versi dasar saat dibuka: v${editForm.base_version}. Jika versi di server berubah lebih dulu, sistem akan mencatat konflik tanpa menimpa diam-diam.`}
      >
        <form onSubmit={handleVersionedEdit} className="space-y-3.5">
          <FormField label="Judul Kegiatan" required>
            <Input
              required
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Prioritas">
              <NativeSelect
                value={editForm.priority}
                onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
              >
                <option value="low">Rendah</option>
                <option value="medium">Sedang</option>
                <option value="high">Tinggi</option>
                <option value="urgent">Urgent</option>
              </NativeSelect>
            </FormField>
            <FormField label="Status">
              <NativeSelect
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              >
                <option value="pending">Menunggu</option>
                <option value="completed">Selesai</option>
              </NativeSelect>
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditTask(null)}>
              Batal
            </Button>
            <Button type="submit">Simpan Perubahan</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}
