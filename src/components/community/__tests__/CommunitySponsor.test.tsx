import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { MemoryRouter } from 'react-router-dom'
import { CommunitySponsor } from '../CommunitySponsor'

/**
 * Peluang sponsor dipisah dari Keuntungan pada 2026-11-29
 * (`docs/AUDIT-landing-prototype-2026-11-29.md` §3.4). Kontrak yang dikunci:
 * section sendiri dengan anchor `#sponsor`, dan CTA yang menuju rute `/sponsor`
 * yang sudah ada (bukan halaman baru).
 */
function renderWithRouter() {
  return render(
    <MemoryRouter>
      <CommunitySponsor />
    </MemoryRouter>,
  )
}

describe('CommunitySponsor', () => {
  it('renders its own section anchored at #sponsor', () => {
    const { container } = renderWithRouter()
    expect(container.querySelector('section#sponsor')).not.toBeNull()
  })

  it('renders the sponsor heading', () => {
    renderWithRouter()
    expect(screen.getByRole('heading', { name: 'Dukungan promosi sampai peluang Lead Sponsor' })).toBeInTheDocument()
  })

  it('links to the existing /sponsor route', () => {
    renderWithRouter()
    const link = screen.getByRole('link', { name: /Lihat peluang Lead Sponsor/ })
    expect(link).toHaveAttribute('href', '/sponsor')
  })

  it('states that sponsor support is reviewed and not automatic', () => {
    renderWithRouter()
    expect(screen.getByText(/bukan dana tunai dari mall\. Ketersediaannya mengikuti hasil review\./)).toBeInTheDocument()
  })
})
