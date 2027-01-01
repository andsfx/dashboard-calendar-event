import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';
import type * as RouterDom from 'react-router-dom';

// ============================================================
// Viewer publik /letter/:id — judul & unduh mengikuti `docType`.
// Snapshot `pdf_base64` dipakai untuk iframe DAN unduh (T13); fallback render
// ulang harus memakai builder yang sesuai (SKE vs SIK), bukan selalu SKE.
// ============================================================

const get = vi.fn();
vi.mock('../../lib/rest', () => ({ apiGet: (...args: unknown[]) => get(...args) }));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof RouterDom>();
  return { ...actual, useParams: () => ({ id: 'ltr_1' }), useNavigate: () => vi.fn() };
});

vi.mock('../../components/nav/PublicSiteHeader', () => ({
  PublicSiteHeader: ({ actions }: { actions?: ReactNode }) => <header>{actions}</header>,
}));

const downloadLetterPdf = vi.fn();
const downloadSikPdf = vi.fn();
vi.mock('../../utils/letterPdfExport', () => ({ downloadLetterPdf: (...a: unknown[]) => downloadLetterPdf(...a) }));
vi.mock('../../utils/sikPdfExport', () => ({ downloadSikPdf: (...a: unknown[]) => downloadSikPdf(...a) }));

const downloadBlob = vi.fn();
vi.mock('../../lib/download', () => ({
  downloadBlob: (...a: unknown[]) => downloadBlob(...a),
  safeFileName: (s: string) => s || 'surat',
}));

import { PublicLetterViewer } from '../PublicLetterViewer';
import type { LetterDocument, LetterRequestItem } from '../../types';

const SKE: LetterRequestItem = {
  tanggalSurat: '2026-02-05', nomorSurat: '097/MMB/MKT.MC/II/2026',
  namaEO: 'PT. Kasih Karunia Film', penanggungJawab: 'Daniel Tito',
  alamatEO: 'Jl. Pelita no.18', namaEvent: 'Meet & Greet Film',
  lokasi: 'Area Metropolitan Mall Bekasi', hariTanggalPelaksanaan: '8 Februari 2026',
  waktuPelaksanaan: '10.00 - 17.00 WIB', nomorTelepon: '08118421227',
  hariTanggalLoading: '', waktuLoading: '', tempatSurat: 'Bekasi',
  menyetujuiNama: 'Daniel Tito', menyetujuiOrg: 'PT. Kasih Karunia Film',
  penandatanganNama: 'Rachael Ernest', penandatanganJabatan: 'Pimpinan Unit',
};

const SIK: LetterDocument = {
  tanggalSurat: '2026-01-30', nomorSurat: '097A/MMB/MKT.SIKI/2026',
  namaEO: 'PT. Kasih Karunia Film', penanggungJawab: 'Daniel Tito',
  nomorHp: '08118421227', jenisKegiatan: 'Loading & Unloading Meet & Greet Film',
  tanggalMulai: '8 Februari 2026', tanggalSelesai: '8 Februari 2026',
  waktu: '08.00 - 18.00', lokasi: 'Area Metropolitan Mall Bekasi',
  namaEvent: 'Meet & Greet Film', tempatSurat: 'Bekasi',
  penandatanganNama: 'Supeno Budiyanto', penandatanganJabatan: 'Marcomm Manager',
  catatan: '',
  docType: 'sik' as const,
};

function respondWith(letterData: unknown, extra: Record<string, unknown> = {}) {
  get.mockResolvedValueOnce({
    id: 'ltr_1', letter_data: letterData,
    pdf_url: null, pdf_base64: null,
    created_at: '2026-02-05T00:00:00Z', status: 'active',
    ...extra,
  });
}

function renderViewer() {
  return render(<PublicLetterViewer isDark={false} onToggleDark={() => undefined} />);
}

