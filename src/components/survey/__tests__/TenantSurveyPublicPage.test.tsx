import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mockFetchEvent = vi.fn();
const mockCheckDuplicate = vi.fn();
const mockSubmitSurvey = vi.fn();
const mockFetchTenants = vi.fn();

vi.mock('../../../utils/domainApi', () => ({
  fetchPublicTenantSurveyEvent: (...args: unknown[]) => mockFetchEvent(...args),
  checkPublicTenantSurveyDuplicate: (...args: unknown[]) => mockCheckDuplicate(...args),
  submitPublicTenantSurvey: (...args: unknown[]) => mockSubmitSurvey(...args),
  fetchPublicTenantDropdown: (...args: unknown[]) => mockFetchTenants(...args),
  fetchActiveTenants: (...args: unknown[]) => mockFetchTenants(...args),
}));

import TenantSurveyPublicPage from '../TenantSurveyPublicPage';

function renderSurveyPage() {
  return render(
    <MemoryRouter initialEntries={['/tenant-survey/ev-1']}>
      <Routes>
        <Route path="/tenant-survey/:eventId" element={<TenantSurveyPublicPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('TenantSurveyPublicPage — P1-26 field errors & P1-28 contrast', () => {
  beforeEach(() => {
    mockFetchEvent.mockResolvedValue({
      id: 'ev-1',
      acara: 'Festival Kuliner',
      tanggal: '2026-12-20',
      lokasi: 'Atrium',
      is_active: true,
    });
    mockCheckDuplicate.mockResolvedValue(false);
    mockSubmitSurvey.mockReset();
    mockFetchTenants.mockResolvedValue([
      { id: 't-1', name: 'Kedai Kopi', floor: '', lot: '10', category: '', status: 'active' },
    ]);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: [{ id: 't-1', name: 'Kedai Kopi', floor: '', lot: '10', category: '', status: 'active' }],
      }),
      text: async () => JSON.stringify({
        success: true,
        data: [{ id: 't-1', name: 'Kedai Kopi', floor: '', lot: '10', category: '', status: 'active' }],
      }),
    })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan error per-field untuk namaGerai saat submit tanpa memilih tenant', async () => {
    renderSurveyPage();

    const submitBtn = await screen.findByRole('button', { name: /Kirim survei/i });
    fireEvent.submit(submitBtn.closest('form')!);

    await waitFor(() => {
      const fieldErr = document.getElementById('tenant-survey-tenant-error');
      expect(fieldErr).toBeInTheDocument();
      expect(fieldErr).toHaveTextContent(/Pilih tenant dari daftar/i);
    });
  });

  it('menampilkan error per-field dan aria-invalid untuk lokasiZona, kategori, kenaikanTraffic, dan kenaikanSales', async () => {
    const user = userEvent.setup();
    renderSurveyPage();

    const searchInput = await screen.findByRole('combobox', { name: /Nama Tenant/i });
    await user.type(searchInput, 'Kedai');
    const option = await screen.findByRole('option', { name: /Kedai Kopi/i }, { timeout: 3000 });
    await user.click(option);

    const submitBtn = screen.getByRole('button', { name: /Kirim survei/i });
    fireEvent.submit(submitBtn.closest('form')!);

    await waitFor(() => {
      const lokasiSelect = document.getElementById('tenant-survey-lokasi');
      expect(lokasiSelect).toHaveAttribute('aria-invalid', 'true');
      const describedBy = lokasiSelect?.getAttribute('aria-describedby');
      expect(describedBy).toBe('tenant-survey-lokasi-error');
      expect(document.getElementById('tenant-survey-lokasi-error')).toBeInTheDocument();
    });

    // Semua error per-field muncul di samping ringkasan atas (minimal 2 kali: summary + field)
    expect(screen.getAllByText(/Pilih lokasi\/zona dari daftar yang tersedia\./i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Pilih kategori gerai dari daftar yang tersedia\./i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Pilih perkiraan kenaikan pengunjung dari daftar yang tersedia\./i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Pilih perkiraan kenaikan penjualan dari daftar yang tersedia\./i).length).toBeGreaterThanOrEqual(2);
  });

  it('tombol submit memakai token kontras --wf-accent-ink dan hover --wf-accent-hover', async () => {
    renderSurveyPage();

    const submitBtn = await screen.findByRole('button', { name: /Kirim survei/i });
    expect(submitBtn.className).toContain('text-[var(--wf-accent-ink)]');
    expect(submitBtn.className).not.toContain('text-white');
    expect(submitBtn.className).not.toContain('hover:bg-[var(--wf-accent)]');
  });
});
