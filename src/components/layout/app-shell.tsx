'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  Database,
  FileSpreadsheet,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
  Users,
  Wallet,
  Warehouse,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { NAVIGATION_ITEMS, type NavGroupItem } from '@/config/navigation';
import type { SessionContext, UserRoleCode } from '@/types/domain';
import { cn } from '@/lib/utils/format';
import { Badge } from '@/components/ui/badge';

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function getOnlineServerSnapshot() {
  return true;
}

const ICON_MAP = {
  LayoutDashboard,
  Building2,
  Layers,
  ClipboardList,
  Package,
  Wallet,
  CalendarClock,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  SlidersHorizontal,
  Warehouse,
  RefreshCw,
  History,
} as const;

const ROLE_LABELS: Record<UserRoleCode, string> = {
  owner: 'Owner',
  administrator: 'Administrator',
  manager: 'Manager',
  operator: 'Operator Kandang',
  technical_staff: 'Tenaga Teknis',
  viewer: 'Viewer (Baca Saja)',
};

export interface NotificationPreview {
  id: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
}

export function AppShell({
  session,
  notifications = [],
  pendingSyncCount = 0,
  conflictCount = 0,
  isSyncing = false,
  onTriggerSync,
  children,
}: {
  session: SessionContext;
  notifications?: NotificationPreview[];
  pendingSyncCount?: number;
  conflictCount?: number;
  isSyncing?: boolean;
  onTriggerSync?: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot
  );
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [quickSearch, setQuickSearch] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({
    farms: true,
    livestock: true,
    operations: true,
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const flatSearchTargets = React.useMemo(() => {
    const items: Array<{ label: string; href: string; group: string }> = [];
    for (const nav of NAVIGATION_ITEMS) {
      items.push({ label: nav.title, href: nav.href, group: nav.section === 'main' ? 'Menu Utama' : 'Pengaturan' });
      if (nav.children) {
        for (const sub of nav.children) {
          items.push({ label: sub.title, href: sub.href, group: nav.title });
        }
      }
    }
    return items;
  }, []);

  const filteredSearchTargets = React.useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return [];
    return flatSearchTargets.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    );
  }, [quickSearch, flatSearchTargets]);

  async function handleSwitchFarm(farmId: string) {
    try {
      const res = await fetch('/api/auth/switch-farm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ farmId }),
      });
      if (!res.ok) throw new Error('Gagal mengganti peternakan aktif');
      toast.success('Peternakan aktif diperbarui');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    }
  }

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch {
      toast.error('Gagal keluar sesi');
    }
  }

  function isGroupActive(item: NavGroupItem): boolean {
    const baseHref = item.href.split('?')[0];
    if (pathname === baseHref || pathname.startsWith(`${baseHref}/`)) return true;
    if (item.children) {
      return item.children.some((c) => {
        const subBase = c.href.split('?')[0];
        return pathname === subBase || pathname.startsWith(`${subBase}/`);
      });
    }
    return false;
  }

  function renderSidebarContent() {
    const mainItems = NAVIGATION_ITEMS.filter((i) => i.section === 'main');
    const settingsItems = NAVIGATION_ITEMS.filter((i) => i.section === 'settings');

    return (
      <div className="flex h-full flex-col bg-white border-r border-slate-200">
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
              <Sprout className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                FarmTrack
              </span>
              <span className="block text-[11px] font-medium text-emerald-700">
                Multi-Ternak Terpadu
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Scroll Area */}
        <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <div>
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Menu Utama
            </p>
            <ul className="space-y-1">
              {mainItems.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isGroupActive(item);
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const isExpanded = expandedGroups[item.id] ?? active;

                return (
                  <li key={item.id}>
                    {hasChildren ? (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((prev) => ({
                              ...prev,
                              [item.id]: !isExpanded,
                            }))
                          }
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer',
                            active
                              ? 'bg-emerald-50 text-primary'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className={cn('h-4 w-4', active ? 'text-primary' : 'text-slate-500')} />
                            {item.title}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-4 w-4 text-slate-400 transition-transform',
                              isExpanded && 'rotate-180'
                            )}
                          />
                        </button>
                        {isExpanded && item.children ? (
                          <ul className="mt-1 ml-4 space-y-0.5 border-l border-slate-200 pl-3">
                            {item.children.map((sub) => {
                              const subBase = sub.href.split('?')[0];
                              const subActive = pathname === subBase && !sub.href.includes('?');
                              return (
                                <li key={sub.href}>
                                  <Link
                                    href={sub.href}
                                    onClick={() => {
                                      setMobileMenuOpen(false);
                                      setNotifOpen(false);
                                    }}
                                    className={cn(
                                      'block rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                                      subActive
                                        ? 'bg-primary text-white'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                    )}
                                  >
                                    {sub.title}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </div>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setNotifOpen(false);
                        }}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'bg-primary text-white shadow-2xs'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        )}
                      >
                        <Icon className={cn('h-4 w-4', active ? 'text-white' : 'text-slate-500')} />
                        {item.title}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pengaturan
            </p>
            <ul className="space-y-1">
              {settingsItems.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = pathname === item.href;
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setNotifOpen(false);
                      }}
                      className={cn(
                        'flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                        active
                          ? 'bg-primary text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={cn('h-4 w-4', active ? 'text-white' : 'text-slate-500')} />
                        {item.title}
                      </span>
                      {item.id === 'settings-sync' && (pendingSyncCount > 0 || conflictCount > 0) ? (
                        <Badge variant={conflictCount > 0 ? 'danger' : 'warning'}>
                          {conflictCount > 0 ? `${conflictCount} Konflik` : pendingSyncCount}
                        </Badge>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Footer User Card */}
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {session.user.full_name}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {session.activeRole ? ROLE_LABELS[session.activeRole] : 'Anggota'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Keluar sesi"
              aria-label="Keluar sesi"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-danger cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {renderSidebarContent()}
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Demo Mode / Offline Alert Banner */}
        {session.backendMode === 'local_postgres_demo' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-1.5 text-xs text-amber-950 sm:px-6">
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span>
                <strong>Mode Demonstrasi Lokal Aktif:</strong> Menggunakan database PostgreSQL lokal terintegrasi (PGlite). Isi{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env.local</code> untuk menghubungkan ke Supabase Cloud.
              </span>
            </div>
            {session.activeFarm?.is_demo ? <Badge variant="demo">DATA DEMO</Badge> : null}
          </div>
        ) : null}

        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Farm Selector */}
            {session.farms.length > 0 ? (
              <div className="flex items-center gap-2">
                <label htmlFor="active-farm-selector" className="sr-only">
                  Pilih Peternakan Aktif
                </label>
                <select
                  id="active-farm-selector"
                  value={session.activeFarm?.id ?? ''}
                  onChange={(e) => void handleSwitchFarm(e.target.value)}
                  className="h-9 max-w-[190px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-primary focus:outline-none sm:max-w-[280px] sm:text-sm"
                >
                  {session.farms.map((farm) => (
                    <option key={farm.id} value={farm.id}>
                      {farm.name} ({ROLE_LABELS[farm.role_code]})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {/* Quick Module Search */}
          <div className="relative hidden flex-1 max-w-sm md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={quickSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Cari modul, laporan, atau menu..."
              aria-label="Cari modul atau halaman"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none"
            />
            {searchFocused && filteredSearchTargets.length > 0 ? (
              <div className="absolute left-0 right-0 top-10 z-40 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                {filteredSearchTargets.map((item) => (
                  <Link
                    key={`${item.group}-${item.href}`}
                    href={item.href}
                    onClick={() => setQuickSearch('')}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-xs hover:bg-emerald-50"
                  >
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="text-[11px] text-slate-400">{item.group}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          {/* Right Status & Profile Controls */}
          <div className="flex items-center gap-2">
            {/* Online / Offline & Sync Pill */}
            <button
              type="button"
              onClick={() => {
                if (onTriggerSync && isOnline && pendingSyncCount > 0) {
                  onTriggerSync();
                } else {
                  router.push('/settings/sync');
                }
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors cursor-pointer',
                !isOnline
                  ? 'bg-amber-50 text-amber-900 ring-amber-300'
                  : conflictCount > 0
                    ? 'bg-red-50 text-red-800 ring-red-200'
                    : pendingSyncCount > 0
                      ? 'bg-sky-50 text-sky-800 ring-sky-200'
                      : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              )}
              title="Status jaringan & sinkronisasi offline"
            >
              {!isOnline ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  <span className="hidden sm:inline">Offline</span>
                </>
              ) : conflictCount > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-danger" />
                  <span>{conflictCount} Konflik</span>
                </>
              ) : isSyncing ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-700" />
                  <span className="hidden sm:inline">Sinkron...</span>
                </>
              ) : pendingSyncCount > 0 ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 text-sky-700" />
                  <span>{pendingSyncCount} Antrean</span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Online</span>
                </>
              )}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifikasi peternakan"
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <span className="text-xs font-semibold text-slate-900">Peringatan & Pengingat</span>
                    <Badge variant={unreadCount > 0 ? 'warning' : 'neutral'}>{unreadCount} Baru</Badge>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      Tidak ada notifikasi aktif.
                    </p>
                  ) : (
                    <ul className="max-h-72 space-y-2 overflow-y-auto">
                      {notifications.map((n) => (
                        <li
                          key={n.id}
                          className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">{n.title}</span>
                            <Badge
                              variant={
                                n.severity === 'danger'
                                  ? 'danger'
                                  : n.severity === 'warning'
                                    ? 'warning'
                                    : 'info'
                              }
                            >
                              {n.severity.toUpperCase()}
                            </Badge>
                          </div>
                          <p className="mt-1 text-slate-600 leading-relaxed">{n.message}</p>
                          {n.action_url ? (
                            <Link
                              href={n.action_url}
                              className="mt-1.5 inline-block font-semibold text-primary hover:underline"
                            >
                              Buka Modul &rarr;
                            </Link>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            {/* Role Badge on Desktop */}
            {session.activeRole ? (
              <Badge
                variant={session.activeRole === 'viewer' ? 'neutral' : 'success'}
                className="hidden sm:inline-flex"
              >
                {ROLE_LABELS[session.activeRole]}
              </Badge>
            ) : null}
          </div>
        </header>

        {/* Page Body */}
        <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <div className="mx-auto max-w-7xl min-w-0">{children}</div>
        </main>

        {/* Mobile Bottom Quick Navigation */}
        <nav
          aria-label="Navigasi Cepat Mobile"
          className="fixed bottom-0 left-0 right-0 z-20 flex h-16 items-center justify-around border-t border-slate-200 bg-white px-2 lg:hidden"
        >
          <Link
            href="/dashboard"
            className={cn(
              'flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium',
              pathname === '/dashboard' ? 'text-primary' : 'text-slate-500'
            )}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </Link>
          <Link
            href="/livestock"
            className={cn(
              'flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/livestock') || pathname.startsWith('/poultry') || pathname.startsWith('/ruminants')
                ? 'text-primary'
                : 'text-slate-500'
            )}
          >
            <Layers className="h-4 w-4" />
            <span>Ternak</span>
          </Link>
          <Link
            href="/feed"
            className="flex flex-col items-center gap-0.5 rounded-xl bg-primary px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Catat Pakan</span>
          </Link>
          <Link
            href="/production"
            className={cn(
              'flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/production') ? 'text-primary' : 'text-slate-500'
            )}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Produksi</span>
          </Link>
          <Link
            href="/reports"
            className={cn(
              'flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium',
              pathname.startsWith('/reports') ? 'text-primary' : 'text-slate-500'
            )}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Laporan</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
