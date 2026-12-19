'use client';

import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateTimeID } from '@/lib/utils/format';

export interface ExportReportConfig {
  farmName: string;
  reportTitle: string;
  periodLabel: string;
  filterSummary: string;
  summaryMetrics: Array<{ label: string; value: string }>;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, string | number | null | undefined>>;
  totalsRow?: Record<string, string | number | undefined>;
  filenameBase: string;
}

export function exportToExcel(config: ExportReportConfig): void {
  const createdAt = formatDateTimeID(new Date());

  const sheetRows: Array<Array<string | number>> = [
    ['FARMTRACK MULTI-TERNAK — LAPORAN OPERASIONAL PETERNAKAN'],
    ['Nama Peternakan', config.farmName],
    ['Jenis Laporan', config.reportTitle],
    ['Periode', config.periodLabel],
    ['Tanggal Dibuat', createdAt],
    ['Parameter Filter', config.filterSummary],
    [],
    ['RINGKASAN INDIKATOR'],
    ...config.summaryMetrics.map((m) => [m.label, m.value]),
    [],
    config.columns.map((c) => c.header),
    ...config.rows.map((r) =>
      config.columns.map((c) => {
        const val = r[c.key];
        return val === null || val === undefined ? '—' : val;
      })
    ),
  ];

  if (config.totalsRow) {
    sheetRows.push(
      config.columns.map((c, idx) => {
        if (idx === 0 && !config.totalsRow?.[c.key]) return 'TOTAL';
        return config.totalsRow?.[c.key] ?? '';
      })
    );
  }

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = config.columns.map(() => ({ wch: 22 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
  XLSX.writeFile(wb, `${config.filenameBase}.xlsx`);
}

export function exportToCSV(config: ExportReportConfig): void {
  const createdAt = formatDateTimeID(new Date());
  const escapeCsv = (val: unknown): string => {
    const str = val === null || val === undefined ? '—' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    `Nama Peternakan,${escapeCsv(config.farmName)}`,
    `Jenis Laporan,${escapeCsv(config.reportTitle)}`,
    `Periode,${escapeCsv(config.periodLabel)}`,
    `Tanggal Dibuat,${escapeCsv(createdAt)}`,
    `Parameter Filter,${escapeCsv(config.filterSummary)}`,
    '',
    ...config.summaryMetrics.map((m) => `${escapeCsv(m.label)},${escapeCsv(m.value)}`),
    '',
    config.columns.map((c) => escapeCsv(c.header)).join(','),
    ...config.rows.map((r) =>
      config.columns.map((c) => escapeCsv(r[c.key])).join(',')
    ),
  ];

  if (config.totalsRow) {
    lines.push(
      config.columns
        .map((c, idx) =>
          escapeCsv(idx === 0 && !config.totalsRow?.[c.key] ? 'TOTAL' : config.totalsRow?.[c.key] ?? '')
        )
        .join(',')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${config.filenameBase}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToPDF(config: ExportReportConfig): void {
  const createdAt = formatDateTimeID(new Date());
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(14);
  doc.setTextColor(22, 101, 52); // Forest Green #166534
  doc.text(`FarmTrack Multi-Ternak — ${config.reportTitle}`, 14, 15);

  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(`Peternakan: ${config.farmName}`, 14, 22);
  doc.text(`Periode: ${config.periodLabel}   |   Tanggal Dibuat: ${createdAt}`, 14, 27);
  doc.text(`Filter: ${config.filterSummary}`, 14, 32);

  const summaryText = config.summaryMetrics.map((m) => `${m.label}: ${m.value}`).join('   •   ');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(summaryText, 14, 38, { maxWidth: 268 });

  const bodyRows = config.rows.map((r) =>
    config.columns.map((c) => {
      const val = r[c.key];
      return val === null || val === undefined ? '—' : String(val);
    })
  );

  if (config.totalsRow) {
    bodyRows.push(
      config.columns.map((c, idx) =>
        idx === 0 && !config.totalsRow?.[c.key] ? 'TOTAL' : String(config.totalsRow?.[c.key] ?? '')
      )
    );
  }

  autoTable(doc, {
    startY: 44,
    head: [config.columns.map((c) => c.header)],
    body: bodyRows,
    headStyles: { fillColor: [22, 101, 52], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${config.filenameBase}.pdf`);
}
