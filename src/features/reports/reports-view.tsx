'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  type ExportReportConfig,
} from '@/lib/exports/report-exporter';
import { calculateHPP, type HppCostLine } from '@/lib/calculations/finance-hpp';
import {
  formatCurrencyIDR,
  formatDateID,
  formatNumberID,
  todayISODate,
} from '@/lib/utils/format';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FormField, Input, NativeSelect } from '@/components/ui/form-fields';
import { DataTable, type FarmColumnDef } from '@/components/tables/data-table';

export type ReportTypeKey =
  | 'population'
  | 'mortality'
  | 'growth'
  | 'feed'
  | 'health'
  | 'vaccination'
  | 'reproduction'
  | 'egg_production'
  | 'milk_production'
  | 'production'
  | 'inventory'
  | 'finance'
  | 'hpp'
  | 'sales';

const REPORT_TYPES: Array<{ key: ReportTypeKey; title: string }> = [
  { key: 'population', title: '1. Laporan Populasi Ternak' },
  { key: 'mortality', title: '2. Laporan Kematian (Mortalitas)' },
  { key: 'growth', title: '3. Laporan Pertumbuhan & Penimbangan' },
  { key: 'feed', title: '4. Laporan Penggunaan Pakan' },
  { key: 'health', title: '5. Laporan Kesehatan & Pengobatan' },
  { key: 'vaccination', title: '6. Laporan Vaksinasi' },
  { key: 'reproduction', title: '7. Laporan Reproduksi' },
  { key: 'egg_production', title: '8. Laporan Produksi Telur' },
  { key: 'milk_production', title: '9. Laporan Produksi Susu' },
  { key: 'production', title: '10. Laporan Produksi Kelompok' },
  { key: 'inventory', title: '11. Laporan Persediaan & WAC' },
  { key: 'finance', title: '12. Laporan Biaya Operasional & Keuangan' },
  { key: 'hpp', title: '13. Laporan Harga Pokok Produksi (HPP)' },
  { key: 'sales', title: '14. Laporan Penjualan' },
];

