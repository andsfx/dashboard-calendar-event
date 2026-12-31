import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CommunitySocialProof } from '../CommunitySocialProof'

describe('CommunitySocialProof', () => {
  it('renders live numbers with a "+" suffix', () => {
    render(<CommunitySocialProof totalCompleted={12} totalOrganizers={34} />)
    expect(screen.getByText('12+')).toBeInTheDocument()
    expect(screen.getByText('34+')).toBeInTheDocument()
    expect(screen.queryByText('56+')).not.toBeInTheDocument()
    expect(screen.queryByText('Total event')).not.toBeInTheDocument()
  })

  it('formats thousands with id-ID grouping and "+" suffix', () => {
    render(<CommunitySocialProof totalCompleted={1234} />)
    expect(screen.getByText('1.234+')).toBeInTheDocument()
  })

  it('renders a plain "0" when a metric is zero (never "0+")', () => {
    render(<CommunitySocialProof totalCompleted={0} totalOrganizers={0} />)
    expect(screen.getAllByText('0')).toHaveLength(2)
    expect(screen.queryByText('0+')).not.toBeInTheDocument()
  })

  it('tidak menampilkan angka lama saat gagal dan menampilkan angka baru setelah pulih', () => {
    const error = 'Jadwal belum bisa dimuat.'
    const { rerender } = render(<CommunitySocialProof totalCompleted={12} error={error} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/statistik/i)
    expect(screen.queryByText('12+')).not.toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()

    rerender(<CommunitySocialProof isLoading error={error} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()

    rerender(<CommunitySocialProof totalCompleted={13} totalOrganizers={5} />)
    expect(screen.getByText('13+')).toBeInTheDocument()
    expect(screen.getByText('5+')).toBeInTheDocument()
  })

  it('shows a skeleton instead of numbers while loading', () => {
    render(<CommunitySocialProof totalCompleted={0} totalOrganizers={0} isLoading />)
    expect(screen.getByText('Event terlaksana')).toBeInTheDocument()
    expect(screen.queryByText('0+ Event terlaksana')).not.toBeInTheDocument()
    expect(screen.queryByText('Total event')).not.toBeInTheDocument()
    expect(document.querySelectorAll('.animate-pulse')).toHaveLength(2)
  })
})
