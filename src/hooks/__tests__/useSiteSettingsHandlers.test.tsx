/**
 * Kontrak `useSiteSettingsHandlers` untuk kegagalan muat pengaturan.
 *
 * Regresi yang dijaga:
 * - Hook ini dipasang tanpa syarat (App → useDashboardHandlers), jadi efek
 *   mount-nya juga berjalan di halaman publik. Tiga kegagalan bersamaan
 *   (instagram, hero, album) harus dilaporkan SEKALI, dan hanya bila
 *   `showLoadErrors` (dashboard), bukan tiga toast untuk pengunjung landing.
 *
 * @vitest-environment jsdom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSiteSettingsHandlers } from '../useSiteSettingsHandlers';

vi.mock('../../utils/domainApi', () => ({
  fetchSiteSettings: vi.fn(async () => { throw new Error('jaringan putus'); }),
  updateSiteSettings: vi.fn(),
  fetchAlbums: vi.fn(async () => { throw new Error('jaringan putus'); }),
  fetchEventAreas: vi.fn(async () => []),
}));

async function mount(showLoadErrors: boolean) {
  const showToast = vi.fn();
  const { result } = renderHook(() =>
    useSiteSettingsHandlers({ showToast, logout: vi.fn(), showLoadErrors }),
  );
  // Ketiga promise ditolak pada tick berikutnya; beri waktu effect selesai.
  await waitFor(() => expect(result.current.eventAreas).toEqual([]));
  await new Promise((r) => setTimeout(r, 0));
  return { showToast };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('useSiteSettingsHandlers — kegagalan muat', () => {
  it('tiga kegagalan bersamaan (dashboard) menghasilkan SATU toast, bukan tiga', async () => {
    const { showToast } = await mount(true);
    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(
      'error',
      'Gagal memuat pengaturan',
      expect.stringContaining('gagal dimuat'),
    );
  });

  it('halaman publik (showLoadErrors off) tidak menerima toast error pengaturan', async () => {
    const { showToast } = await mount(false);
    await new Promise((r) => setTimeout(r, 10));
    expect(showToast).not.toHaveBeenCalled();
  });

  it('kegagalan fetchEventAreas mengekspos loadError dan memanggil toast sekali (P1-19)', async () => {
    const domainApi = await import('../../utils/domainApi');
    vi.mocked(domainApi.fetchSiteSettings).mockResolvedValueOnce([] as never);
    vi.mocked(domainApi.fetchSiteSettings).mockResolvedValueOnce('' as never);
    vi.mocked(domainApi.fetchAlbums).mockResolvedValueOnce([]);
    vi.mocked(domainApi.fetchEventAreas).mockRejectedValueOnce(new Error('areas gagal'));

    const showToast = vi.fn();
    const { result } = renderHook(() =>
      useSiteSettingsHandlers({ showToast, logout: vi.fn(), showLoadErrors: true }),
    );
    await waitFor(() => expect(result.current.loadError).not.toBeNull());
    expect(showToast).toHaveBeenCalledTimes(1);
  });
});
