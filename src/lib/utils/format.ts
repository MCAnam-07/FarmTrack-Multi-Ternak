import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const DEFAULT_TIMEZONE = 'Asia/Makassar';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Format tanggal ke DD/MM/YYYY dalam zona waktu Asia/Makassar (default).
 * Menerima string YYYY-MM-DD, ISO UTC timestamp, atau Date.
 */
export function formatDateID(
  input: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  if (!input) return '—';

  // Untuk kolom DATE murni (YYYY-MM-DD), format langsung tanpa pergeseran hari UTC
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month, day] = input.split('-');
    return `${day}/${month}/${year}`;
  }

  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(date);
}

/**
 * Format timestamp UTC ke DD/MM/YYYY HH:mm (Asia/Makassar / WITA).
 */
export function formatDateTimeID(
  input: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';

  const parts = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(date);

  const tzLabel = timeZone === 'Asia/Makassar' ? 'WITA' : timeZone === 'Asia/Jakarta' ? 'WIB' : timeZone === 'Asia/Jayapura' ? 'WIT' : '';
  return tzLabel ? `${parts.replace(/\./g, ':')} ${tzLabel}` : parts.replace(/\./g, ':');
}

/**
 * Format mata uang Rupiah (IDR).
 * Nilai null/undefined dikembalikan sebagai '—' (bukan Rp 0 palsu).
 */
export function formatCurrencyIDR(
  amount: number | string | null | undefined,
  options?: { maximumFractionDigits?: number }
): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return '—';

  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: options?.maximumFractionDigits ?? 0,
  }).format(num);
}

/**
 * Format angka Indonesia (pemisah ribuan titik, desimal koma) dengan satuan opsional.
 * Nilai null/undefined dikembalikan sebagai '—' agar tidak menyembunyikan data kosong dengan angka 0.
 */
export function formatNumberID(
  value: number | string | null | undefined,
  decimals: number = 0,
  unit?: string
): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return '—';

  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(num);

  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Menghasilkan tanggal hari ini (YYYY-MM-DD) menurut zona waktu Asia/Makassar.
 */
export function todayISODate(timeZone: string = DEFAULT_TIMEZONE): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  });
  return formatter.format(new Date());
}

/**
 * Hitung selisih hari bulat antara dua tanggal YYYY-MM-DD atau ISO.
 */
export function diffDays(startDate: string | Date, endDate: string | Date): number {
  const toUtcMidnight = (val: string | Date): number => {
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [y, m, d] = val.split('-').map(Number);
      return Date.UTC(y, m - 1, d);
    }
    const dt = val instanceof Date ? val : new Date(val);
    return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
  };
  const msPerDay = 86_400_000;
  return Math.round((toUtcMidnight(endDate) - toUtcMidnight(startDate)) / msPerDay);
}
