'use client';

import * as React from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@/lib/validations/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/form-fields';
import { Button } from '@/components/ui/button';

export default function ForgotPasswordPage() {
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? 'Gagal mengirim permintaan.');
      setInfoMessage(json.message ?? 'Instruksi pemulihan kata sandi telah diproses.');
      toast.success('Permintaan pemulihan diproses');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Lupa Kata Sandi</CardTitle>
        <CardDescription>
          Masukkan email terdaftar untuk menerima instruksi pemulihan kata sandi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {infoMessage ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 leading-relaxed">
            {infoMessage}
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Alamat Email" htmlFor="fp-email" required error={errors.email?.message}>
            <Input id="fp-email" type="email" placeholder="nama@peternakan.id" {...register('email')} />
          </FormField>

          <Button type="submit" className="w-full" disabled={submitting}>
            <Mail className="h-4 w-4" />
            {submitting ? 'Memproses...' : 'Kirim Tautan Pemulihan'}
          </Button>
        </form>

        <div className="flex items-center justify-between text-xs pt-1">
          <Link href="/login" className="font-semibold text-primary hover:underline">
            &larr; Kembali ke Login
          </Link>
          <Link href="/reset-password" className="text-slate-600 hover:text-primary">
            Halaman Reset Sandi
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
