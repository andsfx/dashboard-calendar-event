import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import type { EventItem, PhotoAlbum } from '../../../types';
import { CommunityUpcomingEvents } from '../CommunityUpcomingEvents';

function event(id: string, acara: string, dateStr: string, posterUrl = ''): EventItem {
  return {
    id,
    rowIndex: 1,
    tanggal: new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${dateStr}T00:00:00Z`)),
    dateStr,
    day: 'Senin',
    jam: '',
    acara,
    lokasi: '',
    eo: '',
    pic: '',
    phone: '',
    keterangan: '',
    month: 'Desember',
    status: 'upcoming',
    category: 'Umum',
    categories: ['Umum'],
    priority: 'medium',
    eventModel: '',
    eventNominal: '',
    eventModelNotes: '',
    isMultiDay: false,
    dayTimeSlots: [],
    eventType: 'single',
    recurrenceGroupId: '',
    isRecurring: false,
    posterUrl,
    organizationId: '',
  };
}

function album(eventId: string, coverPhotoUrl: string): PhotoAlbum {
  return {
    id: `album-${eventId}`,
    name: `Album ${eventId}`,
    slug: `album-${eventId}`,
    description: '',
    eventDate: '',
    coverPhotoUrl,
    sortOrder: 0,
    eventId,
    lokasi: '',
    themeId: '',
  };
}

function renderEvents(events: EventItem[], albums: PhotoAlbum[] = []) {
  return render(
    <MemoryRouter>
      <CommunityUpcomingEvents events={events} albums={albums} />
    </MemoryRouter>,
  );
}

const featured = event('featured', 'Event utama', '2026-12-05');

describe('thumbnail kartu event pendamping', () => {
  it('renders the supplied poster for the same companion event', () => {
    const companion = event('companion', 'Event pendamping', '2026-12-07', 'https://cdn/poster.jpg');
    renderEvents([featured, companion], [album('different-event', 'https://cdn/unrelated.jpg')]);

    const image = document.querySelector('img[src="https://cdn/poster.jpg"]');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveAttribute('width', '80');
    expect(image).toHaveAttribute('height', '80');
    expect(document.querySelector('img[src="https://cdn/unrelated.jpg"]')).not.toBeInTheDocument();
  });

  it('shows an event-specific calendar tile when no matching image exists', () => {
    const longTitle = 'Lokakarya Komunitas Kreatif dengan Judul yang Panjang Sekali';
    const companion = event('companion', longTitle, '2026-12-07');
    renderEvents([featured, companion], [album('different-event', 'https://cdn/unrelated.jpg')]);

    expect(screen.getByRole('img', { name: 'Tanggal acara: 7 Desember 2026' })).toBeInTheDocument();
    expect(screen.getByText('7', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText(longTitle)).toBeInTheDocument();
    expect(document.querySelector('img[src="https://cdn/unrelated.jpg"]')).not.toBeInTheDocument();
  });

  it('uses the cover from an album explicitly associated with that event and declares 80px dimensions', () => {
    const companion = event('companion', 'Event pendamping', '2026-12-07');
    renderEvents([featured, companion], [album('different-event', 'https://cdn/unrelated.jpg'), album('companion', 'https://cdn/companion.jpg')]);

    const image = document.querySelector('img[src="https://cdn/companion.jpg"]');
    expect(image).toHaveAttribute('width', '80');
    expect(image).toHaveAttribute('height', '80');
    expect(document.querySelector('img[src="https://cdn/unrelated.jpg"]')).not.toBeInTheDocument();
  });

  it('uses the same event album after its supplied poster fails, then falls back to its date if both fail', () => {
    const companion = event('companion', 'Event pendamping', '2026-12-07', 'https://cdn/broken-poster.jpg');
    renderEvents([featured, companion], [album('companion', 'https://cdn/companion.jpg')]);

    fireEvent.error(document.querySelector('img[src="https://cdn/broken-poster.jpg"]')!);
    expect(document.querySelector('img[src="https://cdn/companion.jpg"]')).toBeInTheDocument();

    fireEvent.error(document.querySelector('img[src="https://cdn/companion.jpg"]')!);
    expect(screen.getByRole('img', { name: 'Tanggal acara: 7 Desember 2026' })).toBeInTheDocument();
    expect(document.querySelectorAll('img')).toHaveLength(0);
  });

  it('resets a failed-image state when the event image changes', () => {
    const first = event('companion', 'Event pendamping', '2026-12-07', 'https://cdn/first.jpg');
    const { rerender } = renderEvents([featured, first]);

    fireEvent.error(document.querySelector('img[src="https://cdn/first.jpg"]')!);
    expect(screen.getByRole('img', { name: 'Tanggal acara: 7 Desember 2026' })).toBeInTheDocument();

    const updated = event('companion', 'Event pendamping diperbarui', '2026-12-08', 'https://cdn/second.jpg');
    rerender(
      <MemoryRouter>
        <CommunityUpcomingEvents events={[featured, updated]} albums={[]} />
      </MemoryRouter>,
    );

    expect(document.querySelector('img[src="https://cdn/second.jpg"]')).toHaveAttribute('width', '80');
    expect(screen.getByText('Event pendamping diperbarui')).toBeInTheDocument();
  });
});
