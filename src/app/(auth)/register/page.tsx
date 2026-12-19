'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailCheck, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { registerSchema, type RegisterInput } from '@/lib/validations/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/form-fields';
import { Button } from '@/components/ui/button';

export default function RegisterPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmationMessage, setConfirmationMessage] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      farmName: '',
      province: 'Sulawesi Selatan',
      regencyCity: '',
    },
  });

  async function onSubmit(values: RegisterInput) {
    setSubmitting(true);
    setConfirmationMessage(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requiresEmailConfirmation?: boolean;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? 'Gagal mendaftarkan akun baru.');
      }

      if (json.requiresEmailConfirmation) {
        const msg =
          json.message ??
          'Pendaftaran berhasil! Silakan periksa email Anda untuk mengonfirmasi akun sebelum masuk.';
        setConfirmationMessage(msg);
        toast.success('Pendaftaran berhasil — silakan verifikasi email Anda.');
        return;
      }

      toast.success('Pendaftaran berhasil! Peternakan Anda telah dibuat.');
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mendaftar.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Daftar Akun &amp; Unit Peternakan Baru</CardTitle>
        <CardDescription>
          Buat akun pemilik baru beserta profil peternakan utama Anda.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {confirmationMessage ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Verifikasi Email Diperlukan</p>
                <p className="leading-relaxed">{confirmationMessage}</p>
              </div>
            </div>
            <Button asChild className="w-full">
              <Link href="/login">
                <CheckCircle2 className="h-4 w-4" />
                Lanjut ke Halaman Masuk
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
            <FormField
              label="Nama Lengkap Pemilik / Pengelola"
              htmlFor="reg-fullname"
              required
              error={errors.fullName?.message}
            >
              <Input
                id="reg-fullname"
                placeholder="Contoh: Ir. Ahmad Fauzi"
                {...register('fullName')}
              />
            </FormField>

            <FormField
              label="Alamat Email"
              htmlFor="reg-email"
              required
              error={errors.email?.message}
            >
              <Input
                id="reg-email"
                type="email"
                placeholder="ahmad@peternakan.id"
                {...register('email')}
              />
            </FormField>

            <FormField
              label="Kata Sandi"
              htmlFor="reg-password"
              required
              hint="Minimal 8 karakter."
              error={errors.password?.message}
            >
              <Input id="reg-password" type="password" {...register('password')} />
            </FormField>

            <FormField
              label="Nama Peternakan Pertama"
              htmlFor="reg-farm"
              required
              error={errors.farmName?.message}
            >
              <Input
                id="reg-farm"
                placeholder="Contoh: Peternakan Berkah Mandiri"
                {...register('farmName')}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                label="Provinsi"
                htmlFor="reg-prov"
                required
                error={errors.province?.message}
              >
                <Input id="reg-prov" placeholder="Sulawesi Selatan" {...register('province')} />
              </FormField>
              <FormField
                label="Kabupaten / Kota"
                htmlFor="reg-city"
                required
                error={errors.regencyCity?.message}
              >
                <Input id="reg-city" placeholder="Kab. Maros" {...register('regencyCity')} />
              </FormField>
            </div>

            <Button
              type="submit"
              className="w-full mt-2"
              disabled={submitting}
              id="btn-register-submit"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Membuat Peternakan...' : 'Daftar & Masuk'}
            </Button>

            <p className="text-center text-xs text-slate-600 pt-1">
              Sudah memiliki akun?{' '}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Masuk di sini
              </Link>
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
