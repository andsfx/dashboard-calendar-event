import { expect, test } from '@playwright/test';
import { installDashboardMocks, seedTheme } from './audit-dashboard.config';

for (const theme of ['light', 'dark'] as const) {
  for (const width of [375, 390, 1280]) {
    test(`Jadwal dan hari libur: ${theme} ${width}`, async ({ page }) => {
      const mobile = width < 640;
      await page.setViewportSize({ width, height: 844 });
      await page.clock.install({ time: new Date('2026-10-01T05:00:00Z') });
      await installDashboardMocks(page, 'superadmin');
      await seedTheme(page, theme);
      await page.route('**/api/v1/holidays', route => route.fulfill({ json: { success: true, data: [
        { id: 'h1', date_str: '2026-10-10', name: 'Hari Libur Uji', type: 'libur_nasional' },
      ] } }));
      await page.goto('/dashboard/events');
      const filters = page.getByRole('search', { name: 'Filter acara' });
      await expect(filters).toBeVisible();
      await expect(page.locator('.dashboard-section')).toHaveCSS('opacity', '1');
      await expect(page.getByText('Talkshow Brand Lokal', { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await page.screenshot({ path: test.info().outputPath('jadwal.png') });
      const extras = filters.getByRole('button', { name: /Filter lainnya/ });
      const category = filters.getByRole('combobox', { name: 'Kategori' });
      if (mobile) {
        await expect(category).toBeHidden();
        const firstCard = page.getByRole('button', { name: /^Lihat detail / }).first();
        await expect(firstCard).toBeVisible();
        const title = firstCard.locator('.ui-text-strong').first();
        await expect(title).toBeInViewport({ ratio: 1 });
        await extras.press('Enter');
        await expect(category).toBeVisible();
        await filters.getByRole('combobox', { name: 'Prioritas' }).click();
        await page.getByRole('option', { name: 'Tinggi', exact: true }).click();
        await extras.press('Space');
        await expect(extras).toHaveText('Filter lainnya (1)');
        await expect(category).toBeHidden();
        await page.getByRole('button', { name: 'Hapus filter' }).click();
        await expect(extras).toHaveText('Filter lainnya');
      } else {
        await expect(extras).toBeHidden();
        await expect(category).toBeVisible();
      }
      await page.getByRole('tab', { name: 'Tabel' }).press('ArrowRight');
      const grid = page.getByRole('region', { name: 'Kalender bulanan' });
      await expect(grid).toBeVisible();
      await expect(page.getByText('Geser untuk melihat hari lainnya')).toBeVisible({ visible: mobile });
      const holiday = grid.getByRole('button', { name: /Libur Nasional: Hari Libur Uji/ });
      await grid.scrollIntoViewIfNeeded();
      await holiday.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath('kalender.png') });
      await holiday.press('Enter');
      await expect(page.getByRole('dialog').getByText('Hari Libur Uji')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(holiday).toBeFocused();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
}

test('Pusat Komando membedakan jadwal gagal dari kosong', async ({ page }) => {
  await installDashboardMocks(page, 'superadmin');
  await page.route('**/api/v1/admin/listEvents', route => route.fulfill({ status: 500, json: { success: false, error: 'Gangguan uji' } }));
  await page.goto('/dashboard');
  const agenda = page.getByRole('region', { name: /Hari ini di mall/ });
  await expect(agenda.getByRole('alert')).toContainText('Jadwal event gagal dimuat');
  await expect(agenda).not.toContainText('Tidak ada event yang sedang berlangsung');
});

for (const path of ['/dashboard', '/dashboard/registrations']) {
  for (const width of [375, 1280]) {
    for (const theme of ['light', 'dark'] as const) {
      test(`Pendaftaran: gagal lalu pulih di ${path} ${theme} ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await installDashboardMocks(page, 'superadmin');
        await seedTheme(page, theme);
        let failed = true;
        await page.route('**/api/v1/admin/readRegistrations', route => failed
          ? route.fulfill({ status: 500, json: { success: false, error: 'Gangguan uji' } })
          : route.fulfill({ json: { success: true, data: [] } }));
        await page.goto(path);
        const overview = path === '/dashboard';
        const area = overview ? page.getByRole('region', { name: /Perlu tindakan/ }) : page.getByRole('main');
        const retry = area.getByRole('button', { name: /Coba lagi/i });
        await expect(retry).toBeVisible();
        await expect(page.locator('.dashboard-section')).toHaveCSS('opacity', '1');
        await expect(area).toContainText(/Pendaftaran belum bisa dimuat/i);
        await expect(area).not.toContainText(/Belum ada pendaftaran|Tidak ada modul yang menunggu/);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.screenshot({ path: test.info().outputPath('pendaftaran.png'), fullPage: true });
        failed = false;
        await retry.click();
        await expect(retry).toHaveCount(0);
        await expect(area).not.toContainText(/Pendaftaran belum bisa dimuat/i);
        if (overview) {
          await expect(area.getByRole('link', { name: /Antrian draft/ })).toBeVisible();
          await expect(area.getByText('Siap ditindaklanjuti')).toBeVisible();
        } else {
          await expect(area.getByText('Belum ada pendaftaran')).toBeVisible();
        }
      });
    }
  }
}
