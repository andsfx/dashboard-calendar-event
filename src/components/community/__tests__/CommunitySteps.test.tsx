import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CommunitySteps } from '../CommunitySteps'

describe('CommunitySteps', () => {
  it('renders section heading', () => {
    render(<CommunitySteps />)
    expect(screen.getByText('Cuma 4 langkah biar acaramu tayang di sini')).toBeInTheDocument()
  })

  it('renders all 4 steps', () => {
    render(<CommunitySteps />)
    expect(screen.getByText('Kirim konsep acaramu')).toBeInTheDocument()
    expect(screen.getByText('Review tim Metmal Bekasi')).toBeInTheDocument()
    expect(screen.getByText('Jadwal resmi terkunci')).toBeInTheDocument()
    expect(screen.getByText('Hari H, acara jalan')).toBeInTheDocument()
  })

  it('renders step numbers', () => {
    render(<CommunitySteps />)
    expect(screen.getByText('01')).toBeInTheDocument()
    expect(screen.getByText('02')).toBeInTheDocument()
    expect(screen.getByText('03')).toBeInTheDocument()
    expect(screen.getByText('04')).toBeInTheDocument()
  })

  it('renders step descriptions', () => {
    render(<CommunitySteps />)
    expect(screen.getByText(/Pilih tipe organisasi, isi formulir, lalu tulis konsep/)).toBeInTheDocument()
    expect(screen.getByText(/Tim kami meninjau kecocokan konsep dan mengecek jadwal dalam 5 hari kerja/)).toBeInTheDocument()
  })
})
