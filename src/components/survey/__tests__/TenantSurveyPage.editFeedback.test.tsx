import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyPage from '../TenantSurveyPage';
import { apiGet } from '../../../lib/rest';
import type { TenantEventSurvey } from '../../../types';

const state = vi.hoisted(() => ({
  surveys: [] as TenantEventSurvey[],
  editSurvey: vi.fn(),
  refreshSurveys: vi.fn(),
}));

vi.mock('../../../hooks/useTenantSurveys', () => ({
  useTenantSurveys: () => ({
    surveys: state.surveys,
    isLoading: false,
    error: null,
    refreshError: null,
    refreshSurveys: state.refreshSurveys,
    createSurvey: vi.fn(),
    editSurvey: state.editSurvey,
    submit: vi.fn(),
    review: vi.fn(),
    remove: vi.fn(),
    reopen: vi.fn(),
  }),
  useTenantSurveyAnalytics: () => ({ analytics: [], isLoading: false, error: null, refreshAnalytics: vi.fn() }),
  useTenantSurveyDuplicate: () => ({ duplicate: { alreadySubmitted: false }, isLoading: false, recheckDuplicate: vi.fn() }),
}));

vi.mock('../../../lib/rest', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/rest')>(),
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}));

vi.mock('../TenantSurveyForm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../TenantSurveyForm')>();
  return {
    ...actual,
    default: ({ onSubmit }: { onSubmit: (data: Record<string, unknown>, isDraft: boolean) => Promise<void> }) => (
      <button type="button" onClick={() => { void onSubmit({ nama_gerai: 'Gerai Uji' }, true); }}>
        Simpan Draft
      </button>
    ),
  };
});

const event = {
  id: 'evt-1', acara: 'Evaluasi Uji', tanggal: '6 Desember 2026', dateStr: '2026-12-06',
  lokasi: 'Atrium', eo: 'EO', status: 'ongoing' as const,
};

const draft: TenantEventSurvey = {
  id: 'survey-1', eventId: event.id, tenantUserId: 'u1', tenantName: 'Tenant Uji',
  tenantOrganization: '', tenantEmail: '', tenantPhone: '', businessCategory: null,
  businessSubcategory: '', feedbackComment: '', improvementSuggestion: '', status: 'draft',
  submittedAt: null, reviewedBy: null, reviewedAt: null, reviewNotes: '',
  createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z',
  namaGerai: 'Gerai Uji', lokasiZona: 'Lantai 1', kategori: 'Fashion & Aksesoris',
  kenaikanTraffic: 'Sedikit Naik', kenaikanSales: '< 10%', tenantId: 'mid-1',
};

function showPage() {
  return render(
    <MemoryRouter>
      <TenantSurveyPage events={[event]} isAdmin canViewAnalytics={false} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  state.surveys = [draft];
  state.editSurvey.mockReset();
  state.refreshSurveys.mockReset();
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiGet).mockImplementation(async (path) => path === '/auth/me'
    ? { success: true, user: { id: 'u1' } } as never
    : { is_active: false } as never);
});

describe('TenantSurveyPage — umpan balik edit survei (O-1)', () => {
  it('setelah edit tersimpan, kembali ke detail dan menampilkan pesan berhasil', async () => {
    state.editSurvey.mockResolvedValue({ ...draft, updatedAt: '2026-12-07T00:00:00Z' });
    showPage();

    fireEvent.click(screen.getAllByRole('button', { name: /^Ubah$/ })[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan Draft' }));

    expect(await screen.findByRole('status')).toHaveTextContent(/Draf survei tersimpan/i);
    expect(state.editSurvey).toHaveBeenCalledWith('survey-1', expect.objectContaining({ status: 'draft' }));
    expect(state.refreshSurveys).toHaveBeenCalled();
    // Kembali ke detail: tombol Detail/daftar tidak lagi ada di layar form.
    expect(screen.queryByRole('button', { name: 'Simpan Draft' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Kembali ke daftar$/ })).toBeInTheDocument();
  });

  it('membuka detail survei lain lewat daftar tidak membawa banner tersimpan dari edit sebelumnya', async () => {
    state.editSurvey.mockResolvedValue({ ...draft });
    state.surveys = [draft, { ...draft, id: 'survey-2', namaGerai: 'Gerai Lain' }];
    showPage();

    fireEvent.click(screen.getAllByRole('button', { name: /^Ubah$/ })[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan Draft' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/survei tersimpan/i);

    fireEvent.click(screen.getByRole('button', { name: /^Kembali ke daftar$/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Detail$/ })[1]!);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('duplikat saat edit menampilkan keadaan duplikat, bukan diam di form', async () => {
    state.editSurvey.mockRejectedValue(new Error('Survei untuk event ini sudah pernah dikirim (23505)'));
    showPage();

    fireEvent.click(screen.getAllByRole('button', { name: /^Ubah$/ })[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan Draft' }));

    await waitFor(() => {
      expect(screen.getByText(/sudah mengisi survei/i)).toBeInTheDocument();
      expect(screen.getByText(/sudah pernah dikirim/i)).toBeInTheDocument();
    });
  });
});
