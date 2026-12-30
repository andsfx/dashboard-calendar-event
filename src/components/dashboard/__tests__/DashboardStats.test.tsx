import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { DashboardStats } from '../DashboardStats'

describe('DashboardStats', () => {
  const mockStats = {
    total: 100,
    ongoing: 5,
    upcoming: 20,
    past: 75,
  }

  const attention = { draftCount: 2, pendingRegistrations: 1, pendingExhibitionLeads: 1, pendingTenantProposals: 0 }

  it('renders the actionable counts plus the reference pair', () => {
    render(<DashboardStats stats={mockStats} attention={attention} />)
    expect(screen.getByText('Perlu tindakan')).toBeInTheDocument()
    expect(screen.getByText('Sedang berlangsung')).toBeInTheDocument()
    expect(screen.getByText('Akan datang')).toBeInTheDocument()
    expect(screen.getByText('Total acara')).toBeInTheDocument()
    expect(screen.getByText('Selesai')).toBeInTheDocument()
  })

  it('orders the tiers: queue, then today, then the reference line', () => {
    render(<DashboardStats stats={mockStats} attention={attention} />)

    const follows = (first: HTMLElement, second: HTMLElement) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

    const lead = screen.getByText('Perlu tindakan')
    const ongoing = screen.getByText('Sedang berlangsung')
    const upcoming = screen.getByText('Akan datang')
    const reference = screen.getByText('Total acara')

    expect(follows(lead, ongoing)).toBe(true)
    expect(follows(ongoing, upcoming)).toBe(true)
    expect(follows(upcoming, reference)).toBe(true)
  })

  it('withholds the aggregate while registrations are loading', () => {
    render(<DashboardStats stats={mockStats} attention={{ ...attention, registrationsLoading: true }} />)
    expect(screen.getByText('Memuat antrean…')).toBeInTheDocument()
    expect(screen.queryByText('4')).not.toBeInTheDocument()
  })

  it('sums every human queue into the lead number', () => {
    render(<DashboardStats stats={mockStats} attention={attention} />)
    // 2 draft + 1 pendaftaran + 1 pengajuan pameran
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('drops the reference pair to one quiet line, not two metric cards', () => {
    const { container } = render(<DashboardStats stats={mockStats} attention={attention} />)

    expect(container.querySelectorAll('.wf-status-key > div')).toHaveLength(1)
    expect(container.querySelectorAll('.wf-reference')).toHaveLength(1)
    expect(screen.getByText('100')).toBeInTheDocument()
    expect(screen.getByText('75')).toBeInTheDocument()
  })

  it('does not repeat the queue breakdown sentence (that lives in the register)', () => {
    render(<DashboardStats stats={mockStats} attention={attention} />)
    expect(screen.queryByText(/draft menunggu dipublikasikan/)).not.toBeInTheDocument()
    expect(screen.queryByText(/pendaftaran komunitas menunggu review/)).not.toBeInTheDocument()
  })

  it('shows no queue tier at all when nothing is waiting', () => {
    render(<DashboardStats stats={mockStats} attention={{ draftCount: 0, pendingRegistrations: 0, pendingExhibitionLeads: 0, pendingTenantProposals: 0 }} />)
    expect(screen.queryByText('Perlu tindakan')).not.toBeInTheDocument()
    expect(screen.getByText('Sedang berlangsung')).toBeInTheDocument()
  })

  it('counts pending tenant collaboration proposals into the lead number', () => {
    render(<DashboardStats stats={mockStats} attention={{ draftCount: 1, pendingRegistrations: 0, pendingExhibitionLeads: 0, pendingTenantProposals: 3 }} />)
    // 1 draft + 3 pengajuan kolaborasi tenant
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('names the cause when the draft queue fails to load', () => {
    render(<DashboardStats stats={mockStats} attention={{ draftCount: 0, pendingRegistrations: 0, pendingExhibitionLeads: 0, pendingTenantProposals: 0, errors: [{ label: 'Draf event', message: 'Gagal memuat draft event.' }] }} />)
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getByText('Total belum lengkap')).toBeInTheDocument()
    expect(screen.getByText('Jumlah parsial')).toBeInTheDocument()
    expect(screen.getByTitle(/Gagal memuat draft event\./)).toBeInTheDocument()
  })

  it('shows the settled values directly, with no decorative count-up', () => {
    render(<DashboardStats stats={mockStats} attention={attention} />)
    // Values are real numbers immediately; nothing animates from 0.
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('20')).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('keeps the public compact summary to the two discovery counts', () => {
    render(<DashboardStats stats={mockStats} compact />)
    expect(screen.getByText('Akan datang')).toBeInTheDocument()
    expect(screen.getByText('Sedang berlangsung')).toBeInTheDocument()
    expect(screen.queryByText('Total acara')).not.toBeInTheDocument()
    expect(screen.queryByText('Perlu tindakan')).not.toBeInTheDocument()
  })
})
