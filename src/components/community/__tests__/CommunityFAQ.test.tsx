import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CommunityFAQ } from '../CommunityFAQ'

describe('CommunityFAQ', () => {
  it('renders section heading', () => {
    render(<CommunityFAQ />)
    expect(screen.getByText('Masih penasaran? Ini jawaban singkatnya')).toBeInTheDocument()
  })

  it('renders all FAQ questions', () => {
    render(<CommunityFAQ />)
    expect(screen.getByText(/Beneran gratis\? Ada biaya tersembunyi\?/)).toBeInTheDocument()
    expect(screen.getByText(/Siapa saja yang boleh mengajukan acara\?/)).toBeInTheDocument()
    expect(screen.getByText(/Apakah Lead Sponsor berarti dapat dana tunai/)).toBeInTheDocument()
  })

  it('first FAQ is open by default', () => {
    render(<CommunityFAQ />)
    const firstAnswer = screen.getByText(/Tidak ada biaya sewa area dan fasilitas dasar yang disepakati/)
    expect(firstAnswer).toBeInTheDocument()
    expect(firstAnswer.closest('[role="region"]')).toHaveClass('faq-panel-open')
  })

  it('toggles FAQ answer on click', () => {
    render(<CommunityFAQ />)
    const secondQuestion = screen.getByText(/Apakah semua area otomatis dapat panggung/)
    fireEvent.click(secondQuestion)
    expect(screen.getByText(/Tidak semua area sama\. Panggung permanen/)).toBeInTheDocument()
  })

  it('closes open FAQ when clicking another', () => {
    render(<CommunityFAQ />)
    const firstAnswer = screen.getByText(/Tidak ada biaya sewa area dan fasilitas dasar yang disepakati/)
    const firstPanel = firstAnswer.closest('[role="region"]')
    expect(firstPanel).toHaveClass('faq-panel-open')

    const secondQuestion = screen.getByText(/Apakah semua area otomatis dapat panggung/)
    fireEvent.click(secondQuestion)

    expect(firstPanel).not.toHaveClass('faq-panel-open')
  })
})
