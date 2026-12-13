import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyPage from '../TenantSurveyPage';
import { apiGet } from '../../../lib/rest';
import type { TenantEventSurvey } from '../../../types';

const state = vi.hoisted(() => ({ surveys: [] as TenantEventSurvey[], reopen: vi.fn() }));
vi.mock('../../../hooks/useTenantSurveys', () => ({
  useTenantSurveys: () => ({
    surveys: state.surveys, isLoading: false, error: null,
    refreshSurveys: vi.fn(), createSurvey: vi.fn(), editSurvey: vi.fn(),
    submit: vi.fn(), review: vi.fn(), remove: vi.fn(), reopen: state.reopen,
  }),
  useTenantSurveyAnalytics: () => ({ analytics: [], isLoading: false, error: null, refreshAnalytics: vi.fn() }),
  useTenantSurveyDuplicate: () => ({ duplicate: { alreadySubmitted: false }, isLoading: false, recheckDuplicate: vi.fn() }),
}));
vi.mock('../../../lib/rest', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/rest')>(),
  apiGet: vi.fn(), apiPost: vi.fn(),
}));

const event = {
  id: 'evt-1', acara: 'Evaluasi Uji', tanggal: '6 Desember 2026', dateStr: '2026-12-06',
  lokasi: 'Atrium', eo: 'EO', status: 'ongoing' as const,
};
const reviewed: TenantEventSurvey = {
  id: 'survey-1', eventId: event.id, tenantUserId: 'u1', tenantName: 'Tenant Uji',
  tenantOrganization: '', tenantEmail: '', tenantPhone: '', businessCategory: null,
  businessSubcategory: '', feedbackComment: '', improvementSuggestion: '', status: 'reviewed',
  submittedAt: '2026-12-06T00:00:00Z', reviewedBy: 'u1', reviewedAt: '2026-12-06T01:00:00Z',
  reviewNotes: 'Catatan tetap tersimpan', createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T01:00:00Z',
  namaGerai: 'Tenant Uji', lokasiZona: 'Lantai 1', kategori: 'Fashion & Aksesoris',
  kenaikanTraffic: 'Sedikit Naik', kenaikanSales: '< 10%', tenantId: 'mid-1',
};

const ubahButton = () => screen.queryByRole('button', { name: /^Ubah$/ });
const kirimButton = () => screen.queryByRole('button', { name: /^Kirim$/ });

function showPage(isSuperadmin = false) {
  return render(<MemoryRouter><TenantSurveyPage events={[event]} isAdmin isSuperadmin={isSuperadmin} canViewAnalytics={false} /></MemoryRouter>);
}
function showDetail() {
  fireEvent.click(screen.getAllByRole('button', { name: /^Detail$/ })[0]!);
}

beforeEach(() => {
  state.surveys = [reviewed];
  state.reopen.mockReset();
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiGet).mockImplementation(async (path) => path === '/auth/me'
    ? { success: true, user: { id: 'u1' } } as never
    : { is_active: false } as never);
});

describe('TenantSurveyPage — finalitas dan status konfigurasi', () => {
  it('tidak menawarkan edit, perbarui tinjauan, hapus, atau buka kembali untuk admin pada survey reviewed', () => {
    showPage();
    expect(ubahButton()).not.toBeInTheDocument();
    showDetail();
    expect(ubahButton()).not.toBeInTheDocument();
    expect(kirimButton()).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tinjauan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hapus$/ })).not.toBeInTheDocument();
  });

  it('membuka kembali hanya setelah konfirmasi superadmin dan mengembalikan aksi edit', async () => {
    state.reopen.mockResolvedValue({ ...reviewed, status: 'submitted', reviewedBy: null, reviewedAt: null });
    showPage(true);
    showDetail();
    fireEvent.click(screen.getByRole('button', { name: /Buka kembali tinjauan/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/catatan tinjauan tetap tersimpan/i)).toBeInTheDocument();
    expect(state.reopen).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: /^Buka kembali$/ }));
    expect(await screen.findByRole('button', { name: /^Ubah$/ })).toBeInTheDocument();
    expect(state.reopen).toHaveBeenCalledWith('survey-1');
    expect(screen.queryByRole('button', { name: /Buka kembali tinjauan/ })).not.toBeInTheDocument();
  });

  it('pembatalan konfirmasi tidak mengubah survey', async () => {
    showPage(true);
    showDetail();
    fireEvent.click(screen.getByRole('button', { name: /Buka kembali tinjauan/ }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Batal$/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(state.reopen).not.toHaveBeenCalled();
    expect(ubahButton()).not.toBeInTheDocument();
  });

  it('kegagalan reopen tetap mempertahankan survey final dan menampilkan galat', async () => {
    state.reopen.mockRejectedValue(new Error('Gagal membuka kembali tinjauan survey.'));
    showPage(true);
    showDetail();
    fireEvent.click(screen.getByRole('button', { name: /Buka kembali tinjauan/ }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Buka kembali$/ }));
    expect(await screen.findByText('Gagal membuka kembali tinjauan survey.')).toBeInTheDocument();
    expect(ubahButton()).not.toBeInTheDocument();
  });

  it('membedakan kegagalan konfigurasi dari nonaktif dan memuat ulang status', async () => {
    vi.mocked(apiGet).mockImplementation(async (path) => {
      if (path.startsWith('/tenant/config')) throw new Error('Tidak terhubung');
      return { success: true, user: null } as never;
    });
    showPage();
    expect(await screen.findByText(/Status survei belum terbaca/)).toBeInTheDocument();
    expect(screen.queryByText(/Survei nonaktif/)).not.toBeInTheDocument();
    vi.mocked(apiGet).mockResolvedValue({ is_active: true } as never);
    fireEvent.click(await screen.findByRole('button', { name: /Muat ulang status/ }));
    expect(await screen.findByText(/Survei aktif/)).toBeInTheDocument();
    expect(screen.queryByText(/Status survei belum terbaca/)).not.toBeInTheDocument();
  });
});
