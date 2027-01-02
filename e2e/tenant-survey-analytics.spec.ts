import { test, expect } from '@playwright/test';
import { setupSurveyApiMocks, setupApiMocks, mockAdminAuth, MOCK_MONTHLY_TREND } from './helpers';

// Asersi nilai tren, bukan hanya heading: bar chart memakai title
// "YYYY-MM: N submissions" (TrendBar) — cek angka dari DTO camel hasil mapper.
// Urutan setup: mockAdminAuth (cookie sesi) → setupApiMocks (route dasar
// dashboard) → setupSurveyApiMocks (route survei, dipasang terakhir agar
// menang). Tanpa setupSurveyApiMocks, /tenant/analytics tidak di-mock dan
// request bocor ke backend lokal.
test('analytics tab — trend chart menampilkan angka per bulan', async ({ page }) => {
  const firstMonth = MOCK_MONTHLY_TREND[0];
  if (!firstMonth) throw new Error('Fixture tren bulanan tidak boleh kosong.');

  await mockAdminAuth(page);
  await setupApiMocks(page);
  await setupSurveyApiMocks(page);
  await page.goto('/dashboard/tenant-surveys');
  await page.waitForLoadState('networkidle');

  await expect(page.getByRole('tab', { name: 'Penilaian mandiri', exact: true })).toBeVisible({ timeout: 10000 });
  await page.getByRole('tab', { name: 'Analitik', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tren Bulanan' })).toBeVisible({ timeout: 10000 });

  for (const row of MOCK_MONTHLY_TREND) {
    await expect(page.locator(`[title="${row.period}: ${row.total_submissions} submissions"]`)).toBeVisible();
  }
  // Kartu stat "Isian bulan ini" menampilkan trend[0].total_submissions.
  const statCard = page.locator('div.rounded-\\[var\\(--wf-radius-board\\)\\]', { hasText: 'Isian bulan ini' });
  await expect(statCard).toContainText(String(firstMonth.total_submissions));
});
