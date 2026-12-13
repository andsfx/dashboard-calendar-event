import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyResultsPage from '../TenantSurveyResultsPage';

vi.mock('../../pdf/PdfExportOptionsModal', () => ({
  PdfExportOptionsModal: (props: { isOpen: boolean; onClose: () => void }) => (
    <div data-testid="survey-pdf-export-modal" data-open={String(props.isOpen)}>
      <button type="button" onClick={props.onClose}>Tutup Export</button>
    </div>
  ),
}));

vi.mock('../../../hooks/useTenantSurveys', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../hooks/useTenantSurveys')>();
  return {
    ...actual,
    useTenantSurveys: () => ({
      surveys: [{
        id: 's-1', eventId: 'ev-1', namaGerai: 'Gerai A', lokasiZona: 'Lantai 1',
        kategori: 'F&B', kenaikanTraffic: 'Naik', kenaikanSales: '> 50%',
        feedbackTeks: 'Bagus', status: 'reviewed', createdAt: '2026-08-02T00:00:00Z',
      }],
      isLoading: false,
      error: null,
      refreshSurveys: vi.fn(),
    }),
  };
});

vi.mock('../../../utils/domainApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../utils/domainApi')>();
  return {
    ...actual,
    fetchPublicTenantRoster: vi.fn(async () => []),
  };
});

describe('TenantSurveyResultsPage — modal ekspor tetap ter-mount setelah ditutup (P1-29)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tetap me-mount PdfExportOptionsModal dengan isOpen=false setelah ditutup', async () => {
    render(
      <MemoryRouter>
        <TenantSurveyResultsPage events={[]} canExport publicMode />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('survey-pdf-export-modal')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Ekspor PDF/i }));
    await waitFor(() => {
      expect(screen.getByTestId('survey-pdf-export-modal')).toHaveAttribute('data-open', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Export' }));
    expect(screen.getByTestId('survey-pdf-export-modal')).toHaveAttribute('data-open', 'false');
  });
});
