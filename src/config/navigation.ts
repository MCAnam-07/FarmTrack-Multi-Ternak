import type { UserRoleCode } from '@/types/domain';

export interface NavSubItem {
  title: string;
  href: string;
  description?: string;
}

export interface NavGroupItem {
  id: string;
  title: string;
  href: string;
  icon:
    | 'LayoutDashboard'
    | 'Building2'
    | 'Layers'
    | 'ClipboardList'
    | 'Package'
    | 'Wallet'
    | 'CalendarClock'
    | 'FileSpreadsheet'
    | 'Users'
    | 'ShieldCheck'
    | 'SlidersHorizontal'
    | 'Warehouse'
    | 'RefreshCw'
    | 'History';
  section: 'main' | 'settings';
  allowedRoles?: UserRoleCode[];
  children?: NavSubItem[];
}

/**
 * Struktur Navigasi Utama sesuai Bagian 5 Master Prompt:
 * 8 Menu Utama + 6 Menu Pengaturan, semuanya memiliki rute nyata yang berfungsi.
 */
export const NAVIGATION_ITEMS: NavGroupItem[] = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    href: '/dashboard',
    icon: 'LayoutDashboard',
    section: 'main',
  },
  {
    id: 'farms',
    title: 'Peternakan',
    href: '/farms',
    icon: 'Building2',
    section: 'main',
    children: [
      { title: 'Profil Peternakan', href: '/farms' },
      { title: 'Lokasi Peternakan', href: '/farms/locations' },
      { title: 'Kandang dan Unit Pemeliharaan', href: '/farms/housing' },
    ],
  },
  {
    id: 'livestock',
    title: 'Data Ternak',
    href: '/livestock',
    icon: 'Layers',
    section: 'main',
    children: [
      { title: 'Semua Ternak', href: '/livestock' },
      { title: 'Unggas', href: '/poultry' },
      { title: 'Ruminansia', href: '/ruminants' },
      { title: 'Monogastrik', href: '/monogastrics' },
    ],
  },
  {
    id: 'operations',
    title: 'Operasional',
    href: '/livestock/population',
    icon: 'ClipboardList',
    section: 'main',
    children: [
      { title: 'Pencatatan Populasi', href: '/livestock/population' },
      { title: 'Penimbangan', href: '/livestock/weighing' },
      { title: 'Manajemen Pakan', href: '/feed' },
      { title: 'Kesehatan', href: '/health' },
      { title: 'Reproduksi', href: '/reproduction' },
      { title: 'Produksi', href: '/production' },
    ],
  },
  {
    id: 'inventory',
    title: 'Persediaan',
    href: '/inventory',
    icon: 'Package',
    section: 'main',
    children: [
      { title: 'Bahan Pakan', href: '/inventory?category=feed' },
      { title: 'Obat dan Vaksin', href: '/inventory?category=medicine' },
      { title: 'Perlengkapan', href: '/inventory?category=equipment' },
      { title: 'Mutasi Stok', href: '/inventory/mutations' },
    ],
  },
  {
    id: 'finance',
    title: 'Keuangan',
    href: '/finance',
    icon: 'Wallet',
    section: 'main',
    children: [
      { title: 'Pemasukan', href: '/finance?tab=income' },
      { title: 'Pengeluaran', href: '/finance?tab=expense' },
      { title: 'Biaya Produksi', href: '/finance?tab=allocations' },
      { title: 'Harga Pokok Produksi', href: '/finance/hpp' },
    ],
  },
  {
    id: 'reminders',
    title: 'Jadwal dan Pengingat',
    href: '/reminders',
    icon: 'CalendarClock',
    section: 'main',
    children: [
      { title: 'Kalender Kegiatan', href: '/reminders' },
      { title: 'Jadwal Vaksinasi', href: '/reminders?category=vaccination' },
      { title: 'Pemeriksaan', href: '/reminders?category=health_checkup' },
      { title: 'Jadwal Reproduksi', href: '/reminders?category=reproduction' },
      { title: 'Pengingat Lainnya', href: '/reminders?category=other' },
    ],
  },
  {
    id: 'reports',
    title: 'Laporan',
    href: '/reports',
    icon: 'FileSpreadsheet',
    section: 'main',
    children: [
      { title: 'Laporan Populasi', href: '/reports?type=population' },
      { title: 'Laporan Pertumbuhan', href: '/reports?type=growth' },
      { title: 'Laporan Pakan', href: '/reports?type=feed' },
      { title: 'Laporan Kesehatan', href: '/reports?type=health' },
      { title: 'Laporan Produksi', href: '/reports?type=production' },
      { title: 'Laporan Reproduksi', href: '/reports?type=reproduction' },
      { title: 'Laporan Keuangan', href: '/reports?type=finance' },
    ],
  },
  // PENGATURAN
  {
    id: 'settings-users',
    title: 'Manajemen Pengguna',
    href: '/settings/users',
    icon: 'Users',
    section: 'settings',
  },
  {
    id: 'settings-permissions',
    title: 'Hak Akses',
    href: '/settings/permissions',
    icon: 'ShieldCheck',
    section: 'settings',
  },
  {
    id: 'settings-preferences',
    title: 'Preferensi Aplikasi',
    href: '/settings/preferences',
    icon: 'SlidersHorizontal',
    section: 'settings',
  },
  {
    id: 'settings-farm',
    title: 'Pengaturan Peternakan',
    href: '/settings/farm',
    icon: 'Warehouse',
    section: 'settings',
  },
  {
    id: 'settings-sync',
    title: 'Database dan Sinkronisasi',
    href: '/settings/sync',
    icon: 'RefreshCw',
    section: 'settings',
  },
  {
    id: 'settings-audit',
    title: 'Riwayat Aktivitas',
    href: '/settings/audit-logs',
    icon: 'History',
    section: 'settings',
  },
];
