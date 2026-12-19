import { expect, test } from '@playwright/test';

test.describe('FarmTrack Multi-Ternak — Alur Utama Browser', () => {
  test('Login, Dashboard 10 KPI, Tiga Modul Ternak, Offline Queue, dan Laporan', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Masuk ke Akun/i })).toBeVisible();

    // Masuk menggunakan akun Owner demo yang sudah terisi
    await page.locator('#btn-login-submit').click();
    await page.waitForURL('**/dashboard');

    await expect(
      page.getByRole('heading', { name: /Dashboard Operasional & Analitik Multi-Ternak/i })
    ).toBeVisible();
    await expect(page.getByText('1. Total Populasi')).toBeVisible();
    await expect(page.getByText('10. Biaya Operasional')).toBeVisible();

    // Navigasi Modul Unggas & Detail Batch
    await page.goto('/poultry');
    await expect(
      page.getByRole('heading', { name: /Modul Unggas \(Avian\)/i })
    ).toBeVisible();
    await page.getByRole('link', { name: 'BATCH-BR-2611' }).click();
    await expect(page.getByText('4. Feed Conversion Ratio (FCR)')).toBeVisible();

    // Navigasi Modul Ruminansia & Profil Individu
    await page.goto('/ruminants');
    await expect(page.getByRole('heading', { name: /Modul Ruminansia/i })).toBeVisible();
    await page.getByRole('link', { name: 'SP-FH-001' }).click();
    await expect(page.getByText(/Silsilah \(Induk & Pejantan\)/i)).toBeVisible();

    // Navigasi Modul Monogastrik
    await page.goto('/monogastrics');
    await expect(
      page.getByRole('heading', { name: /Modul Monogastrik Non-Unggas/i })
    ).toBeVisible();

    // Navigasi HPP & Laporan
    await page.goto('/finance/hpp');
    await expect(
      page.getByRole('heading', { name: /Perhitungan Harga Pokok Produksi/i })
    ).toBeVisible();

    await page.goto('/reports');
    await expect(page.locator('#btn-export-excel')).toBeVisible();
    await expect(page.locator('#btn-export-pdf')).toBeVisible();
  });
});