describe('PublicLetterViewer — dokumen SKE vs SIK', () => {
  beforeEach(() => {
    get.mockReset();
    downloadLetterPdf.mockReset();
    downloadSikPdf.mockReset();
    downloadBlob.mockReset();
  });

  it('baris lama tanpa docType tampil sebagai Surat konfirmasi pelaksanaan event', async () => {
    respondWith(SKE);
    renderViewer();
    expect(await screen.findByText('Surat konfirmasi pelaksanaan event')).toBeInTheDocument();
  });

  it('memasang metadata aman dan noindex sejak memuat, lalu mengembalikan robots saat unmount', () => {
    document.title = 'Halaman sebelumnya';
    const previousRobots = document.createElement('meta');
    previousRobots.name = 'robots';
    previousRobots.content = 'index,follow';
    document.head.appendChild(previousRobots);
    get.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = renderViewer();

    expect(document.title).toBe('Surat event - Metropolitan Mall Bekasi');
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', 'Lihat dan unduh surat event Metropolitan Mall Bekasi melalui tautan yang dibagikan.');
    expect(document.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(previousRobots).toHaveAttribute('content', 'noindex,nofollow');
    unmount();
    expect(document.title).toBe('Halaman sebelumnya');
    expect(previousRobots).toHaveAttribute('content', 'index,follow');
    previousRobots.remove();
  });

  it('metadata surat tidak memuat identitas atau nama acara dokumen', async () => {
    respondWith(SKE);
    renderViewer();
    await screen.findByText('Surat konfirmasi pelaksanaan event');
    expect(document.title).toBe('Surat event - Metropolitan Mall Bekasi');
    const metadata = `${document.title} ${document.querySelector('meta[name="description"]')?.getAttribute('content')}`;
    expect(metadata).not.toContain(SKE.namaEvent);
    expect(metadata).not.toContain(SKE.penanggungJawab);
    expect(metadata).not.toContain(SKE.nomorTelepon);
  });

  it('docType sik mengganti judul jadi Surat Izin Kerja', async () => {
    respondWith({ ...SIK });
    renderViewer();
    expect(await screen.findByText('Surat Izin Kerja')).toBeInTheDocument();
    expect(screen.queryByText('Surat konfirmasi pelaksanaan event')).toBeNull();
  });

  it('unduh memakai snapshot pdf_base64 bila tersedia', async () => {
    respondWith({ ...SIK }, { pdf_base64: 'JVBERi0xLjQK' });
    renderViewer();
    const btn = await screen.findByRole('button', { name: /Unduh PDF/ });
    btn.click();
    expect(downloadBlob).toHaveBeenCalled();
    expect(downloadSikPdf).not.toHaveBeenCalled();
    expect(downloadLetterPdf).not.toHaveBeenCalled();
  });

  it('fallback tanpa snapshot memakai builder SIK, bukan SKE', async () => {
    respondWith({ ...SIK });
    renderViewer();
    const btn = await screen.findByRole('button', { name: /Buat dan unduh PDF/ });
    btn.click();
    await vi.waitFor(() => expect(downloadSikPdf).toHaveBeenCalled());
    expect(downloadLetterPdf).not.toHaveBeenCalled();
  });

  it('fallback SKE memakai builder SKE', async () => {
    respondWith({ ...SKE });
    renderViewer();
    const btn = await screen.findByRole('button', { name: /Buat dan unduh PDF/ });
    btn.click();
    await vi.waitFor(() => expect(downloadLetterPdf).toHaveBeenCalled());
    expect(downloadSikPdf).not.toHaveBeenCalled();
  });

  it('menolak pdf_url dengan skema non-http(s) seperti javascript: dan menampilkan fallback', async () => {
    respondWith({ ...SKE }, { pdf_url: 'javascript:alert(1)' });
    renderViewer();
    expect(await screen.findByText('PDF tidak tersedia untuk surat ini.')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('CTA fallback memakai token kontras --wf-accent-ink dan hover --wf-accent-hover, serta halaman memiliki skip link', async () => {
    respondWith({ ...SKE });
    renderViewer();
    const btn = await screen.findByRole('button', { name: /Buat dan unduh PDF/ });
    expect(btn.className).not.toContain('hover:bg-[var(--wf-page)]');
    expect(btn.className).toContain('hover:bg-[var(--wf-accent-hover)]');
    const skip = screen.getByRole('link', { name: /Langsung ke konten/i });
    expect(skip).toHaveAttribute('href', '#konten-utama');
  });
});
