'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Cloud, Database, LogIn, Sprout } from 'lucide-react';
import { toast } from 'sonner';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { loginSchema, type LoginInput } from '@/lib/validations/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/form-fields';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const DEMO_ACCOUNTS = [
  {
    role: 'Owner (Pemilik)',
    name: 'Dr. Ir. Budi Santoso',
    email: 'budi.santoso@demo.farmtrack.id',
    farm: 'Peternakan Terpadu Nusantara',
  },
  {
    role: 'Manager',
    name: 'Siti Aisyah, S.Pt.',
    email: 'siti.aisyah@demo.farmtrack.id',
    farm: 'Peternakan Terpadu Nusantara',
  },
  {
    role: 'Operator Kandang',
    name: 'Rahmat Hidayat',
    email: 'rahmat.hidayat@demo.farmtrack.id',
    farm: 'Peternakan Terpadu Nusantara',
  },
  {
    role: 'Tenaga Teknis (drh.)',
    name: 'drh. Andi Pratama',
    email: 'drh.andi@demo.farmtrack.id',
    farm: 'Peternakan Terpadu Nusantara',
  },
  {
    role: 'Viewer (Mahasiswa)',
    name: 'Nadira Putri',
    email: 'mahasiswa@demo.farmtrack.id',
    farm: 'Peternakan Terpadu Nusantara',
  },
  {
    role: 'Owner Farm 2 (Uji RLS)',
    name: 'H. Hasan Basri',
    email: 'hasan.basri@demo.farmtrack.id',
    farm: 'Unit Ternak Mandiri Gowa',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const cloudConfigured = isSupabaseConfigured();
  const [submitting, setSubmitting] = React.useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: cloudConfigured ? '' : 'budi.santoso@demo.farmtrack.id',
      password: cloudConfigured ? '' : 'FarmTrack2026!',
    },
  });

  async function performLogin(values: LoginInput, useLocalDemo = false) {
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, useLocalDemo }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? 'Gagal masuk ke aplikasi.');
      }
      toast.success(
        useLocalDemo
          ? 'Masuk ke Sandbox Mode Demonstrasi Lokal'
          : 'Berhasil masuk ke FarmTrack Multi-Ternak'
      );
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setSubmitting(false);
    }
  }

  async function onSubmit(values: LoginInput) {
    const isDemoEmail = DEMO_ACCOUNTS.some((a) => a.email === values.email.trim().toLowerCase());
    await performLogin(values, isDemoEmail && !cloudConfigured ? true : isDemoEmail);
  }

  function handleDemoQuickSelect(email: string) {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'FarmTrack2026!', { shouldValidate: true });
    if (cloudConfigured) {
      void performLogin({ email, password: 'FarmTrack2026!' }, true);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5 lg:hidden mb-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
          <Sprout className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-bold text-slate-900">FarmTrack Multi-Ternak</p>
          <p className="text-xs text-slate-500">Integrated Livestock Management System</p>
        </div>
      </div>

      {cloudConfigured ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-950">
          <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div>
            <p className="font-semibold">Mode Produksi Aktif (Supabase Cloud PostgreSQL)</p>
            <p className="mt-0.5 text-emerald-900/90">
              Masuk dengan akun peternakan terdaftar Anda, atau pilih salah satu akun sandbox di bawah untuk mencoba Mode Demonstrasi Lokal.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-950">
          <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Mode Demonstrasi Lokal Aktif (PostgreSQL Terintegrasi)</p>
            <p className="mt-0.5 text-amber-900/90">
              Menjalankan skema, RLS, dan data seed Supabase secara lokal. Konfigurasikan{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env.local</code>{' '}
              untuk terhubung ke Supabase Cloud.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg">Masuk ke Akun</CardTitle>
            <Badge variant={cloudConfigured ? 'success' : 'demo'}>
              {cloudConfigured ? 'Supabase Cloud' : 'PostgreSQL Terintegrasi'}
            </Badge>
          </div>
          <CardDescription>
            Masukkan email dan kata sandi Anda untuk mengakses pencatatan peternakan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField label="Alamat Email" htmlFor="login-email" required error={errors.email?.message}>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="nama@peternakan.id"
                {...register('email')}
              />
            </FormField>

            <FormField
              label="Kata Sandi"
              htmlFor="login-password"
              required
              error={errors.password?.message}
            >
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                {...register('password')}
              />
            </FormField>

            <div className="flex items-center justify-between text-xs">
              <Link href="/forgot-password" className="font-medium text-primary hover:underline">
                Lupa kata sandi?
              </Link>
              <Link href="/register" className="font-medium text-slate-600 hover:text-primary">
                Daftar akun baru &rarr;
              </Link>
            </div>

            <Button type="submit" className="w-full" disabled={submitting} id="btn-login-submit">
              <LogIn className="h-4 w-4" />
              {submitting ? 'Memverifikasi Sesi...' : 'Masuk ke Dashboard'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Quick Demo Role Selector */}
      <Card className="border-amber-200 bg-amber-50/50">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950">
              <Database className="h-3.5 w-3.5 text-amber-700" />
              Pilih Cepat Akun Demonstrasi Lokal (Sandbox)
            </span>
            <span className="text-[11px] font-mono text-amber-800">Sandi: FarmTrack2026!</span>
          </div>
          <p className="text-[11px] text-amber-900/80">
            Klik salah satu peran di bawah untuk{cloudConfigured ? ' langsung masuk ke sandbox demo lokal dan' : ''} menguji perbedaan hak akses (RBAC &amp; RLS):
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={submitting}
                onClick={() => handleDemoQuickSelect(acc.email)}
                className="flex flex-col items-start rounded-lg border border-amber-200/90 bg-white px-2.5 py-2 text-left transition-colors hover:border-primary hover:bg-emerald-50/50 cursor-pointer disabled:opacity-60"
              >
                <span className="text-xs font-semibold text-slate-900">{acc.role}</span>
                <span className="text-[11px] text-slate-500 truncate w-full">{acc.name}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