export function ReportsCenterView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const searchParams = useSearchParams();
  const rawUrlType = searchParams.get('type') as ReportTypeKey | null;
  const urlType: ReportTypeKey =
    rawUrlType && REPORT_TYPES.some((rt) => rt.key === rawUrlType) ? rawUrlType : 'population';

  const [typeOverride, setTypeOverride] = React.useState<{
    baseUrlType: ReportTypeKey;
    value: ReportTypeKey;
  } | null>(null);
  const reportType =
    typeOverride && typeOverride.baseUrlType === urlType ? typeOverride.value : urlType;
  const setReportType = (next: ReportTypeKey) =>
    setTypeOverride({ baseUrlType: urlType, value: next });
  const [dateFrom, setDateFrom] = React.useState('2026-06-01');
  const [dateTo, setDateTo] = React.useState(todayISODate());
  const [livestockGroup, setLivestockGroup] = React.useState('all');
  const [housingId, setHousingId] = React.useState('all');
  const [groupId, setGroupId] = React.useState('all');
  const [animalId, setAnimalId] = React.useState('all');

  const groupMap = React.useMemo(
    () => new Map(snapshot.groups.map((g) => [g.id, g])),
    [snapshot.groups]
  );
  const animalMap = React.useMemo(
    () => new Map(snapshot.animals.map((a) => [a.id, a])),
    [snapshot.animals]
  );
  const catMap = React.useMemo(
    () => new Map(snapshot.financialCategories.map((c) => [String(c.id), c])),
    [snapshot.financialCategories]
  );

  const reportPayload = React.useMemo<ExportReportConfig>(() => {
    const inPeriod = (d: unknown) => {
      const s = String(d ?? '');
      return !s || (s >= dateFrom && s <= dateTo);
    };

    const matchesFilter = (rec: { group_id?: unknown; animal_id?: unknown; housing_unit_id?: unknown }) => {
      const g = rec.group_id ? groupMap.get(String(rec.group_id)) : undefined;
      const a = rec.animal_id ? animalMap.get(String(rec.animal_id)) : undefined;

      if (groupId !== 'all' && String(rec.group_id ?? '') !== groupId) return false;
      if (animalId !== 'all' && String(rec.animal_id ?? '') !== animalId) return false;
      if (housingId !== 'all') {
        const recHousing =
          String(rec.housing_unit_id ?? '') || g?.housing_unit_id || a?.housing_unit_id || '';
        if (recHousing !== housingId) return false;
      }
      if (livestockGroup !== 'all') {
        const grpType = g?.livestock_group ?? a?.livestock_group;
        if (grpType && grpType !== livestockGroup) return false;
      }
      return true;
    };

    const filterSummary = [
      `Kelompok: ${livestockGroup === 'all' ? 'Semua' : livestockGroup}`,
      `Kandang: ${
        housingId === 'all'
          ? 'Semua'
          : snapshot.housingUnits.find((h) => h.id === housingId)?.code ?? housingId
      }`,
      `Batch: ${groupId === 'all' ? 'Semua' : groupMap.get(groupId)?.code ?? groupId}`,
      `Individu: ${animalId === 'all' ? 'Semua' : animalMap.get(animalId)?.animal_code ?? animalId}`,
    ].join(' | ');

    const periodLabel = `${formatDateID(dateFrom)} – ${formatDateID(dateTo)}`;
    const reportTitle = REPORT_TYPES.find((r) => r.key === reportType)?.title ?? 'Laporan';
    const filenameBase = `FarmTrack_${reportType}_${dateFrom}_${dateTo}`;

    switch (reportType) {
      case 'population': {
        const rows = [
          ...snapshot.groups
            .filter((g) => matchesFilter({ group_id: g.id, housing_unit_id: g.housing_unit_id }))
            .map((g) => ({
              kode: g.code,
              nama: g.name,
              komoditas: g.species_name ?? '-',
              tipe: 'Batch / Kelompok',
              kandang: g.housing_name ?? '-',
              awal: g.initial_population,
              akhir: g.current_population,
              satuan: 'ekor',
            })),
          ...snapshot.animals
            .filter((a) => !a.group_id && matchesFilter({ animal_id: a.id, housing_unit_id: a.housing_unit_id }))
            .map((a) => ({
              kode: a.animal_code,
              nama: a.name ?? a.ear_tag ?? a.animal_code,
              komoditas: a.species_name ?? '-',
              tipe: 'Individu',
              kandang: a.housing_name ?? '-',
              awal: 1,
              akhir: a.status === 'active' ? 1 : 0,
              satuan: 'ekor',
            })),
        ];
        const totalAkhir = rows.reduce((acc, r) => acc + Number(r.akhir), 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [
            { label: 'Total Baris Data', value: `${rows.length} entitas` },
            { label: 'Total Populasi Aktif', value: formatNumberID(totalAkhir, 0, 'ekor') },
          ],
          columns: [
            { key: 'kode', header: 'Kode / ID' },
            { key: 'nama', header: 'Nama Batch / Ternak' },
            { key: 'komoditas', header: 'Spesies' },
            { key: 'tipe', header: 'Pencatatan' },
            { key: 'kandang', header: 'Kandang' },
            { key: 'awal', header: 'Populasi Awal' },
            { key: 'akhir', header: 'Populasi Aktif' },
            { key: 'satuan', header: 'Satuan' },
          ],
          rows,
          totalsRow: { kode: 'TOTAL POPULASI', akhir: totalAkhir, satuan: 'ekor' },
          filenameBase,
        };
      }

      case 'mortality': {
        const events = snapshot.populationEvents.filter(
          (e) =>
            (e.event_type === 'mortality' || e.event_type === 'cull') &&
            inPeriod(e.event_date) &&
            matchesFilter(e)
        );
        const rows = events.map((e) => ({
          tanggal: formatDateID(String(e.event_date)),
          target: e.group_id
            ? groupMap.get(String(e.group_id))?.code ?? '-'
            : animalMap.get(String(e.animal_id))?.animal_code ?? '-',
          jenis: e.event_type === 'mortality' ? 'Kematian' : 'Afkir',
          jumlah: Number(e.quantity ?? 0),
          satuan: 'ekor',
          bobotKg: e.total_weight_kg ? Number(e.total_weight_kg) : null,
          penyebab: String(e.cause_or_reason ?? '-'),
        }));
        const tot = rows.reduce((acc, r) => acc + r.jumlah, 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Deplesi (Kematian & Afkir)', value: `${tot} ekor` }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'jenis', header: 'Jenis Deplesi' },
            { key: 'jumlah', header: 'Jumlah' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'bobotKg', header: 'Bobot Tercatat (kg)' },
            { key: 'penyebab', header: 'Penyebab' },
          ],
          rows,
          totalsRow: { tanggal: 'TOTAL DEPLESI', jumlah: tot, satuan: 'ekor' },
          filenameBase,
        };
      }

      case 'growth': {
        const recs = snapshot.weightRecords.filter(
          (w) => inPeriod(w.record_date) && matchesFilter(w)
        );
        const rows = recs.map((w) => ({
          tanggal: formatDateID(String(w.record_date)),
          target: w.group_id
            ? groupMap.get(String(w.group_id))?.code ?? '-'
            : animalMap.get(String(w.animal_id))?.animal_code ?? '-',
          mode: w.measurement_mode === 'individual' ? 'Individu' : 'Sampling Kelompok',
          sampel: Number(w.sample_size ?? 1),
          bobotKg: Number(w.weight_kg),
          satuan: 'kg',
          bcs: w.body_condition_score ? Number(w.body_condition_score) : null,
          petugas: String(w.recorded_by_name ?? '-'),
        }));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Jumlah Catatan Penimbangan', value: `${rows.length} catatan` }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'mode', header: 'Metode' },
            { key: 'sampel', header: 'Sampel (ekor)' },
            { key: 'bobotKg', header: 'Bobot Rata-rata / Individu' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'bcs', header: 'BCS' },
            { key: 'petugas', header: 'Petugas' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'feed': {
        const recs = snapshot.feedRecords.filter((f) => inPeriod(f.feed_date) && matchesFilter(f));
        const rows = recs.map((f) => ({
          tanggal: formatDateID(String(f.feed_date)),
          target: f.group_id
            ? groupMap.get(String(f.group_id))?.code ?? '-'
            : animalMap.get(String(f.animal_id))?.animal_code ?? '-',
          pakan: String(f.feed_name),
          diberikan: Number(f.quantity_offered_kg),
          konsumsi: Number(f.quantity_consumed_kg),
          satuan: 'kg',
          airLiter: f.water_consumed_liters ? Number(f.water_consumed_liters) : null,
          biaya: formatCurrencyIDR(Number(f.total_cost)),
        }));
        const totKg = Number(
          recs.reduce((acc, f) => acc + Number(f.quantity_consumed_kg ?? 0), 0).toFixed(2)
        );
        const totCost = recs.reduce((acc, f) => acc + Number(f.total_cost ?? 0), 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [
            { label: 'Total Konsumsi Pakan', value: formatNumberID(totKg, 2, 'kg') },
            { label: 'Total Nilai Pakan', value: formatCurrencyIDR(totCost) },
          ],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'pakan', header: 'Nama Pakan' },
            { key: 'diberikan', header: 'Diberikan' },
            { key: 'konsumsi', header: 'Konsumsi Aktual' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'airLiter', header: 'Air Minum (L)' },
            { key: 'biaya', header: 'Total Biaya' },
          ],
          rows,
          totalsRow: {
            tanggal: 'TOTAL KONSUMSI',
            konsumsi: totKg,
            satuan: 'kg',
            biaya: formatCurrencyIDR(totCost),
          },
          filenameBase,
        };
      }

      case 'health': {
        const recs = snapshot.healthRecords.filter(
          (h) => inPeriod(h.checkup_date) && matchesFilter(h)
        );
        const rows = recs.map((h) => ({
          tanggal: formatDateID(String(h.checkup_date)),
          target: h.group_id
            ? groupMap.get(String(h.group_id))?.code ?? '-'
            : animalMap.get(String(h.animal_id))?.animal_code ?? '-',
          terdampak: Number(h.affected_count ?? 1),
          satuan: 'ekor',
          gejala: String(h.symptoms),
          diagnosis: String(h.tentative_diagnosis ?? 'Observasi'),
          status: String(h.recovery_status),
          pemeriksa: String(h.examiner_name),
        }));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Jumlah Pemeriksaan Kesehatan', value: `${rows.length} kasus` }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'terdampak', header: 'Terdampak' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'gejala', header: 'Gejala' },
            { key: 'diagnosis', header: 'Diagnosis' },
            { key: 'status', header: 'Pemulihan' },
            { key: 'pemeriksa', header: 'Pemeriksa' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'vaccination': {
        const recs = snapshot.vaccinationRecords.filter(
          (v) => inPeriod(v.vaccination_date) && matchesFilter(v)
        );
        const rows = recs.map((v) => ({
          tanggal: formatDateID(String(v.vaccination_date)),
          target: v.group_id
            ? groupMap.get(String(v.group_id))?.code ?? '-'
            : animalMap.get(String(v.animal_id))?.animal_code ?? '-',
          vaksin: String(v.vaccine_name),
          penyakit: String(v.disease_target),
          jumlah: Number(v.vaccinated_count),
          satuan: 'ekor',
          jadwalBerikut: formatDateID(v.next_schedule_date as string | null),
          petugas: String(v.administered_by),
        }));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Pelaksanaan Vaksinasi', value: `${rows.length} kegiatan` }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'vaksin', header: 'Vaksin' },
            { key: 'penyakit', header: 'Penyakit Target' },
            { key: 'jumlah', header: 'Divaksin' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'jadwalBerikut', header: 'Booster Berikutnya' },
            { key: 'petugas', header: 'Vaksinator' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'reproduction': {
        const recs = snapshot.reproductionRecords.filter(
          (r) =>
            inPeriod(r.mating_date) &&
            matchesFilter({ animal_id: r.female_animal_id })
        );
        const rows = recs.map((r) => ({
          tanggalKawin: formatDateID(String(r.mating_date)),
          induk: animalMap.get(String(r.female_animal_id))?.animal_code ?? '-',
          metode: r.mating_method === 'artificial_insemination' ? 'Inseminasi Buatan' : 'Alami',
          pejantanStraw: String(r.sire_straw_or_code ?? 'Internal'),
          perkiraanLahir: formatDateID(r.expected_birth_date as string | null),
          status: String(r.status),
        }));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Catatan Reproduksi', value: `${rows.length} siklus` }],
          columns: [
            { key: 'tanggalKawin', header: 'Tgl Kawin / IB' },
            { key: 'induk', header: 'Induk Betina' },
            { key: 'metode', header: 'Metode' },
            { key: 'pejantanStraw', header: 'Pejantan / Straw' },
            { key: 'perkiraanLahir', header: 'Perkiraan Lahir' },
            { key: 'status', header: 'Status' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'egg_production': {
        const recs = snapshot.productionRecords.filter(
          (p) => p.production_category === 'eggs' && inPeriod(p.record_date) && matchesFilter(p)
        );
        const rows = recs.map((p) => ({
          tanggal: formatDateID(String(p.record_date)),
          flock: groupMap.get(String(p.group_id))?.code ?? '-',
          populasiHidup: Number(p.live_hen_population ?? 0),
          totalTelur: Number(p.eggs_total ?? 0),
          layakJual: Number(p.marketable_quantity ?? 0),
          retakAfkir:
            Number(p.eggs_cracked ?? 0) +
            Number(p.eggs_abnormal ?? 0) +
            Number(p.eggs_culled ?? 0),
          satuan: 'butir',
          beratKg: p.eggs_weight_kg ? Number(p.eggs_weight_kg) : null,
        }));
        const tot = rows.reduce((acc, r) => acc + r.totalTelur, 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Produksi Telur', value: formatNumberID(tot, 0, 'butir') }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'flock', header: 'Batch / Flock' },
            { key: 'populasiHidup', header: 'Populasi Hidup (ekor)' },
            { key: 'totalTelur', header: 'Total Telur' },
            { key: 'layakJual', header: 'Normal Layak Jual' },
            { key: 'retakAfkir', header: 'Retak/Abnormal/Afkir' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'beratKg', header: 'Berat (kg)' },
          ],
          rows,
          totalsRow: { tanggal: 'TOTAL TELUR', totalTelur: tot, satuan: 'butir' },
          filenameBase,
        };
      }

      case 'milk_production': {
        const recs = snapshot.productionRecords.filter(
          (p) => p.production_category === 'milk' && inPeriod(p.record_date) && matchesFilter(p)
        );
        const rows = recs.map((p) => ({
          tanggal: formatDateID(String(p.record_date)),
          ternak: animalMap.get(String(p.animal_id))?.animal_code ?? '-',
          pagi: Number(p.milk_morning_liters ?? 0),
          siang: Number(p.milk_noon_liters ?? 0),
          sore: Number(p.milk_evening_liters ?? 0),
          total: Number(p.total_quantity ?? 0),
          layakJual: Number(p.marketable_quantity ?? 0),
          satuan: 'liter',
          kualitas: String(p.milk_quality_grade ?? '-'),
        }));
        const tot = Number(rows.reduce((acc, r) => acc + r.total, 0).toFixed(2));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Produksi Susu', value: formatNumberID(tot, 2, 'liter') }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'ternak', header: 'ID Ternak' },
            { key: 'pagi', header: 'Pagi' },
            { key: 'siang', header: 'Siang' },
            { key: 'sore', header: 'Sore' },
            { key: 'total', header: 'Total Susu' },
            { key: 'layakJual', header: 'Layak Jual' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'kualitas', header: 'Kualitas' },
          ],
          rows,
          totalsRow: { tanggal: 'TOTAL SUSU', total: tot, satuan: 'liter' },
          filenameBase,
        };
      }

      case 'production': {
        const recs = snapshot.productionRecords.filter(
          (p) => inPeriod(p.record_date) && matchesFilter(p)
        );
        const rows = recs.map((p) => ({
          tanggal: formatDateID(String(p.record_date)),
          kategori: String(p.production_category),
          target: p.group_id
            ? groupMap.get(String(p.group_id))?.code ?? '-'
            : animalMap.get(String(p.animal_id))?.animal_code ?? '-',
          total: Number(p.total_quantity ?? 0),
          layakJual: Number(p.marketable_quantity ?? 0),
          satuan: String(p.output_unit),
        }));
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [
            {
              label: 'Catatan Penting',
              value: 'Satuan butir telur dan liter susu dipisahkan (tidak dijumlahkan lintas satuan)',
            },
          ],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'kategori', header: 'Kategori Produksi' },
            { key: 'target', header: 'Batch / Individu' },
            { key: 'total', header: 'Kuantitas Total' },
            { key: 'layakJual', header: 'Kuantitas Layak Jual' },
            { key: 'satuan', header: 'Satuan' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'inventory': {
        const rows = snapshot.inventoryItems.map((i) => ({
          kode: String(i.code),
          nama: String(i.name),
          kategori: String(i.item_category),
          stok: Number(i.current_stock ?? 0),
          minStok: Number(i.min_stock ?? 0),
          satuan: String(i.unit),
          wac: formatCurrencyIDR(Number(i.weighted_avg_cost ?? 0)),
          nilaiAset: formatCurrencyIDR(
            Number(i.current_stock ?? 0) * Number(i.weighted_avg_cost ?? 0)
          ),
        }));
        const totalVal = snapshot.inventoryItems.reduce(
          (acc, i) => acc + Number(i.current_stock ?? 0) * Number(i.weighted_avg_cost ?? 0),
          0
        );
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Nilai Persediaan (WAC)', value: formatCurrencyIDR(totalVal) }],
          columns: [
            { key: 'kode', header: 'Kode' },
            { key: 'nama', header: 'Nama Barang' },
            { key: 'kategori', header: 'Kategori' },
            { key: 'stok', header: 'Saldo Aktual' },
            { key: 'minStok', header: 'Batas Minimum' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'wac', header: 'WAC / Satuan' },
            { key: 'nilaiAset', header: 'Nilai Aset' },
          ],
          rows,
          totalsRow: { kode: 'TOTAL NILAI ASET', nilaiAset: formatCurrencyIDR(totalVal) },
          filenameBase,
        };
      }

      case 'finance': {
        const recs = snapshot.financialTransactions.filter((t) => inPeriod(t.transaction_date));
        const rows = recs.map((t) => ({
          tanggal: formatDateID(String(t.transaction_date)),
          kode: String(t.transaction_code),
          jenis: t.flow_type === 'income' ? 'Pemasukan' : 'Pengeluaran',
          kategori: String(catMap.get(String(t.category_id))?.name ?? '-'),
          nominal: Number(t.amount ?? 0),
          satuan: 'IDR',
          deskripsi: String(t.description),
        }));
        const inc = recs
          .filter((t) => t.flow_type === 'income')
          .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
        const exp = recs
          .filter((t) => t.flow_type === 'expense')
          .reduce((acc, t) => acc + Number(t.amount ?? 0), 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [
            { label: 'Total Pemasukan', value: formatCurrencyIDR(inc) },
            { label: 'Total Pengeluaran Kas', value: formatCurrencyIDR(exp) },
          ],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'kode', header: 'Kode Transaksi' },
            { key: 'jenis', header: 'Arus' },
            { key: 'kategori', header: 'Kategori' },
            { key: 'nominal', header: 'Nominal' },
            { key: 'satuan', header: 'Mata Uang' },
            { key: 'deskripsi', header: 'Deskripsi' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'hpp': {
        const rows = snapshot.groups
          .filter((g) => matchesFilter({ group_id: g.id, housing_unit_id: g.housing_unit_id }))
          .map((g) => {
            const sp = snapshot.species.find((s) => s.id === g.species_id);
            const allocs: HppCostLine[] = snapshot.costAllocations
              .filter((ca) => ca.group_id === g.id)
              .map((ca) => ({
                id: String(ca.id),
                sourceType: ca.source_type as HppCostLine['sourceType'],
                amount: Number(ca.allocated_amount ?? 0),
                costBehavior: (ca.cost_behavior as 'fixed' | 'variable') ?? 'variable',
                costTraceability: (ca.cost_traceability as 'direct' | 'indirect') ?? 'direct',
              }));

            if (allocs.length === 0) {
              for (const f of snapshot.feedRecords.filter((fr) => fr.group_id === g.id)) {
                allocs.push({
                  id: String(f.id),
                  sourceType: 'inventory_usage',
                  amount: Number(f.total_cost ?? 0),
                  costBehavior: 'variable',
                  costTraceability: 'direct',
                });
              }
            }

            const isEgg = Boolean(sp?.supports_egg_production);
            const unit = isEgg ? 'butir' : 'kg';
            const outputQty = isEgg
              ? snapshot.productionRecords
                  .filter((p) => p.group_id === g.id && p.production_category === 'eggs')
                  .reduce((acc, p) => acc + Number(p.marketable_quantity ?? 0), 0)
              : (() => {
                  const lw = snapshot.weightRecords
                    .filter((w) => w.group_id === g.id)
                    .sort((a, b) => String(b.record_date).localeCompare(String(a.record_date)))[0];
                  return lw ? Number((g.current_population * Number(lw.weight_kg)).toFixed(2)) : 0;
                })();

            const calc = calculateHPP({
              costLines: allocs,
              outputs: [{ marketableQuantity: outputQty, unit }],
              requireSeedCost: !isEgg,
              requireFeedOrUsageCost: true,
            });

            return {
              batch: `${g.code} — ${g.name}`,
              biayaTeralokasi: formatCurrencyIDR(calc.value.totalAllocatedCost),
              outputLayakJual: outputQty,
              satuanOutput: unit,
              hppPerSatuan:
                calc.value.hppPerUnit !== null
                  ? `${formatCurrencyIDR(calc.value.hppPerUnit)}/${unit}`
                  : 'Belum Lengkap',
              statusData: calc.isComplete ? 'Lengkap' : 'Sementara',
            };
          });

        if (
          (livestockGroup === 'all' || livestockGroup === 'ruminant') &&
          groupId === 'all' &&
          animalId === 'all'
        ) {
          const milkRecords = snapshot.productionRecords.filter(
            (p) => p.production_category === 'milk' && inPeriod(p.record_date)
          );
          if (milkRecords.length > 0) {
            const marketableLiters = Number(
              milkRecords
                .reduce((acc, m) => acc + Number(m.marketable_quantity ?? 0), 0)
                .toFixed(2)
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
            const milkCalc = calculateHPP({
              costLines: dairyFeedCosts,
              outputs: [{ marketableQuantity: marketableLiters, unit: 'liter' }],
              requireSeedCost: false,
              requireFeedOrUsageCost: true,
            });
            rows.push({
              batch: 'Unit Pemerahan Susu Ruminansia Laktasi',
              biayaTeralokasi: formatCurrencyIDR(milkCalc.value.totalAllocatedCost),
              outputLayakJual: marketableLiters,
              satuanOutput: 'liter',
              hppPerSatuan:
                milkCalc.value.hppPerUnit !== null
                  ? `${formatCurrencyIDR(milkCalc.value.hppPerUnit)}/liter`
                  : 'Belum Lengkap',
              statusData: milkCalc.isComplete ? 'Lengkap' : 'Sementara',
            });
          }
        }

        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [
            { label: 'Unit HPP Dianalisis', value: `${rows.length} Unit (Satuan Terpisah)` },
            {
              label: 'Prinsip Perhitungan',
              value: 'WAC Persediaan tanpa hitung ganda pembelian stok & pemisahan tegas satuan output',
            },
          ],
          columns: [
            { key: 'batch', header: 'Batch / Unit Produksi' },
            { key: 'biayaTeralokasi', header: 'Total Biaya Produksi' },
            { key: 'outputLayakJual', header: 'Output Layak Jual' },
            { key: 'satuanOutput', header: 'Satuan Output' },
            { key: 'hppPerSatuan', header: 'HPP per Satuan' },
            { key: 'statusData', header: 'Kelengkapan' },
          ],
          rows,
          filenameBase,
        };
      }

      case 'sales': {
        const recs = snapshot.salesRecords.filter((s) => inPeriod(s.sale_date));
        const rows = recs.map((s) => ({
          tanggal: formatDateID(String(s.sale_date)),
          produk: String(s.product_type),
          pembeli: String(s.buyer_name),
          kuantitas: Number(s.quantity),
          satuan: String(s.unit),
          hargaSatuan: formatCurrencyIDR(Number(s.unit_price)),
          totalPenjualan: Number(s.total_price),
        }));
        const tot = rows.reduce((acc, r) => acc + r.totalPenjualan, 0);
        return {
          farmName: snapshot.farm.name,
          reportTitle,
          periodLabel,
          filterSummary,
          summaryMetrics: [{ label: 'Total Nilai Penjualan', value: formatCurrencyIDR(tot) }],
          columns: [
            { key: 'tanggal', header: 'Tanggal' },
            { key: 'produk', header: 'Jenis Produk' },
            { key: 'pembeli', header: 'Pembeli' },
            { key: 'kuantitas', header: 'Kuantitas' },
            { key: 'satuan', header: 'Satuan' },
            { key: 'hargaSatuan', header: 'Harga / Satuan' },
            { key: 'totalPenjualan', header: 'Total (IDR)' },
          ],
          rows,
          totalsRow: { tanggal: 'TOTAL PENJUALAN', totalPenjualan: tot },
          filenameBase,
        };
      }
    }
  }, [
    reportType,
    dateFrom,
    dateTo,
    livestockGroup,
    housingId,
    groupId,
    animalId,
    snapshot,
    groupMap,
    animalMap,
    catMap,
  ]);

  const dynamicColumns = React.useMemo<
    FarmColumnDef<Record<string, string | number | null | undefined>>[]
  >(() => {
    return reportPayload.columns.map((c) => ({
      accessorKey: c.key,
      header: c.header,
      cell: ({ row }) => {
        const val = row.original[c.key];
        return val === null || val === undefined ? '—' : String(val);
      },
    }));
  }, [reportPayload.columns]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Laporan & Ekspor Data Multi-Format"
        description="Hasilkan dan ekspor 14 jenis laporan operasional & keuangan ke Excel (.xlsx), PDF (.pdf), atau CSV (.csv) sesuai parameter filter di layar."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Laporan' }]}
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => exportToCSV(reportPayload)}
              id="btn-export-csv"
            >
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => exportToPDF(reportPayload)}
              id="btn-export-pdf"
            >
              <FileText className="h-4 w-4" />
              Ekspor PDF
            </Button>
            <Button
              size="sm"
              onClick={() => exportToExcel(reportPayload)}
              id="btn-export-excel"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Ekspor Excel (.xlsx)
            </Button>
          </>
        }
      />

      {/* Parameter Filter Laporan (Bagian 17) */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <FormField label="Jenis Laporan (14 Laporan)">
            <NativeSelect
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportTypeKey)}
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.key} value={rt.key}>
                  {rt.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField label="Periode Mulai">
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </FormField>

          <FormField label="Periode Selesai">
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </FormField>

          <FormField label="Kelompok Ternak">
            <NativeSelect
              value={livestockGroup}
              onChange={(e) => setLivestockGroup(e.target.value)}
            >
              <option value="all">Semua Kelompok</option>
              <option value="avian">Unggas</option>
              <option value="ruminant">Ruminansia</option>
              <option value="monogastric">Monogastrik</option>
            </NativeSelect>
          </FormField>

          <FormField label="Kandang">
            <NativeSelect value={housingId} onChange={(e) => setHousingId(e.target.value)}>
              <option value="all">Semua Kandang</option>
              {snapshot.housingUnits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </NativeSelect>
          </FormField>

          <FormField label="Batch / Individu">
            <NativeSelect
              value={groupId !== 'all' ? `grp:${groupId}` : animalId !== 'all' ? `ani:${animalId}` : 'all'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'all') {
                  setGroupId('all');
                  setAnimalId('all');
                } else if (v.startsWith('grp:')) {
                  setGroupId(v.slice(4));
                  setAnimalId('all');
                } else if (v.startsWith('ani:')) {
                  setAnimalId(v.slice(4));
                  setGroupId('all');
                }
              }}
            >
              <option value="all">Semua Batch &amp; Individu</option>
              <optgroup label="Batch / Kelompok">
                {snapshot.groups.map((g) => (
                  <option key={g.id} value={`grp:${g.id}`}>
                    {g.code} — {g.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Ternak Individu">
                {snapshot.animals.map((a) => (
                  <option key={a.id} value={`ani:${a.id}`}>
                    {a.animal_code} — {a.name ?? a.species_name}
                  </option>
                ))}
              </optgroup>
            </NativeSelect>
          </FormField>
        </CardContent>
      </Card>

      {/* Header Metadata Laporan Pratinjau */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>{reportPayload.reportTitle}</CardTitle>
              <CardDescription>
                Peternakan: <strong>{reportPayload.farmName}</strong> &bull; Periode:{' '}
                <strong>{reportPayload.periodLabel}</strong> &bull; Filter: {reportPayload.filterSummary}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-3 pt-2 sm:pt-0">
              {reportPayload.summaryMetrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs"
                >
                  <span className="text-emerald-900">{m.label}: </span>
                  <strong className="text-primary">{m.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={dynamicColumns}
            data={reportPayload.rows}
            searchPlaceholder="Filter cepat hasil laporan..."
          />
        </CardContent>
      </Card>
    </div>
  );
}
