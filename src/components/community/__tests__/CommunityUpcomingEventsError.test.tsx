import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import { CommunityUpcomingEvents } from '../CommunityUpcomingEvents';
import type { PhotoAlbum } from '../../../types';

function renderSection(props: { error?: string | null; onRetry?: () => void }) {
  return render(
    <MemoryRouter>
      <CommunityUpcomingEvents events={[]} albums={[] as PhotoAlbum[]} {...props} />
    </MemoryRouter>,
  );
}

describe('kegagalan fetch jadwal di landing', () => {
  // Regresi: App.tsx dulu tidak meneruskan `error`, sehingga kegagalan server
  // tampil sebagai "Jadwal baru sedang disiapkan" — pengunjung dikira tidak
  // ada jadwal padahal fetch-nya gagal.
  it('menampilkan status error, bukan keadaan kosong, saat fetch gagal', () => {
    renderSection({ error: 'Gagal memuat data event. Periksa koneksi, lalu coba lagi.' });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Gagal memuat jadwal')).toBeInTheDocument();
    expect(screen.queryByText('Jadwal baru sedang disiapkan')).not.toBeInTheDocument();
  });

  it('tombol Coba lagi memanggil onRetry', () => {
    const onRetry = vi.fn();
    renderSection({ error: 'Koneksi terputus.', onRetry });

    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('tanpa error tetap menampilkan keadaan kosong biasa', () => {
    renderSection({});

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Jadwal baru sedang disiapkan')).toBeInTheDocument();
    const invitations = screen.getAllByRole('link', { name: 'Ajukan event' });
    expect(invitations).toHaveLength(1);
    for (const invitation of invitations) expect(invitation).toHaveAttribute('href', '#register');
  });
});
