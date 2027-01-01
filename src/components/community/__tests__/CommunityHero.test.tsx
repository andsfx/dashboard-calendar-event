import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@testing-library/jest-dom'
import { CommunityHero } from '../CommunityHero'
import type { EventItem } from '../../../types'

describe('CommunityHero', () => {
  it('menyorot venue dan area tanpa menjanjikan gratis di judul', () => {
    render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    )
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Bikin acaramu di venue & area Metmal Bekasi')
    expect(heading).not.toHaveTextContent(/gratis/i)
    const highlight = screen.getByText('venue & area')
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
    expect(screen.getByRole('link', { name: 'Ajukan event' })).toHaveAttribute('href', '/daftar')
    expect(screen.getByText('Intip Jadwal Event')).toBeInTheDocument()
  })

  it('renders quick stats', () => {
    render(
      <MemoryRouter>
        <CommunityHero />
      </MemoryRouter>,
    )
    expect(screen.getByText('Pilihan area & venue tanpa biaya sewa (sesuai review)')).toBeInTheDocument()
    expect(screen.getByText(/Dukungan venue dan promosi tanpa biaya sewa tersedia sesuai review tim dan ketersediaan jadwal/)).toBeInTheDocument()
    expect(screen.getByText('Sound system hingga 10.000 watt')).toBeInTheDocument()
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
    expect(screen.getByText('1.234+ Event komunitas sudah digelar di sini')).toBeInTheDocument()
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

  it('membedakan kegagalan tanpa statistik, percobaan ulang, dan jadwal kosong', () => {
    const error = 'Jadwal belum bisa dimuat.'
    const { rerender } = render(<MemoryRouter><CommunityHero error={error} /></MemoryRouter>)
    expect(screen.getByRole('alert')).toHaveTextContent(error)
    expect(screen.queryByText(/Belum ada acara hari ini/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument()

    rerender(<MemoryRouter><CommunityHero isLoading error={error} stats={{ completed: 0 }} /></MemoryRouter>)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/0 Event komunitas|Belum ada acara hari ini/)).not.toBeInTheDocument()

    rerender(<MemoryRouter><CommunityHero stats={{ completed: 0 }} /></MemoryRouter>)
    expect(screen.getByText(/Belum ada acara hari ini/)).toBeInTheDocument()
    expect(screen.getByText(/0 Event komunitas/)).toBeInTheDocument()
  })

  it('renders a plain "0", not "0+", when completed is zero', () => {
    // Konsisten dengan CommunitySocialProof: satu keadaan, satu representasi.
    render(
      <MemoryRouter>
        <CommunityHero stats={{ completed: 0 }} />
      </MemoryRouter>,
    )
    expect(screen.getByText('0 Event komunitas sudah digelar di sini')).toBeInTheDocument()
    expect(screen.queryByText(/0\+/)).not.toBeInTheDocument()
  })
})
