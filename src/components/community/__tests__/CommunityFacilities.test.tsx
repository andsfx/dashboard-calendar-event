import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CommunityFacilities } from '../CommunityFacilities'

describe('CommunityFacilities', () => {
  it('renders section heading', () => {
    render(<CommunityFacilities />)
    expect(screen.getByText('Tinggal bawa konsep, perlengkapannya kami bantu siapkan')).toBeInTheDocument()
  })

  it('renders all 6 facility cards', () => {
    render(<CommunityFacilities />)
    expect(screen.getByText('Panggung & rangka latar')).toBeInTheDocument()
    expect(screen.getByText('Sound system 10.000 watt')).toBeInTheDocument()
    expect(screen.getByText('Lighting acara')).toBeInTheDocument()
    expect(screen.getByText('50 kursi penonton')).toBeInTheDocument()
    expect(screen.getByText('Pilihan area indoor & outdoor')).toBeInTheDocument()
    expect(screen.getByText('Meja juri')).toBeInTheDocument()
  })

  it('renders facility details', () => {
    render(<CommunityFacilities />)
    expect(screen.getByText(/Daya audio hingga 10.000 watt/)).toBeInTheDocument()
    expect(screen.getByText(/Tata cahaya di area panggung yang mendukung|Tata cahaya di area panggung untuk mendukung/)).toBeInTheDocument()
  })
})
