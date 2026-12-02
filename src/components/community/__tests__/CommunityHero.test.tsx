import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@testing-library/jest-dom'
import { CommunityHero } from '../CommunityHero'
import { COMMUNITY_STAT_LABELS } from '../communityStats'
import type { EventItem } from '../../../types'

describe('CommunityHero', () => {
  it('renders main heading with the highlighted "tanpa biaya sewa"', () => {
    render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    )
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Panggung tanpa biaya sewa untuk acara kamu di Bekasi')
    const highlight = screen.getByText('tanpa biaya sewa')
    // Hero prototipe duduk di atas warm paper, bukan gradien gelap; aksen
    // memakai token `--wf-accent` (5,54:1 di atas page), bukan tosca-300.
    expect(highlight.className).toContain('--wf-accent')
  })

  it('renders CTA buttons', () => {
    render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    )
    expect(screen.getByText('Daftar event')).toBeInTheDocument()
    expect(screen.getByText('Lihat Jadwal Event')).toBeInTheDocument()
  })

  it('renders quick stats', () => {
    render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    )
    expect(screen.getByText('Tanpa biaya sewa (sesuai review)')).toBeInTheDocument()
    expect(screen.getByText('Sound system 10.000 watt')).toBeInTheDocument()
  })

  it('hanya menampilkan badge "Berlangsung" bila ada event yang sedang berjalan', () => {
    const ongoing: EventItem = {
      id: 'e1', rowIndex: 1, tanggal: '21 November 2026', dateStr: '2026-11-21',
      day: 'Sabtu', month: 'November 2026', jam: '10:00 - 12:00',
      acara: 'Event Berjalan', lokasi: 'Lt. 3', eo: 'EO', pic: 'PIC',
      phone: '0800', keterangan: '', status: 'ongoing', category: 'Umum',
      categories: ['Umum'], priority: 'medium', eventModel: '',
      eventNominal: '', eventModelNotes: '',
    };
    const { unmount } = render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    );
    // Tanpa event: klaim status tidak boleh muncul sama sekali (badge digate
    // `ongoingCount > 0`); label metrik papan tetap ada.
    expect(screen.getAllByText('Berlangsung')).toHaveLength(1);
    unmount();

    render(
      <MemoryRouter>
        <CommunityHero events={[ongoing]} />
      </MemoryRouter>,
    );
    expect(screen.getAllByText('Berlangsung')).toHaveLength(2);
  });

  it('renders hero image when provided', () => {
    const { container } = render(
      <MemoryRouter>
        <CommunityHero heroImageUrl="https://example.com/hero.jpg" />
      </MemoryRouter>,
    )
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', 'https://example.com/hero.jpg')
  })

  it('renders live completed count in the badge with a "+" suffix', () => {
    render(
      <MemoryRouter>
        <CommunityHero stats={{ completed: 1234 }} />
      </MemoryRouter>,
    )
    // Label dibaca dari sumber tunggal (C2) supaya tidak bisa menyimpang dari /events.
    expect(screen.getByText(`1.234+ ${COMMUNITY_STAT_LABELS.completed}`)).toBeInTheDocument()
  })

  it('shows a skeleton instead of "0 Event" while loading', () => {
    render(
      <MemoryRouter>
        <CommunityHero stats={{ completed: 0 }} isLoading />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/0 Event/)).not.toBeInTheDocument()
    expect(screen.queryByText(/100\+ Event/)).not.toBeInTheDocument()
  })

  it('renders a plain "0", not "0+", when completed is zero', () => {
    // Konsisten dengan CommunitySocialProof: satu keadaan, satu representasi.
    render(
      <MemoryRouter>
        <CommunityHero stats={{ completed: 0 }} />
      </MemoryRouter>,
    )
    expect(screen.getByText(`0 ${COMMUNITY_STAT_LABELS.completed}`)).toBeInTheDocument()
    expect(screen.queryByText(/0\+/)).not.toBeInTheDocument()
  })
})
