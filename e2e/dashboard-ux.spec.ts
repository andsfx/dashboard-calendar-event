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
        await expect(page.getByRole('region', { name: 'Daftar jadwal event', exact: true, includeHidden: true })).toBeHidden();
        await expect(page.getByRole('button', { name: 'Lihat detail Talkshow Brand Lokal', exact: true }).getByText('Mendatang', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Lihat detail Workshop Komunitas', exact: true }).getByText('Reguler', { exact: true })).toBeVisible();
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

for (const theme of ['light', 'dark'] as const) {
  for (const width of [768, 1024, 1280, 1440]) {
    for (const role of ['superadmin', 'viewer'] as const) {
      test(`Tabel jadwal: Status terjangkau melalui gulir ${role} ${theme} ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 });
        await page.clock.install({ time: new Date('2026-10-01T05:00:00Z') });
        await installDashboardMocks(page, role);
        await seedTheme(page, theme);
        await page.goto('/dashboard/events');
        await expect(page.locator('.dashboard-section')).toHaveCSS('opacity', '1');
        await page.getByRole('tab', { name: 'Tabel', exact: true }).click();
        const region = page.getByRole('region', { name: 'Daftar jadwal event', exact: true });
        const table = region.getByRole('table', { name: 'Daftar jadwal event', exact: true });
        const recurring = table.getByRole('row').filter({ hasText: 'Workshop Komunitas' });
        await expect(recurring).toBeVisible();
        await recurring.scrollIntoViewIfNeeded();
        await region.evaluate(node => { node.scrollLeft = 0; });
        const overflowing = await region.evaluate(node => node.scrollWidth > node.clientWidth);
        if (overflowing) {
          await region.focus();
          await expect(region).toBeFocused();
          await region.press('ArrowRight');
          await expect.poll(() => region.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
          await region.evaluate(node => { node.scrollLeft = 0; });
          const box = await region.boundingBox();
          if (!box) throw new Error('Panel tabel tidak terlihat');
          await page.mouse.move(box.x + 16, box.y + 64);
          await page.mouse.wheel(250, 0);
          await expect.poll(() => region.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
        }
        // Place both badges inside the space left of the pinned action column.
        await recurring.evaluate(row => {
          const scroller = row.closest('[data-slot="table-container"]')!;
          const status = row.children[5]!;
          const first = status.firstElementChild!.firstElementChild!;
          const last = status.firstElementChild!.lastElementChild!;
          const left = first.getBoundingClientRect().left;
          const right = last.getBoundingClientRect().right;
          const availableLeft = scroller.getBoundingClientRect().left;
          const availableRight = row.lastElementChild!.getBoundingClientRect().left;
          const desiredLeft = availableLeft + (availableRight - availableLeft - (right - left)) / 2;
          scroller.scrollLeft += left - desiredLeft;
        });
        for (const label of ['Mendatang', 'Reguler']) {
          const badge = recurring.getByText(label, { exact: true });
          await expect(badge).toBeInViewport({ ratio: 1 });
          expect(await badge.evaluate(node => {
            const box = node.getBoundingClientRect();
            return [0.1, 0.5, 0.9].every(ratio => {
              const hit = document.elementFromPoint(box.left + box.width * ratio, box.top + box.height / 2);
              return hit === node || (!!hit && node.contains(hit));
            });
          }), `${label} tertutup kolom lain`).toBe(true);
        }
        const actions = table.getByRole('columnheader', { name: 'Aksi', exact: true });
        await expect(actions).toBeInViewport({ ratio: 1 });
        const actionRight = await actions.evaluate(node => node.getBoundingClientRect().right);
        const panelRight = await region.evaluate(node => node.getBoundingClientRect().right);
        expect(Math.abs(actionRight - panelRight)).toBeLessThanOrEqual(1);
        if (role === 'viewer') {
          await expect(table.getByRole('button', { name: /Ubah acara|Hapus acara|Sembunyikan dari halaman publik|Tampilkan di halaman publik/ })).toHaveCount(0);
        } else {
          await expect(recurring.getByRole('button', { name: 'Ubah acara', exact: true })).toBeInViewport({ ratio: 1 });
        }
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.screenshot({ path: test.info().outputPath('tabel-status-terjangkau.png'), fullPage: true });
      });
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`Tabel jadwal: header tetap terlihat saat daftar panjang digulir ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.clock.install({ time: new Date('2026-10-01T05:00:00Z') });
    await installDashboardMocks(page, 'superadmin');
    await seedTheme(page, theme);
    const events = Array.from({ length: 30 }, (_, index) => ({
      id: `scroll_${index}`, acara: `Agenda panjang ${index + 1}`,
      date_str: '2026-10-05', jam: '10:00 - 22:00', lokasi: 'Atrium Utama',
      eo: 'Komunitas Bekasi', categories: ['Community'], category: 'Community',
      priority: 'medium', status: 'published', event_model: 'Free',
    }));
    await page.route('**/api/v1/admin/listEvents', route => route.fulfill({ json: { success: true, data: events } }));
    await page.goto('/dashboard/events');
    await expect(page.locator('.dashboard-section')).toHaveCSS('opacity', '1');
    await page.getByRole('tab', { name: 'Tabel', exact: true }).click();
    const region = page.getByRole('region', { name: 'Daftar jadwal event', exact: true });
    const table = region.getByRole('table', { name: 'Daftar jadwal event', exact: true });
    await expect(table.getByRole('button', { name: 'Agenda panjang 30', exact: true })).toBeVisible();
    const position = await region.evaluate(node => {
      let scroller: Element | null = node;
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) {
        scroller = scroller.parentElement;
      }
      if (!scroller) throw new Error('Daftar panjang tidak memiliki panel gulir vertikal');
      const header = node.querySelector('thead')!;
      const firstEvent = node.querySelector('tbody button')!;
      const headerBefore = header.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const firstBefore = firstEvent.getBoundingClientRect().top;
      scroller.scrollTop = 500;
      return {
        scrollTop: scroller.scrollTop,
        headerBefore,
        headerAfter: header.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
        contentMovement: firstBefore - firstEvent.getBoundingClientRect().top,
      };
    });
    await page.screenshot({ path: test.info().outputPath('tabel-header-digulir.png'), fullPage: true });
    expect(position.scrollTop).toBeGreaterThanOrEqual(400);
    expect(position.contentMovement).toBeGreaterThanOrEqual(400);
    expect(Math.abs(position.headerAfter - position.headerBefore)).toBeLessThanOrEqual(1);
    await expect(table.getByRole('columnheader', { name: 'Status', exact: true })).toBeInViewport();
    const actions = table.getByRole('columnheader', { name: 'Aksi', exact: true });
    await expect(actions).toBeInViewport({ ratio: 1 });
    expect(await actions.evaluate(node => {
      const box = node.getBoundingClientRect();
      return [0.1, 0.5, 0.9].every(x => [0.2, 0.5, 0.8].every(y => {
        const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
        return hit === node || (!!hit && node.contains(hit));
      }));
    }), 'Header Aksi tertutup isi tabel saat digulir vertikal').toBe(true);
  });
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
