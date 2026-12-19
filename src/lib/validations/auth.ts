import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.'),
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.'),
  farmName: z.string().trim().min(3, 'Nama peternakan minimal 3 karakter.'),
  province: z.string().trim().min(2, 'Provinsi wajib diisi.'),
  regencyCity: z.string().trim().min(2, 'Kabupaten/Kota wajib diisi.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang terdaftar.'),
});

export const resetPasswordSchema = z
  .object({
    email: z.string().trim().email('Masukkan alamat email yang valid.').optional(),
    newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.'),
    confirmPassword: z.string().min(8, 'Konfirmasi kata sandi minimal 8 karakter.'),
  })
  .refine((val) => val.newPassword === val.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Konfirmasi kata sandi tidak sama.',
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
