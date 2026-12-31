import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

/**
 * O-4 / O-5 — saat muat gagal, Empty "Belum ada …" tidak boleh tampil
 * bersamaan dengan banner galat, dan banner galat harus role="alert" dengan
 * tombol "Coba lagi".
 */

vi.mock('../../../utils/domainApi', () => ({
  fetchAlbums: vi.fn(),
  createAlbum: vi.fn(),
  deleteAlbum: vi.fn(),
  setAlbumCover: vi.fn(),
  deleteAlbumPhoto: vi.fn(),
  uploadToR2: vi.fn(),
  uploadAlbumPhoto: vi.fn(),
  fetchAllNewsArticles: vi.fn(),
  createNewsArticle: vi.fn(),
  updateNewsArticle: vi.fn(),
  deleteNewsArticle: vi.fn(),
  toggleNewsPublished: vi.fn(),
  fetchSponsorEventsWithProposals: vi.fn(),
  fetchAllSponsorLeads: vi.fn(),
  setEventProposal: vi.fn(),
  deleteEventProposal: vi.fn(),
  updateSponsorLeadStatus: vi.fn(),
  deleteSponsorLead: vi.fn(),
  fetchAllEventAreas: vi.fn(),
  createEventArea: vi.fn(),
  deleteEventArea: vi.fn(),
  deleteAreaPhoto: vi.fn(),
  fetchAreaPhotos: vi.fn(),
  fetchLocationMapping: vi.fn(),
  applyLocationMapping: vi.fn(),
  updateAreaPhotoOrder: vi.fn(),
  updateEventArea: vi.fn(),
  uploadAreaPhoto: vi.fn(),
  fetchSiteSettings: vi.fn(),
  updateSiteSettings: vi.fn(),
  fetchEventAreas: vi.fn(),
}));

import { AlbumManagerModal } from '../AlbumManagerModal';
import { NewsManagerModal } from '../NewsManagerModal';
import { SponsorManagerModal } from '../SponsorManagerModal';
import { EventAreaManagerModal } from '../EventAreaManagerModal';
import { InstagramSettingsModal } from '../InstagramSettingsModal';
import * as domainApi from '../../../utils/domainApi';

const api = domainApi as unknown as Record<string, Mock>;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('O-4 — galat muat vs Empty', () => {
  it('AlbumManagerModal: galat muat tidak merender "Belum ada album"', async () => {
    api.fetchAlbums!.mockRejectedValue(new Error('Jaringan putus'));
    render(<AlbumManagerModal pastEvents={[]} annualThemes={[]} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Jaringan putus');
    expect(screen.queryByText('Belum ada album')).not.toBeInTheDocument();
  });

  it('AlbumManagerModal: "Coba lagi" memuat ulang lalu menampilkan daftar', async () => {
    api.fetchAlbums!.mockRejectedValueOnce(new Error('Jaringan putus'));
    api.fetchAlbums!.mockResolvedValueOnce([{ id: 'a1', name: 'Album Satu', slug: 'album-satu', coverPhotoUrl: '', photoCount: 0 }]);
    render(<AlbumManagerModal pastEvents={[]} annualThemes={[]} />);

    await screen.findByRole('alert');
    screen.getByRole('button', { name: /Coba lagi/ }).click();
    await waitFor(() => expect(screen.getByText('Album Satu')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('NewsManagerModal: galat muat tidak merender "Belum ada artikel"', async () => {
    api.fetchAllNewsArticles!.mockRejectedValue(new Error('Server sibuk'));
    render(<NewsManagerModal />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Server sibuk');
    expect(screen.queryByText('Belum ada artikel')).not.toBeInTheDocument();
  });

  it('SponsorManagerModal: galat muat tidak merender Empty proposals/leads', async () => {
    api.fetchSponsorEventsWithProposals!.mockRejectedValue(new Error('Gagal muat sponsor'));
    api.fetchAllSponsorLeads!.mockRejectedValue(new Error('Gagal muat sponsor'));
    render(<SponsorManagerModal />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal muat sponsor');
    expect(screen.queryByText('Belum ada event upcoming')).not.toBeInTheDocument();
    expect(screen.queryByText('Belum ada lead')).not.toBeInTheDocument();
  });

  it('EventAreaManagerModal: galat muat tidak merender "Belum ada area"', async () => {
    api.fetchAllEventAreas!.mockRejectedValue(new Error('Jaringan putus'));
    render(<EventAreaManagerModal />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Jaringan putus');
    expect(screen.queryByText('Belum ada area')).not.toBeInTheDocument();
  });

  it('InstagramSettingsModal: loadError tampil dan semua jalur simpan/unggah/sinkron dikunci', async () => {
    render(
      <InstagramSettingsModal
        posts={['https://instagram.com/p/abc']}
        onSave={async () => true}
        loadError="Sebagian konten gagal dimuat"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Sebagian konten gagal dimuat');
    expect(screen.getByRole('button', { name: /Simpan/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sinkron dan simpan unggahan Instagram/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Unggah foto latar utama/ })).toBeDisabled();
  });
});
