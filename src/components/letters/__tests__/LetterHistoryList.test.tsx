import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LetterHistoryList } from '../LetterHistoryList';
import type { LetterPair } from '../../../lib/letterStudio/schema';
import type { GeneratedLetter } from '../../../types';

// ============================================================
// Kontrak UI riwayat surat (langkah §12 #4 PRD generator surat):
// - pasangan lokal (SKE+SIK) dan baris server tampil dengan badge/statusnya
// - pencarian memfilter isi pasangan, bukan hanya judul
// - aksi per baris (buka, duplikat, hapus) memanggil callback dengan objek
//   yang benar; mode `readOnly` menyembunyikan aksi tulis
// - keadaan kosong & memuat punya teks yang jelas
// ============================================================

function pair(overrides: Partial<LetterPair> = {}): LetterPair {
  return {
    id: 'pair_1',
    title: 'Lomba Sanggar Tari Kreasi',
    ske: { nomorSurat: '041/MMB/MKT.MC/XI/2026' },
    sik: { nomorSurat: '041A/MMB/MKT.SIKI/XI/2026' },
    status: 'draft',
    createdAt: '2026-11-08T00:00:00Z',
    updatedAt: '2026-11-09T10:00:00Z',
    ...overrides,
  };
}

function serverLetter(overrides: Partial<GeneratedLetter> = {}): GeneratedLetter {
  return {
    id: 'srv_1',
    letterData: { docType: 'ske' } as unknown as GeneratedLetter['letterData'],
    createdAt: '2026-11-08T00:00:00Z',
    status: 'active',
    docType: 'ske',
    ...overrides,
  };
}

function renderList(props: Partial<Parameters<typeof LetterHistoryList>[0]> = {}) {
  const handlers = {
    onOpen: vi.fn(),
    onOpenPair: vi.fn(),
    onDuplicate: vi.fn(),
    onDeletePair: vi.fn(),
    onShare: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
  };
  const utils = render(
    <LetterHistoryList
      localPairs={[]}
      letters={[]}
      isLoading={false}
      readOnly={false}
      {...handlers}
      {...props}
    />,
  );
  return { ...utils, handlers };
}

describe('LetterHistoryList — pasangan lokal', () => {
  it('menampilkan judul, status, dan badge per pasangan', () => {
    renderList({ localPairs: [pair(), pair({ id: 'pair_2', title: 'Bazar UMKM', status: 'published' })] });
    expect(screen.getByText('Lomba Sanggar Tari Kreasi')).toBeInTheDocument();
    expect(screen.getByText('Bazar UMKM')).toBeInTheDocument();
    expect(screen.getAllByText('Draf lokal').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Terbit').length).toBeGreaterThan(0);
  });

  it('judul kosong jatuh ke id supaya baris tetap bisa dikenali', () => {
    renderList({ localPairs: [pair({ title: '' })] });
    expect(screen.getByText('pair_1')).toBeInTheDocument();
  });

  it('pencarian memfilter isi pasangan (nomor surat), bukan hanya judul', () => {
    renderList({
      localPairs: [
        pair({ id: 'a', title: 'Event A', ske: { nomorSurat: 'SKE-111' } }),
        pair({ id: 'b', title: 'Event B', ske: { nomorSurat: 'SKE-222' } }),
      ],
    });
    expect(screen.getByText('Event A')).toBeInTheDocument();
    expect(screen.getByText('Event B')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cari riwayat'), { target: { value: 'SKE-222' } });
    expect(screen.queryByText('Event A')).toBeNull();
    expect(screen.getByText('Event B')).toBeInTheDocument();
  });

  it('tombol Buka surat memanggil onOpenPair dengan pasangan yang diklik', () => {
    const p = pair();
    const { handlers } = renderList({ localPairs: [p, pair({ id: 'pair_2', title: 'Lain' })] });
    fireEvent.click(screen.getAllByRole('button', { name: 'Buka surat' })[0]!);
    expect(handlers.onOpenPair).toHaveBeenCalledWith(p);
    expect(handlers.onOpenPair).toHaveBeenCalledTimes(1);
  });

  it('Duplikat dan Hapus memanggil callback per pasangan', () => {
    const p = pair();
    const { handlers } = renderList({ localPairs: [p] });
    fireEvent.click(screen.getByRole('button', { name: 'Duplikat' }));
    expect(handlers.onDuplicate).toHaveBeenCalledWith(p);
    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    expect(handlers.onDeletePair).toHaveBeenCalledWith(p);
  });

  it('readOnly menyembunyikan aksi tulis tetapi Buka surat tetap ada', () => {
    renderList({ localPairs: [pair()], readOnly: true });
    expect(screen.getByRole('button', { name: 'Buka surat' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Duplikat' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus' })).toBeNull();
  });
});

describe('LetterHistoryList — baris server', () => {
  it('label jenis dokumen dan status aktif/diarsipkan tampil', () => {
    renderList({
      letters: [
        serverLetter({ id: 's1', docType: 'ske' }),
        serverLetter({ id: 's2', docType: 'sik', status: 'archived' }),
      ],
    });
    expect(screen.getByText(/Surat konfirmasi event ·/)).toBeInTheDocument();
    expect(screen.getByText(/Surat Izin Kerja ·/)).toBeInTheDocument();
    expect(screen.getByText('Aktif')).toBeInTheDocument();
    expect(screen.getByText('Diarsipkan')).toBeInTheDocument();
  });

  it('aksi arsipkan/pulihkan/hapus memanggil callback dengan id huruf', () => {
    const { handlers } = renderList({
      letters: [serverLetter({ id: 's1' }), serverLetter({ id: 's2', status: 'archived' })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Arsipkan' }));
    expect(handlers.onArchive).toHaveBeenCalledWith('s1', 'archived');
    fireEvent.click(screen.getByRole('button', { name: 'Pulihkan' }));
    expect(handlers.onArchive).toHaveBeenCalledWith('s2', 'active');
    fireEvent.click(screen.getAllByRole('button', { name: 'Hapus' })[0]!);
    expect(handlers.onDelete).toHaveBeenCalledWith('s1');
  });
});

describe('LetterHistoryList — keadaan kosong & memuat', () => {
  it('kosong menampilkan ajakan mengisi surat pertama', () => {
    renderList();
    expect(screen.getByText('Belum ada riwayat surat.')).toBeInTheDocument();
  });

  it('isLoading menampilkan indikator memuat, bukan daftar kosong', () => {
    renderList({ isLoading: true });
    expect(screen.getByLabelText('Memuat riwayat surat')).toBeInTheDocument();
    expect(screen.queryByText('Belum ada riwayat surat.')).toBeNull();
  });
});
