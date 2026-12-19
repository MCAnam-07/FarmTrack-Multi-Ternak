import * as React from 'react';
import { Sprout, ShieldCheck, WifiOff, BarChart3 } from 'lucide-react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-background lg:grid-cols-12">
      {/* Left Brand Showcase */}
      <div className="hidden flex-col justify-between bg-primary p-10 text-white lg:col-span-5 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
            <Sprout className="h-6 w-6 text-emerald-200" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">FarmTrack Multi-Ternak</p>
            <p className="text-xs text-emerald-200">Integrated Livestock Management System</p>
          </div>
        </div>

        <div className="space-y-6">
          <h2 className="text-2xl font-bold leading-snug tracking-tight">
            Satu Platform Terintegrasi untuk Unggas, Ruminansia, dan Monogastrik Non-Unggas.
          </h2>
          <p className="text-sm text-emerald-100/90 leading-relaxed">
            Kelola populasi, penimbangan, formulasi pakan, kesehatan, reproduksi, produksi telur &amp; susu, persediaan berbasis ledger, hingga perhitungan HPP secara akurat.
          </p>

          <div className="space-y-3.5 pt-2">
            <div className="flex items-start gap-3 rounded-xl bg-white/10 p-3.5">
              <BarChart3 className="h-5 w-5 shrink-0 text-emerald-300 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Indikator Performa Terstandar</p>
                <p className="text-xs text-emerald-100/80">
                  ADG, FCR teradjust biomassa, Mortalitas, HDP, Produktivitas Susu, dan HPP tanpa pencampuran satuan.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white/10 p-3.5">
              <WifiOff className="h-5 w-5 shrink-0 text-emerald-300 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Hybrid Online–Offline (PWA)</p>
                <p className="text-xs text-emerald-100/80">
                  Tetap mencatat di kandang tanpa sinyal internet dengan antrean IndexedDB dan deteksi konflik versi.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl bg-white/10 p-3.5">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-300 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Keamanan Multi-Peternakan &amp; RLS</p>
                <p className="text-xs text-emerald-100/80">
                  6 tingkat hak akses (Owner hingga Viewer) dengan Row Level Security PostgreSQL.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-emerald-200/80">
          Zona Waktu Default: Asia/Makassar (WITA) &bull; Bahasa Indonesia
        </p>
      </div>

      {/* Right Auth Form Container */}
      <div className="flex items-center justify-center p-4 sm:p-8 lg:col-span-7">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
