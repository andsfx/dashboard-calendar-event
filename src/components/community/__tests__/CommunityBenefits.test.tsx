import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { MemoryRouter } from 'react-router-dom'
import { CommunityBenefits } from '../CommunityBenefits'

function renderWithRouter() {
  return render(
    <MemoryRouter>
      <CommunityBenefits />
    </MemoryRouter>,
  )
}

describe('CommunityBenefits', () => {
  it('renders section heading', () => {
    renderWithRouter()
    expect(screen.getByText('Kenapa banyak yang pilih bikin acara di Metmal Bekasi')).toBeInTheDocument()
  })

  it('renders all benefit cards', () => {
    renderWithRouter()
    expect(screen.getByText('Dibantu promosi')).toBeInTheDocument()
    expect(screen.getByText('Jejaring & kolaborasi')).toBeInTheDocument()
    expect(screen.getByText('Area & fasilitas tanpa biaya sewa')).toBeInTheDocument()
  })

  it('renders benefit descriptions', () => {
    renderWithRouter()
    expect(screen.getByText(/Materi promosi dari acaramu kami bantu tayangkan/)).toBeInTheDocument()
  })

  it('renders support copy', () => {
    renderWithRouter()
    expect(screen.getByText(/Bukan cuma dapat tempat, acaramu juga ikut kami bantu ramaikan/)).toBeInTheDocument()
  })

  it('no longer carries the sponsor opportunity, which lives in its own section', () => {
    renderWithRouter()
    expect(screen.queryByText('Peluang Lead Sponsor')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Lihat peluang Lead Sponsor/ })).not.toBeInTheDocument()
  })
})
