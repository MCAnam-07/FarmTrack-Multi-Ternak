'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Bird, Beef, Rabbit } from 'lucide-react';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import { formatDateID, formatNumberID } from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

interface UnifiedLivestockRow {
  id: string;
  code: string;
  name: string;
  livestockGroup: 'avian' | 'ruminant' | 'monogastric';
  speciesName: string;
  breedName: string;
  trackingType: 'Batch / Kelompok' | 'Individu';
  populationCount: number;
  housingName: string;
  entryDate: string;
  status: string;
  detailHref: string;
}

export function AllLivestockView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const [groupFilter, setGroupFilter] = React.useState<'all' | 'avian' | 'ruminant' | 'monogastric'>(
    'all'
  );

  const avianPop = snapshot.groups
    .filter((g) => g.livestock_group === 'avian' && g.status === 'active')
    .reduce((acc, g) => acc + g.current_population, 0);

  const ruminantPop =
    snapshot.animals.filter(
      (a) => a.livestock_group === 'ruminant' && a.status === 'active' && !a.group_id
    ).length +
    snapshot.groups
      .filter((g) => g.livestock_group === 'ruminant' && g.status === 'active')
      .reduce((acc, g) => acc + g.current_population, 0);

  const monogastricPop =
    snapshot.animals.filter(
      (a) => a.livestock_group === 'monogastric' && a.status === 'active' && !a.group_id
    ).length +
    snapshot.groups
      .filter((g) => g.livestock_group === 'monogastric' && g.status === 'active')
      .reduce((acc, g) => acc + g.current_population, 0);

  const unifiedRows = React.useMemo<UnifiedLivestockRow[]>(() => {
    const groupRows: UnifiedLivestockRow[] = snapshot.groups.map((g) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      livestockGroup: g.livestock_group ?? 'avian',
      speciesName: g.species_name ?? '-',
      breedName: g.breed_name ?? '-',
      trackingType: 'Batch / Kelompok',
      populationCount: g.current_population,
      housingName: g.housing_name ?? 'Belum ditempatkan',
      entryDate: g.entry_date,
      status: g.status,
      detailHref:
        g.livestock_group === 'avian'
          ? `/poultry/${g.id}`
          : g.livestock_group === 'monogastric'
            ? '/monogastrics'
            : '/ruminants',
    }));

    const individualRows: UnifiedLivestockRow[] = snapshot.animals.map((a) => ({
      id: a.id,
      code: a.animal_code,
      name: a.name ? `${a.name} (${a.ear_tag ?? 'Tanpa Ear Tag'})` : a.ear_tag ?? a.animal_code,
      livestockGroup: a.livestock_group ?? 'ruminant',
      speciesName: a.species_name ?? '-',
      breedName: a.breed_name ?? '-',
      trackingType: 'Individu',
      populationCount: a.status === 'active' ? 1 : 0,
      housingName: a.housing_name ?? 'Belum ditempatkan',
      entryDate: a.entry_date,
      status: a.status,
      detailHref:
        a.livestock_group === 'ruminant'
          ? `/ruminants/${a.id}`
          : `/monogastrics/${a.id}`,
    }));

    const all = [...groupRows, ...individualRows];
    return groupFilter === 'all' ? all : all.filter((r) => r.livestockGroup === groupFilter);
  }, [snapshot.groups, snapshot.animals, groupFilter]);

  const columns: FarmColumnDef<UnifiedLivestockRow>[] = [
    {
      accessorKey: 'code',
      header: 'Kode / ID',
      cell: ({ row }) => (
        <Link
          href={row.original.detailHref}
          className="font-mono text-xs font-bold text-primary hover:underline"
        >
          {row.original.code}
        </Link>
      ),
    },
    {
      accessorKey: 'name',
      header: 'Nama Batch / Individu',
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-xs text-slate-500">
            {row.original.speciesName} &bull; {row.original.breedName}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'livestockGroup',
      header: 'Kelompok',
      cell: ({ row }) => (
        <Badge variant={row.original.livestockGroup}>
          {row.original.livestockGroup === 'avian'
            ? 'Unggas'
            : row.original.livestockGroup === 'ruminant'
              ? 'Ruminansia'
              : 'Monogastrik'}
        </Badge>
      ),
    },
    { accessorKey: 'trackingType', header: 'Metode Pencatatan' },
    {
      accessorKey: 'populationCount',
      header: 'Populasi Aktif',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatNumberID(row.original.populationCount, 0, 'ekor')}
        </span>
      ),
    },
    { accessorKey: 'housingName', header: 'Kandang' },
    {
      accessorKey: 'entryDate',
      header: 'Tanggal Masuk',
      cell: ({ row }) => formatDateID(row.original.entryDate),
    },
    {
      id: 'actions',
      header: 'Detail',
      cell: ({ row }) => (
        <Button asChild variant="outline" size="sm">
          <Link href={row.original.detailHref}>
            Profil <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Semua Data Ternak Terintegrasi"
        description="Direktori terpadu seluruh populasi Unggas (berbasis batch), Ruminansia (berbasis individu), dan Monogastrik Non-Unggas."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Data Ternak' }]}
      />

      {/* 3 Commodity Module Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="border-amber-200/80">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Bird className="h-4 w-4 text-amber-700" />
                Modul Unggas (Avian)
              </CardTitle>
              <Badge variant="avian">Batch</Badge>
            </div>
            <CardDescription>Broiler, Layer, Ayam Kampung, Itik, Bebek, Puyuh</CardDescription>
          </CardHeader>
          <CardContent className="flex items-end justify-between pt-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberID(avianPop, 0, 'ekor')}
              </p>
              <p className="text-xs text-slate-500">Populasi aktif saat ini</p>
            </div>
            <Button asChild size="sm" variant="subtle">
              <Link href="/poultry">Buka Modul &rarr;</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-emerald-200/80">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Beef className="h-4 w-4 text-primary" />
                Modul Ruminansia
              </CardTitle>
              <Badge variant="ruminant">Individu</Badge>
            </div>
            <CardDescription>Sapi Potong, Sapi Perah, Kambing, Domba, Kerbau</CardDescription>
          </CardHeader>
          <CardContent className="flex items-end justify-between pt-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberID(ruminantPop, 0, 'ekor')}
              </p>
              <p className="text-xs text-slate-500">Individu aktif tercatat</p>
            </div>
            <Button asChild size="sm" variant="subtle">
              <Link href="/ruminants">Buka Modul &rarr;</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-teal-200/80">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Rabbit className="h-4 w-4 text-teal-700" />
                Monogastrik Non-Unggas
              </CardTitle>
              <Badge variant="monogastric">Hybrid</Badge>
            </div>
            <CardDescription>Babi, Kelinci &amp; Komoditas Monogastrik Lain</CardDescription>
          </CardHeader>
          <CardContent className="flex items-end justify-between pt-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumberID(monogastricPop, 0, 'ekor')}
              </p>
              <p className="text-xs text-slate-500">Indukan, pejantan &amp; kelompok</p>
            </div>
            <Button asChild size="sm" variant="subtle">
              <Link href="/monogastrics">Buka Modul &rarr;</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <DataTable
            columns={columns}
            data={unifiedRows}
            searchPlaceholder="Cari kode batch, ear tag, nama ternak, atau kandang..."
            toolbarRight={
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'Semua'],
                    ['avian', 'Unggas'],
                    ['ruminant', 'Ruminansia'],
                    ['monogastric', 'Monogastrik'],
                  ] as const
                ).map(([val, label]) => (
                  <Button
                    key={val}
                    type="button"
                    size="sm"
                    variant={groupFilter === val ? 'primary' : 'outline'}
                    onClick={() => setGroupFilter(val)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
