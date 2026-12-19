'use client';

import * as React from 'react';
import {
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState,
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Input, NativeSelect } from '@/components/ui/form-fields';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/utils/format';

export const farmTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns,
  sortFns,
});

export type FarmColumnDef<TData extends RowData> = ColumnDef<typeof farmTableFeatures, TData, unknown>;

interface DataTableProps<TData extends RowData> {
  columns: FarmColumnDef<TData>[];
  data: TData[];
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  toolbarRight?: React.ReactNode;
  initialPageSize?: number;
  tableId?: string;
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  searchPlaceholder = 'Cari data...',
  emptyTitle = 'Belum ada data tercatat',
  emptyDescription = 'Tambahkan catatan baru untuk mulai memantau data operasional peternakan.',
  emptyActionLabel,
  onEmptyAction,
  toolbarRight,
  initialPageSize = 10,
  tableId,
}: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = React.useState('');
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: initialPageSize,
  });

  const table = useTable({
    features: farmTableFeatures,
    columns,
    data,
    state: {
      globalFilter,
      sorting,
      pagination,
    },
    onGlobalFilterChange: (updater) => {
      setGlobalFilter(updater);
      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
  });

  const rows = table.getRowModel().rows;
  const totalFiltered = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(table.getPageCount(), 1);

  return (
    <div className="space-y-3.5" id={tableId}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={globalFilter ?? ''}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-9 h-9 text-xs sm:text-sm"
          />
        </div>
        {toolbarRight ? <div className="flex flex-wrap items-center gap-2">{toolbarRight}</div> : null}
      </div>

      {data.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-slate-200 bg-slate-50/90">
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className={cn(
                            'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap',
                            canSort && 'cursor-pointer select-none hover:text-slate-900'
                          )}
                          onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                        >
                          {header.isPlaceholder ? null : (
                            <div className="inline-flex items-center gap-1.5">
                              <table.FlexRender header={header} />
                              {canSort ? (
                                sorted === 'asc' ? (
                                  <ArrowUp className="h-3.5 w-3.5 text-primary" />
                                ) : sorted === 'desc' ? (
                                  <ArrowDown className="h-3.5 w-3.5 text-primary" />
                                ) : (
                                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                                )
                              ) : null}
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      Tidak ditemukan hasil yang cocok untuk kata kunci &ldquo;{globalFilter}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-emerald-50/35"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="px-4 py-3 text-sm text-slate-800 align-middle"
                        >
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span>
                Menampilkan{' '}
                <strong className="font-semibold text-slate-900">
                  {totalFiltered === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1}
                </strong>
                –
                <strong className="font-semibold text-slate-900">
                  {Math.min((pagination.pageIndex + 1) * pagination.pageSize, totalFiltered)}
                </strong>{' '}
                dari <strong className="font-semibold text-slate-900">{totalFiltered}</strong> data
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Baris:</span>
                <NativeSelect
                  aria-label="Jumlah baris per halaman"
                  value={String(pagination.pageSize)}
                  onChange={(e) =>
                    setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })
                  }
                  className="h-7 w-16 px-2 py-0.5 text-xs"
                >
                  <option value="10">10</option>
                  <option value="20">20</option>
                  <option value="50">50</option>
                </NativeSelect>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="px-2 font-medium text-slate-700 tabular-nums">
                  {pagination.pageIndex + 1} / {pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
