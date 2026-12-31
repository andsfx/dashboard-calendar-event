import '@testing-library/jest-dom';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import TenantSurveyList from '../TenantSurveyList';
import type { TenantEventSurvey } from '../../../types';

const survey: TenantEventSurvey = {
  id: 'survey-1', eventId: 'evt-1', tenantUserId: 'u1', tenantName: 'Tenant Uji',
  tenantOrganization: '', tenantEmail: '', tenantPhone: '', businessCategory: null,
  businessSubcategory: '', feedbackComment: '', improvementSuggestion: '', status: 'submitted',
  submittedAt: '2026-12-06T00:00:00Z', reviewedBy: null, reviewedAt: null, reviewNotes: '',
  createdAt: '2026-12-06T00:00:00Z', updatedAt: '2026-12-06T00:00:00Z',
  namaGerai: 'Gerai Uji', lokasiZona: 'Lantai 1', kategori: 'Fashion & Aksesoris',
  kenaikanTraffic: 'Sedikit Naik', kenaikanSales: '< 10%', tenantId: 'mid-1',
};

describe('TenantSurveyList — refreshError (O-9)', () => {
  it('menampilkan peringatan non-blocking dan tetap menampilkan data lama', () => {
    const onRefresh = vi.fn();
    render(
      <TenantSurveyList
        surveys={[survey]}
        events={[{ id: 'evt-1', acara: 'Evaluasi Uji', dateStr: '2026-12-06', status: 'ongoing' }]}
        isLoading={false}
        error={null}
        refreshError="Koneksi terputus"
        isAdmin
        onNewSurvey={vi.fn()}
        onEditDraft={vi.fn()}
        onEditSurvey={vi.fn()}
        onSubmitDraft={vi.fn()}
        onViewDetail={vi.fn()}
        onRefresh={onRefresh}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Data terbaru gagal dimuat/i);
    expect(screen.getAllByText('Gerai Uji').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Belum ada survei/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
