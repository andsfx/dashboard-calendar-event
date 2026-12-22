import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventsLandingPage } from '../EventsLandingPage';
import type { EventItem } from '../../types';

vi.mock('../../components/pdf/PdfExportOptionsModal', () => ({
  PdfExportOptionsModal: (props: { isOpen: boolean; onClose: () => void }) => (
    <div data-testid="events-pdf-export-modal" data-open={String(props.isOpen)}>
      <button type="button" onClick={props.onClose}>Tutup Export</button>
    </div>
  ),
}));

vi.mock('../../components/modals/CalendarSyncDialog', () => ({
  CalendarSyncDialog: () => null,
}));

const sampleEvent: EventItem = {
  id: 'ev-1',
  rowIndex: 1,
  dateStr: '2026-12-20',
  day: 'Minggu',
  tanggal: '20 Des 2026',
  jam: '10:00 - 12:00',
  acara: 'Acara Uji',
  lokasi: 'Atrium',
  eo: 'EO Uji',
  pic: 'PIC',
  phone: '08123456789',
  keterangan: '',
  month: 'Desember',
  status: 'upcoming',
  category: 'Umum',
  categories: ['Umum'],
  priority: 'medium',
  eventModel: 'free',
  eventNominal: '',
  eventModelNotes: '',
};

describe('EventsLandingPage — modal ekspor tetap ter-mount setelah ditutup (P1-29)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('tetap me-mount PdfExportOptionsModal dengan isOpen=false setelah ditutup', async () => {
    render(
      <MemoryRouter>
        <EventsLandingPage
          isDark={false}
          onToggleDark={vi.fn()}
          events={[sampleEvent]}
          areas={[]}
          themes={[]}
          holidays={[]}
          isLoading={false}
          error={null}
          onRetry={vi.fn()}
          onDetail={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('events-pdf-export-modal')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /Unduh jadwal event sebagai PDF/i })[0]!);
    await waitFor(() => {
      expect(screen.getByTestId('events-pdf-export-modal')).toHaveAttribute('data-open', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tutup Export' }));
    expect(screen.getByTestId('events-pdf-export-modal')).toHaveAttribute('data-open', 'false');
  });
});
