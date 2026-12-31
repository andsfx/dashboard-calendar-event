import { expect, test } from '@playwright/test';

for (const path of ['/', '/daftar']) {
  test(`pilihan organisasi tetap terbaca pada panel tablet ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/**', async route => {
      const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
      const data = path === '/areas' ? { areas: [], photos: [] }
        : path.startsWith('/albums') ? { albums: [], photos: [] }
          : path === '/instagram' ? { posts: [] }
            : path.startsWith('/settings/') ? null : [];
      await route.fulfill({ json: { success: true, data } });
    });
    await page.goto(path);
    const picker = page.getByRole('radiogroup', { name: /Tipe organisasi/ });
    await expect(picker.getByRole('radio')).toHaveCount(8);
    await picker.scrollIntoViewIfNeeded();
    const overflowingLabels = await picker.getByRole('radio').evaluateAll(cards => cards.flatMap(card => {
      const bounds = card.getBoundingClientRect();
      const outside = [...card.querySelectorAll('p')].some(paragraph => {
        const range = document.createRange();
        range.selectNodeContents(paragraph);
        return [...range.getClientRects()].some(rect =>
          rect.left < bounds.left - 1 || rect.right > bounds.right + 1
          || rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1);
      });
      return outside ? [card.getAttribute('aria-label') || card.textContent] : [];
    }));
    expect(overflowingLabels).toEqual([]);
    await picker.getByRole('radio', { name: /^Komunitas/ }).focus();
    await picker.getByRole('radio', { name: /^Komunitas/ }).press('End');
    await expect(page.getByText('Pendaftaran Lainnya', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ganti tipe organisasi' }).click();
    await expect(picker).toBeVisible();
    await picker.getByRole('radio', { name: /^Komunitas/ }).click();
    await expect(page.getByLabel(/Nama komunitas/)).toBeVisible();
  });

  test(`pilihan organisasi tetap terlihat setelah ganti tipe pada desktop ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.route('**/api/v1/**', async route => {
      const apiPath = new URL(route.request().url()).pathname.replace('/api/v1', '');
      const data = apiPath === '/areas' ? { areas: [], photos: [] }
        : apiPath.startsWith('/albums') ? { albums: [], photos: [] }
          : apiPath === '/instagram' ? { posts: [] }
            : apiPath.startsWith('/settings/') ? null : [];
      await route.fulfill({ json: { success: true, data } });
    });
    await page.goto(path);
    const picker = page.getByRole('radiogroup', { name: /Tipe organisasi/ });
    await picker.scrollIntoViewIfNeeded();
    await picker.getByRole('radio', { name: /^Komunitas/ }).click();
    await expect(page.getByText('Pendaftaran Komunitas', { exact: true })).toBeVisible();
    await expect.poll(() => picker.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Ganti tipe organisasi' }).click();
    await expect.poll(() => picker.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(0);
    await picker.getByRole('radio', { name: /^Komunitas/ }).click();
    await expect(page.getByLabel(/Nama komunitas/)).toBeVisible();
    await expect.poll(() => picker.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(0);
  });
}
