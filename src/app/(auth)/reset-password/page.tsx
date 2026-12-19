'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { resetPasswordSchema, type ResetPasswordInput } from '@/lib/validations/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/form-fields';
import { Button } from '@/components/ui/button';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
  });

  async function onSubmit(values: ResetPasswordInput) {
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, action: 'reset' }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? 'Gagal memperbarui kata sandi.');
      toast.success(json.message ?? 'Kata sandi berhasil diperbarui.');
      router.push('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Atur Ulang Kata Sandi</CardTitle>
        <CardDescription>Masukkan kata sandi baru untuk akun FarmTrack Anda.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField
            label="Kata Sandi Baru"
            htmlFor="rp-new"
            required
            error={errors.newPassword?.message}
          >
            <Input id="rp-new" type="password" {...register('newPassword')} />
          </FormField>
          <FormField
            label="Konfirmasi Kata Sandi Baru"
            htmlFor="rp-confirm"
            required
            error={errors.confirmPassword?.message}
          >
            <Input id="rp-confirm" type="password" {...register('confirmPassword')} />
          </FormField>

          <Button type="submit" className="w-full" disabled={submitting}>
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
          </Button>
          <p className="text-center text-xs text-slate-600">
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Kembali ke Login
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
