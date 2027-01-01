import { test, expect } from '@playwright/test';
import { setupSurveyApiMocks, MOCK_EVENT } from './helpers';

test.describe('Tenant Survey — Public Flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupSurveyApiMocks(page);
  });

  test('load form — render event banner + 3 sections', async ({ page }) => {
    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);

    await expect(page.getByRole('heading', { name: MOCK_EVENT.acara })).toBeVisible();
    await expect(page.getByText('Penilaian mandiri tenant')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Bagian 1: Informasi tenant' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Evaluasi kunjungan.*penjualan/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bagian 3: Umpan balik' })).toBeVisible();

    await expect(page.getByRole('button', { name: /Kirim survei/ })).toBeVisible();
  });

  test('submit button disabled when required fields empty', async ({ page }) => {
    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);
    await expect(page.getByRole('heading', { name: MOCK_EVENT.acara })).toBeVisible();

    // Submit button should be disabled and styled as grey
    const submitBtn = page.locator('button[type="submit"]');
    await expect(submitBtn).toBeVisible();
    await expect(submitBtn).toBeDisabled();

    // Progress shows 0/5 (pick-from-list: tenant counts only after select)
    await expect(page.getByText('0% selesai')).toBeVisible();
    await expect(page.getByText('0 dari 5 field wajib terisi')).toBeVisible();
  });

  test('fill + submit — success screen appears', async ({ page }) => {
    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);
    await expect(page.getByRole('heading', { name: MOCK_EVENT.acara })).toBeVisible();

    // Section 1: Nama tenant — pick from MID list (not free-text)
    await page.getByPlaceholder('Cari lalu pilih tenant dari daftar').fill('Kopi Metmal');
    await page.getByRole('option', { name: /Kopi Metmal/ }).click();

    // Lokasi — auto-filled from tenant, verify or select manually
    const lokasiSelect = page.locator('#tenant-survey-lokasi');
    if (!(await lokasiSelect.inputValue())) {
      await lokasiSelect.selectOption('Lantai Dasar');
    }

    // Kategori — auto-filled, verify or click
    const kategoriRadio = page.locator('input[type="radio"][value="Food & Beverage (F&B)"]');
    if (!(await kategoriRadio.isChecked())) {
      await kategoriRadio.check();
    }

    // Section 2: Traffic — click label containing 'Signifikan'
    await page.locator('label', { hasText: 'Signifikan' }).click();

    // Section 2: Sales — click label containing '10% - 30%'
    await page.locator('label', { hasText: '10% - 30%' }).click();

    // Submit
    await page.getByRole('button', { name: /Kirim survei/ }).click();

    // Success screen
    await expect(page.getByRole('heading', { name: 'Survei terkirim!' })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Terima kasih/)).toBeVisible();
  });

  test('duplicate detection — already submitted shows duplicate screen', async ({ page }) => {
    await setupSurveyApiMocks(page, { alreadySubmitted: true });

    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);

    await expect(page.getByRole('heading', { name: 'Kamu sudah mengisi survei', exact: true })).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Kamu sudah pernah mengirim penilaian mandiri untuk event/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Kirim survei/ })).toHaveCount(0);
  });

  test('progress bar — updates as fields are filled', async ({ page }) => {
    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);
    await expect(page.getByRole('heading', { name: MOCK_EVENT.acara })).toBeVisible();

    // Initial: 0%
    await expect(page.getByText('0% selesai')).toBeVisible();

    // Fill nama_gerai via pick-from-list
    await page.getByPlaceholder('Cari lalu pilih tenant dari daftar').fill('Kopi Metmal');
    await page.getByRole('option', { name: /Kopi Metmal/ }).click();

    // After select + auto-filled lokasi + kategori = 3/5
    await expect(page.getByText(/3 dari 5/)).toBeVisible({ timeout: 3000 });

    // Fill traffic
    await page.locator('label', { hasText: 'Signifikan' }).click();
    await expect(page.getByText(/4 dari 5/)).toBeVisible();

    // Fill sales
    await page.locator('label', { hasText: '10% - 30%' }).click();
    await expect(page.getByText('100% selesai')).toBeVisible();
  });

  test('TenantSearchSelect — search + auto-fill lokasi and kategori, PIC manual', async ({ page }) => {
    // PIC TIDAK boleh di-auto-fill: backend /tenant/tenant-detail tidak lagi
    // mengirim pic/picTelp (P0 anti-PII). Form juga tidak boleh memanggil
    // endpoint itu saat tenant dipilih.
    const detailRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/tenant/tenant-detail')) detailRequests.push(req.url());
    });

    await page.goto(`/tenant-survey/${MOCK_EVENT.id}`);
    await expect(page.getByRole('heading', { name: MOCK_EVENT.acara })).toBeVisible();

    // Type query (min 2 chars)
    const searchInput = page.getByPlaceholder('Cari lalu pilih tenant dari daftar');
    await searchInput.fill('Kopi');
    await searchInput.focus();

    // Dropdown appears with matching tenant
    await expect(page.getByRole('option', { name: /Kopi Metmal/ })).toBeVisible({ timeout: 3000 });

    // Select tenant
    await page.getByRole('option', { name: /Kopi Metmal/ }).click();

    // Auto-fill: lokasi should be 'Lantai Dasar' (floor LTB → Lantai Dasar)
    await expect(page.locator('#tenant-survey-lokasi')).toHaveValue('Lantai Dasar');

    // Auto-fill: kategori should be checked
    await expect(page.locator('input[type="radio"][value="Food & Beverage (F&B)"]')).toBeChecked();

    // PIC tetap KOSONG setelah memilih tenant — tidak ada detail fetch/autofill.
    const picName = page.locator('#tenant-survey-pic-name');
    const picPhone = page.locator('#tenant-survey-pic-phone');
    await expect(picName).toHaveValue('');
    await expect(picPhone).toHaveValue('');
    expect(detailRequests).toHaveLength(0);

    // Manual entry tetap bisa dipakai dan nilainya bertahan.
    await picName.fill('Budi Santoso');
    await picPhone.fill('081234567890');
    await expect(picName).toHaveValue('Budi Santoso');
    await expect(picPhone).toHaveValue('081234567890');
    expect(detailRequests).toHaveLength(0);
  });
});
