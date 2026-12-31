import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyPage from '../TenantSurveyPage';
import { apiGet } from '../../../lib/rest';
import type { TenantEventSurvey } from '../../../types';

const state = vi.hoisted(() => ({ surveys: [] as TenantEventSurvey[] }));
vi.mock('../../../hooks/useTenantSurveys', () => ({
  useTenantSurveys: () => ({
    surveys: state.surveys, isLoading: false, error: null, refreshError: null,
    refreshSurveys: vi.fn(), createSurvey: vi.fn(), editSurvey: vi.fn(),
    submit: vi.fn(), review: vi.fn(), remove: vi.fn(), reopen: vi.fn(),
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
const draft: TenantEventSurvey = {
  id: 'survey-1', eventId: event.id, tenantUserId: 'u1', tenantName: 'Tenant Uji',
  tenantOrganization: '', tenantEmail: '', tenantPhone: '', businessCategory: null,
  businessSubcategory: '', feedbackComment: '', improvementSuggestion: '', status: 'draft',
  submittedAt: null, reviewedBy: null, reviewedAt: null, reviewNotes: '',
  createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z',
  namaGerai: 'Gerai Uji', lokasiZona: 'Lantai 1', kategori: 'Fashion & Aksesoris',
  kenaikanTraffic: 'Sedikit Naik', kenaikanSales: '< 10%', tenantId: 'mid-1',
};

beforeEach(() => {
  state.surveys = [draft];
  vi.mocked(apiGet).mockReset();
  vi.mocked(apiGet).mockImplementation(async (path) => path === '/auth/me'
    ? { success: true, user: { id: 'u1' } } as never
    : { is_active: false } as never);
});

describe('TenantSurveyPage — gate aksi tulis demo (O-6)', () => {
  it('demo (canWrite=false) tidak melihat Buat, Ubah, maupun Kirim', () => {
    render(<MemoryRouter><TenantSurveyPage events={[event]} isAdmin={false} canWrite={false} canViewAnalytics={false} /></MemoryRouter>);

    expect(screen.queryByRole('button', { name: /Buat penilaian mandiri/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ubah$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Kirim$/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /^Detail$/ })[0]!);
    expect(screen.queryByRole('button', { name: /^Ubah$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Kirim$/ })).not.toBeInTheDocument();
  });

  it('eo_tenant (canWrite=true, isAdmin=false) tetap melihat aksi tulis', () => {
    render(<MemoryRouter><TenantSurveyPage events={[event]} isAdmin={false} canWrite canViewAnalytics={false} /></MemoryRouter>);

    expect(screen.getByRole('button', { name: /Buat penilaian mandiri/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Ubah$/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Kirim$/ }).length).toBeGreaterThan(0);
  });
});
