'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeftRight, Package, Plus } from 'lucide-react';
import { useFarmSync } from '@/hooks/use-farm-sync';
import { hasPermission } from '@/lib/permissions/rbac';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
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

const ITEM_CATEGORY_LABELS: Record<string, string> = {
  raw_feed: 'Bahan Baku Pakan',
  finished_feed: 'Pakan Jadi',
  medicine: 'Obat Hewan',
  vaccine: 'Vaksin',
  vitamin: 'Vitamin & Elektrolit',
  equipment: 'Peralatan',
  barn_supplies: 'Perlengkapan Kandang',
};

const TX_TYPE_LABELS: Record<string, string> = {
  initial_stock: 'Stok Awal',
  in_purchase: 'Barang Masuk (Pembelian)',
  out_usage: 'Pemakaian Operasional',
  out_other: 'Barang Keluar Lainnya',
  transfer_mutation: 'Mutasi Lokasi',
  adjustment_plus: 'Penyesuaian Stok (+)',
  adjustment_minus: 'Penyesuaian Stok (-)',
};

export function InventoryListView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const searchParams = useSearchParams();
  const urlCategory = searchParams.get('category') ?? 'all';
  const { session, submitMutation } = useFarmSync();
  const canWriteMaster = hasPermission(session.activeRole, 'inventory.write');
  const canWriteOps = hasPermission(session.activeRole, 'ops.write');

  const [catOverride, setCatOverride] = React.useState<{
    baseUrlCategory: string;
    value: string;
  } | null>(null);
  const catFilter =
    catOverride && catOverride.baseUrlCategory === urlCategory ? catOverride.value : urlCategory;
  const setCatFilter = (next: string) =>
    setCatOverride({ baseUrlCategory: urlCategory, value: next });
  const [openItem, setOpenItem] = React.useState(false);
  const [openTx, setOpenTx] = React.useState(false);

  const [itemForm, setItemForm] = React.useState({
    code: '',
    name: '',
    item_category: 'raw_feed',
    unit: 'kg',
    min_stock: '100',
    initial_stock: '500',
    initial_unit_cost: '6000',
    nearest_expiry_date: '',
  });

  const [txForm, setTxForm] = React.useState({
    inventory_item_id: String(snapshot.inventoryItems[0]?.id ?? ''),
    transaction_date: todayISODate(),
    transaction_type: 'out_usage',
    quantity: '25',
    unit_cost: '0',
    allocate_to_group_id: '',
    target_output_type: 'live_weight_kg',
    notes: '',
  });

  const filteredItems =
    catFilter === 'feed'
      ? snapshot.inventoryItems.filter(
          (i) => i.item_category === 'raw_feed' || i.item_category === 'finished_feed'
        )
      : catFilter === 'medicine'
        ? snapshot.inventoryItems.filter((i) =>
            ['medicine', 'vaccine', 'vitamin'].includes(String(i.item_category))
          )
        : catFilter === 'equipment'
          ? snapshot.inventoryItems.filter((i) =>
              ['equipment', 'barn_supplies'].includes(String(i.item_category))
            )
          : snapshot.inventoryItems;

  const lowStockItems = snapshot.inventoryItems.filter(
    (i) => Number(i.current_stock) < Number(i.min_stock)
  );
  const totalValuation = snapshot.inventoryItems.reduce(
    (acc, i) => acc + Number(i.current_stock ?? 0) * Number(i.weighted_avg_cost ?? 0),
    0
  );

  async function submitNewItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'create_inventory_item',
      {
        ...itemForm,
        min_stock: Number(itemForm.min_stock),
        initial_stock: Number(itemForm.initial_stock),
        initial_unit_cost: Number(itemForm.initial_unit_cost),
      },
      { successMessage: 'Item persediaan baru & ledger stok awal berhasil dibuat.' }
    );
    if (res.ok) setOpenItem(false);
  }

  async function submitMutationTx(e: React.FormEvent) {
    e.preventDefault();
    const res = await submitMutation(
      'record_inventory_transaction',
      {
        ...txForm,
        quantity: Number(txForm.quantity),
        unit_cost: Number(txForm.unit_cost),
        allocate_to_group_id: txForm.allocate_to_group_id || null,
        target_output_type: txForm.allocate_to_group_id ? txForm.target_output_type : null,
      },
      { successMessage: 'Transaksi ledger stok berhasil dicatat & saldo diperbarui.' }
    );
    if (res.ok) setOpenTx(false);
  }

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    { accessorKey: 'code', header: 'Kode' },
    {
      accessorKey: 'name',
      header: 'Nama Barang Persediaan',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{String(row.original.name)}</p>
          <p className="text-xs text-slate-500">
            {ITEM_CATEGORY_LABELS[String(row.original.item_category)] ?? String(row.original.item_category)}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'current_stock',
      header: 'Saldo Stok Aktual',
      cell: ({ row }) => {
        const cur = Number(row.original.current_stock);
        const min = Number(row.original.min_stock);
        const unit = String(row.original.unit);
        const low = cur < min;
        return (
          <div className="tabular-nums">
            <span className={low ? 'font-bold text-danger' : 'font-semibold text-slate-900'}>
              {formatNumberID(cur, 2, unit)}
            </span>
            <p className="text-xs text-slate-500">Min: {formatNumberID(min, 0, unit)}</p>
          </div>
        );
      },
    },
    {
      accessorKey: 'weighted_avg_cost',
      header: 'Nilai WAC / Satuan',
      cell: ({ row }) =>
        `${formatCurrencyIDR(Number(row.original.weighted_avg_cost))}/${String(row.original.unit)}`,
    },
    {
      id: 'valuation',
      header: 'Total Nilai Aset',
      cell: ({ row }) =>
        formatCurrencyIDR(
          Number(row.original.current_stock ?? 0) * Number(row.original.weighted_avg_cost ?? 0)
        ),
    },
    {
      accessorKey: 'nearest_expiry_date',
      header: 'Kedaluwarsa',
      cell: ({ row }) => formatDateID(row.original.nearest_expiry_date as string | null),
    },
    {
      id: 'status',
      header: 'Status Stok',
      cell: ({ row }) => {
        const low = Number(row.original.current_stock) < Number(row.original.min_stock);
        return (
          <Badge variant={low ? 'danger' : 'success'}>
            {low ? 'Di Bawah Minimum' : 'Aman'}
          </Badge>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Persediaan & Gudang"
        description="Saldo stok aktual dihitung dari ledger transaksi persediaan menggunakan Weighted Average Cost (WAC) — dilarang mengubah angka stok tanpa riwayat transaksi."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Persediaan' }]}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/inventory/mutations">
                <ArrowLeftRight className="h-4 w-4" />
                Ledger Mutasi Stok ({snapshot.inventoryTransactions.length})
              </Link>
            </Button>
            {canWriteOps ? (
              <Button size="sm" variant="subtle" onClick={() => setOpenTx(true)}>
                <ArrowLeftRight className="h-4 w-4" />
                Catat Masuk / Pemakaian
              </Button>
            ) : null}
            {canWriteMaster ? (
              <Button size="sm" onClick={() => setOpenItem(true)}>
                <Plus className="h-4 w-4" />
                Item Persediaan Baru
              </Button>
            ) : null}
          </>
        }
      />

      {lowStockItems.length > 0 ? (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-xs text-red-950">
          <AlertTriangle className="h-5 w-5 shrink-0 text-danger" />
          <div>
            <p className="font-bold">
              Peringatan Stok Minimum ({lowStockItems.length} item perlu restock segera)
            </p>
            <p className="mt-0.5">
              {lowStockItems
                .map(
                  (i) =>
                    `${String(i.name)} (sisa ${String(i.current_stock)} ${String(i.unit)}, min ${String(i.min_stock)} ${String(i.unit)})`
                )
                .join(' • ')}
            </p>
          </div>
        </div>
      ) : null}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Total SKU Persediaan Aktif</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {snapshot.inventoryItems.length} Item
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Nilai Aset Persediaan (WAC)</p>
            <p className="mt-1 text-xl font-bold text-primary tabular-nums">
              {formatCurrencyIDR(totalValuation)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500">Item di Bawah Stok Minimum</p>
            <p className="mt-1 text-xl font-bold text-danger tabular-nums">
              {lowStockItems.length} Item
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={filteredItems}
            searchPlaceholder="Cari pakan, vaksin, obat, egg tray..."
            toolbarRight={
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['all', 'Semua'],
                  ['feed', 'Bahan & Pakan Jadi'],
                  ['medicine', 'Obat, Vaksin & Vitamin'],
                  ['equipment', 'Perlengkapan'],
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

      {/* Modal Tambah Item Baru */}
      <DialogModal open={openItem} onOpenChange={setOpenItem} title="Tambah Master Item Persediaan">
        <form onSubmit={submitNewItem} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Kode Barang" required>
            <Input
              required
              placeholder="INV-OBT-09"
              value={itemForm.code}
              onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })}
            />
          </FormField>
          <FormField label="Nama Barang" required>
            <Input
              required
              placeholder="Desinfektan BKC 1 Liter"
              value={itemForm.name}
              onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
            />
          </FormField>
          <FormField label="Kategori Persediaan" required>
            <NativeSelect
              value={itemForm.item_category}
              onChange={(e) => setItemForm({ ...itemForm, item_category: e.target.value })}
            >
              {Object.entries(ITEM_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="Satuan" required>
            <Input
              required
              placeholder="kg / botol / vial / sak"
              value={itemForm.unit}
              onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
            />
          </FormField>
          <FormField label="Batas Stok Minimum" required>
            <Input
              type="number"
              min={0}
              required
              value={itemForm.min_stock}
              onChange={(e) => setItemForm({ ...itemForm, min_stock: e.target.value })}
            />
          </FormField>
          <FormField label="Saldo Stok Awal">
            <Input
              type="number"
              min={0}
              value={itemForm.initial_stock}
              onChange={(e) => setItemForm({ ...itemForm, initial_stock: e.target.value })}
            />
          </FormField>
          <FormField label="Harga Perolehan Awal / Satuan">
            <Input
              type="number"
              min={0}
              unit="IDR"
              value={itemForm.initial_unit_cost}
              onChange={(e) => setItemForm({ ...itemForm, initial_unit_cost: e.target.value })}
            />
          </FormField>
          <FormField label="Tanggal Kedaluwarsa Terdekat">
            <Input
              type="date"
              value={itemForm.nearest_expiry_date}
              onChange={(e) =>
                setItemForm({ ...itemForm, nearest_expiry_date: e.target.value })
              }
            />
          </FormField>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenItem(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan Item</Button>
          </div>
        </form>
      </DialogModal>

      {/* Modal Mutasi Stok */}
      <DialogModal
        open={openTx}
        onOpenChange={setOpenTx}
        title="Catat Transaksi Ledger Pergerakan Stok"
        description="Barang masuk memperbarui Weighted Average Cost (WAC); pemakaian keluar menggunakan nilai WAC berjalan."
      >
        <form onSubmit={submitMutationTx} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label="Item Persediaan" required className="sm:col-span-2">
            <NativeSelect
              value={txForm.inventory_item_id}
              onChange={(e) => setTxForm({ ...txForm, inventory_item_id: e.target.value })}
            >
              {snapshot.inventoryItems.map((i) => (
                <option key={String(i.id)} value={String(i.id)}>
                  {String(i.code)} — {String(i.name)} (Stok: {String(i.current_stock)} {String(i.unit)} @ WAC{' '}
                  {formatCurrencyIDR(Number(i.weighted_avg_cost))})
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField label="Jenis Transaksi" required>
            <NativeSelect
              value={txForm.transaction_type}
              onChange={(e) => setTxForm({ ...txForm, transaction_type: e.target.value })}
            >
              {Object.entries(TX_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField label="Tanggal Transaksi" required>
            <Input
              type="date"
              required
              value={txForm.transaction_date}
              onChange={(e) => setTxForm({ ...txForm, transaction_date: e.target.value })}
            />
          </FormField>

          <FormField label="Jumlah" required>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={txForm.quantity}
              onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })}
            />
          </FormField>

          {['initial_stock', 'in_purchase', 'adjustment_plus'].includes(txForm.transaction_type) ? (
            <FormField label="Harga Beli per Satuan" required>
              <Input
                type="number"
                min={0}
                unit="IDR"
                required
                value={txForm.unit_cost}
                onChange={(e) => setTxForm({ ...txForm, unit_cost: e.target.value })}
              />
            </FormField>
          ) : (
            <FormField label="Alokasikan Biaya Pemakaian ke Batch HPP (Opsional)">
              <NativeSelect
                value={txForm.allocate_to_group_id}
                onChange={(e) => setTxForm({ ...txForm, allocate_to_group_id: e.target.value })}
              >
                <option value="">— Tanpa Alokasi Batch —</option>
                {snapshot.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} — {g.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          <FormField label="Catatan / Referensi Transaksi" required className="sm:col-span-2">
            <Input
              required
              placeholder="Contoh: Penerimaan DO #882 atau pemakaian kandang broiler"
              value={txForm.notes}
              onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
            />
          </FormField>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpenTx(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan ke Ledger Stok</Button>
          </div>
        </form>
      </DialogModal>
    </div>
  );
}

export function InventoryMutationsLedgerView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const itemMap = new Map(snapshot.inventoryItems.map((i) => [String(i.id), i]));

  const columns: FarmColumnDef<Record<string, unknown>>[] = [
    {
      accessorKey: 'transaction_date',
      header: 'Tanggal',
      cell: ({ row }) => formatDateID(String(row.original.transaction_date)),
    },
    {
      id: 'item',
      header: 'Item Persediaan',
      cell: ({ row }) => {
        const it = itemMap.get(String(row.original.inventory_item_id));
        return it ? `${String(it.code)} — ${String(it.name)}` : '—';
      },
    },
    {
      accessorKey: 'transaction_type',
      header: 'Jenis Mutasi',
      cell: ({ row }) => {
        const signed = Number(row.original.signed_quantity ?? 0);
        return (
          <Badge variant={signed >= 0 ? 'success' : 'warning'}>
            {TX_TYPE_LABELS[String(row.original.transaction_type)] ??
              String(row.original.transaction_type)}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'signed_quantity',
      header: 'Mutasi Qty',
      cell: ({ row }) => {
        const it = itemMap.get(String(row.original.inventory_item_id));
        const unit = it ? String(it.unit) : '';
        const val = Number(row.original.signed_quantity);
        return (
          <span className={`font-semibold tabular-nums ${val < 0 ? 'text-amber-800' : 'text-emerald-800'}`}>
            {val > 0 ? '+' : ''}
            {formatNumberID(val, 2, unit)}
          </span>
        );
      },
    },
    {
      accessorKey: 'balance_after',
      header: 'Saldo Setelah',
      cell: ({ row }) => {
        const it = itemMap.get(String(row.original.inventory_item_id));
        return formatNumberID(Number(row.original.balance_after), 2, it ? String(it.unit) : '');
      },
    },
    {
      accessorKey: 'wac_after',
      header: 'WAC Setelah',
      cell: ({ row }) => formatCurrencyIDR(Number(row.original.wac_after)),
    },
    {
      accessorKey: 'total_cost',
      header: 'Nilai Transaksi',
      cell: ({ row }) => formatCurrencyIDR(Number(row.original.total_cost)),
    },
    { accessorKey: 'notes', header: 'Keterangan' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ledger Riwayat Pergerakan & Mutasi Stok"
        description="Jejak audit lengkap setiap barang masuk, pemakaian operasional, mutasi, dan penyesuaian beserta perubahan saldo dan Weighted Average Cost (WAC)."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Persediaan', href: '/inventory' },
          { label: 'Mutasi Stok' },
        ]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/inventory">
              <Package className="h-4 w-4" />
              Kembali ke Daftar Stok
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Buku Besar (Ledger) Transaksi Persediaan</CardTitle>
          <CardDescription>
            Setiap baris mutasi bersifat terverifikasi dan menjadi sumber perhitungan biaya bahan pada HPP.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={snapshot.inventoryTransactions} />
        </CardContent>
      </Card>
    </div>
  );
}
