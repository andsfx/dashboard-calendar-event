import { test, expect } from '@playwright/test';
import { setupSurveyApiMocks, mockAdminAuth, MOCK_MONTHLY_TREND } from './helpers';

// Asersi nilai tren, bukan hanya heading: bar chart memakai title
// "YYYY-MM: N submissions" (TrendBar) — cek angka dari DTO camel hasil mapper.
// setupSurveyApiMocks sudah memuat auth + seluruh route yang dibutuhkan tab
// analitik (results-list, results-analytics, /tenant/analytics); setupApiMocks
// justru menimpa /api/v1/events dengan handler lain dan membuat fetch analitik
// gagal (terukur: "Gagal memuat analitik" saat keduanya dipasang).
test('analytics tab — trend chart menampilkan angka per bulan', async ({ page }) => {
  await mockAdminAuth(page);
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
  await expect(statCard).toContainText(String(MOCK_MONTHLY_TREND[0].total_submissions));
});
