import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@testing-library/jest-dom'
import { CommunityRegistrationForm } from '../CommunityRegistrationForm'
import * as domainApi from '../../../utils/domainApi'
import { ApiError } from '../../../lib/rest'

vi.mock('../../../utils/domainApi', () => ({
  submitCommunityRegistration: vi.fn(),
  uploadRegistrationAttachment: vi.fn(),
}))

function renderForm() {
  return render(<MemoryRouter><CommunityRegistrationForm /></MemoryRouter>)
}

function futureIso(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

describe('CommunityRegistrationForm', () => {
  function clickCommunityType() {
    fireEvent.click(screen.getByText('Komunitas'))
  }

  /** Isi semua field wajib skema aktual supaya submit bisa lolos validasi. */
  async function fillRequiredFields() {
    fireEvent.change(await screen.findByLabelText(/Nama komunitas/), { target: { value: 'Test Community' } })
    fireEvent.change(screen.getByLabelText(/Tipe komunitas/), { target: { value: 'Musik' } })
    fireEvent.change(screen.getByLabelText(/Nama lengkap PIC/), { target: { value: 'John Doe' } })
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp PIC/), { target: { value: '08123456789' } })
    fireEvent.change(screen.getByLabelText(/Alamat email PIC/), { target: { value: 'john@example.com' } })
    fireEvent.change(screen.getByLabelText(/Rencana tanggal acara/), { target: { value: futureIso(10) } })
    fireEvent.change(screen.getByLabelText(/Deskripsi & konsep acara/), {
      target: { value: 'Kelas musik terbuka untuk warga sekitar dengan panggung kecil.' },
    })
  }

  it('renders form heading', () => {
    renderForm()
    expect(screen.getByRole('heading', { name: 'Ajukan acaramu di Metmal Bekasi' })).toBeInTheDocument()
  })

  it('shows the type hint until an organization type is picked', () => {
    renderForm()
    const hint = 'Pilih salah satu tipe organisasimu di atas untuk membuka formulir (pengisian cuma sekitar 3 menit).'
    expect(screen.getByText(hint)).toBeInTheDocument()
    clickCommunityType()
    expect(screen.queryByText(hint)).not.toBeInTheDocument()
  })

  it('renders all required form fields after type selection', () => {
    renderForm()
    clickCommunityType()
    expect(screen.getByLabelText(/Nama komunitas/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Nama lengkap PIC/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Nomor WhatsApp PIC/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Alamat email PIC/)).toBeInTheDocument()
  })

  it('renders the submit button', () => {
    renderForm()
    expect(screen.getByText('Kirim pengajuan event')).toBeInTheDocument()
  })

  it('shows a summary alert and does not submit when a required field is empty', async () => {
    // Regression: `noValidate` plus a validator that never read typeSpecificData
    // let the request go out with community_type:"" while "Tipe Komunitas *"
    // sat empty in the UI.
    renderForm()
    clickCommunityType()

    fireEvent.change(await screen.findByLabelText(/Nama komunitas/), { target: { value: 'Test Community' } })
    fireEvent.change(screen.getByLabelText(/Nama lengkap PIC/), { target: { value: 'John Doe' } })
    fireEvent.change(screen.getByLabelText(/Nomor WhatsApp PIC/), { target: { value: '08123456789' } })
    // "Tipe Komunitas", email, tanggal, dan konsep sengaja dikosongkan.

    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!)

    expect(await screen.findByText('Tipe komunitas wajib diisi.')).toBeInTheDocument()
    expect(screen.getByText(/Ada beberapa bagian yang perlu dilengkapi/)).toBeInTheDocument()
    expect(domainApi.submitCommunityRegistration).not.toHaveBeenCalled()
    expect(screen.queryByText('Pengajuan acaramu sudah masuk ke tim Metmal Bekasi!')).not.toBeInTheDocument()
  })

  it('submits form successfully and shows the returned reference code', async () => {
    vi.mocked(domainApi.submitCommunityRegistration).mockResolvedValue({ id: 'crg_abc123' })
    renderForm()
    clickCommunityType()
    await fillRequiredFields()

    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!)

    await waitFor(() => {
      expect(screen.getByText('Pengajuan acaramu sudah masuk ke tim Metmal Bekasi!')).toBeInTheDocument()
    })
    expect(screen.getByText('crg_abc123')).toBeInTheDocument()
    expect(screen.getByText('Pengajuan Diterima')).toBeInTheDocument()
  })

  it('shows a recovery message naming the problem on network failure', async () => {
    vi.mocked(domainApi.submitCommunityRegistration).mockRejectedValue(new Error('Network error'))
    renderForm()
    clickCommunityType()
    await fillRequiredFields()

    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!)

    await waitFor(() => {
      expect(screen.getByText(/Sepertinya koneksi ke server sedang terganggu/)).toBeInTheDocument()
    })
    // Retry affordance: the submit button stays usable and data is preserved.
    expect(screen.getByText('Kirim pengajuan event')).toBeEnabled()
    expect(screen.getByLabelText(/Nama komunitas/)).toHaveValue('Test Community')
  })

  it('names an already-submitted conflict instead of a generic failure', async () => {
    vi.mocked(domainApi.submitCommunityRegistration).mockRejectedValue(
      new ApiError('conflict', '409'),
    )
    renderForm()
    clickCommunityType()
    await fillRequiredFields()

    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!)

    await waitFor(() => {
      expect(screen.getByText(/Pengajuan serupa sudah pernah masuk/)).toBeInTheDocument()
    })
  })

  /**
   * Presign lampiran dibatasi 10/15 menit dan membalas 429. Sebelumnya catch
   * unggahan menelan semua galat sebagai "koneksi terganggu"; rate limit harus
   * tampil sebagai rate limit dan isian tetap utuh untuk dicoba ulang.
   */
  it('keeps a rate-limited attachment upload as a rate error, not a network error', async () => {
    vi.mocked(domainApi.uploadRegistrationAttachment).mockRejectedValue(
      new ApiError('rate limit', '429'),
    )
    vi.mocked(domainApi.submitCommunityRegistration).mockClear()
    renderForm()
    clickCommunityType()
    await fillRequiredFields()

    const fileInput = document.getElementById('reg-proposal') as HTMLInputElement
    fireEvent.change(fileInput, {
      target: { files: [new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' })] },
    })

    fireEvent.submit(screen.getByText('Kirim pengajuan event').closest('form')!)

    await waitFor(() => {
      expect(screen.getByText('Pengajuan dikirim terlalu cepat')).toBeInTheDocument()
    })
    expect(screen.queryByText(/Sepertinya koneksi ke server sedang terganggu/)).not.toBeInTheDocument()
    expect(domainApi.submitCommunityRegistration).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/Nama komunitas/)).toHaveValue('Test Community')
  })

  /**
   * Subtree lampiran hanya dirender setelah tipe organisasi dipilih, jadi audit
   * halaman awal tidak pernah melihatnya. `sr-only` tidak mengeluarkan input
   * berkas dari pohon akses: tanpa `htmlFor`/`aria-describedby`, pembaca layar
   * mengumumkan kontrol tanpa nama dan galat validasi tidak terbaca.
   */
  it('menghubungkan label, hint, dan galat lampiran lewat ARIA', () => {
    renderForm()
    clickCommunityType()

    const input = document.getElementById('reg-proposal') as HTMLInputElement
    expect(input).toBeTruthy()
    expect(screen.getByLabelText(/Lampiran Proposal Event/)).toBe(input)
    expect(input).toHaveAttribute('aria-describedby', 'reg-proposal-hint')
    expect(document.getElementById('reg-proposal-hint')).toBeTruthy()
    expect(input).not.toHaveAttribute('aria-invalid', 'true')

    fireEvent.change(input, {
      target: { files: [new File(['x'], 'salah.txt', { type: 'text/plain' })] },
    })

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'reg-proposal-error')
    const error = document.getElementById('reg-proposal-error')
    expect(error).toHaveAttribute('role', 'alert')
    expect(error).toHaveTextContent(/Format file belum didukung/)
  })
})
