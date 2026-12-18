import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GalleryIndexPage } from '../GalleryIndexPage';

vi.mock('../../components/modals/ExportPdfModal', () => ({
  ExportPdfModal: (props: { isOpen: boolean; onClose: () => void }) => (
    <div data-testid="gallery-pdf-export-modal" data-open={String(props.isOpen)}>
      <button type="button" onClick={props.onClose}>Tutup Export</button>
    </div>
  ),
}));

vi.mock('../../utils/domainApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/domainApi')>();
  return {
    ...actual,
    fetchAlbums: vi.fn(async () => [
      { id: 'alb-1', slug: 'alb-1', title: 'Album 1', description: '', coverUrl: '', eventDate: '2026-12-01', themeId: null, photos: [] },
    ]),
    fetchAnnualThemesPublic: vi.fn(async () => []),
  };
});

describe('GalleryIndexPage — modal ekspor tetap ter-mount setelah ditutup (P1-29)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tetap me-mount ExportPdfModal dengan isOpen=false setelah ditutup', async () => {
    render(
      <MemoryRouter>
        <GalleryIndexPage isDark={false} onToggleDark={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('gallery-pdf-export-modal')).toBeNull();

    const exportBtn = await screen.findByRole('button', { name: /Ekspor PDF|Unduh PDF/i });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-pdf-export-modal')).toHaveAttribute('data-open', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Export' }));

    expect(screen.getByTestId('gallery-pdf-export-modal')).toHaveAttribute('data-open', 'false');
  });
});
