import { beforeEach, describe, expect, it, vi } from 'vitest';

const { adminActionMock } = vi.hoisted(() => ({
  adminActionMock: vi.fn(),
}));

vi.mock('../_shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../_shared')>();
  return { ...actual, adminAction: adminActionMock };
});

import { deleteAlbumPhoto, deleteAreaPhoto } from '../albumsApi';

describe('O-18 — hapus foto hanya lewat adminAction (server pemilik pembersihan R2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it('deleteAlbumPhoto memanggil adminAction tanpa panggilan R2 klien', async () => {
    adminActionMock.mockResolvedValue({ success: true });
    await deleteAlbumPhoto('pho_1', 'https://cdn.example/gallery/a.jpg');
    expect(adminActionMock).toHaveBeenCalledWith('deleteAlbumPhoto', { id: 'pho_1' });
    expect(adminActionMock).toHaveBeenCalledTimes(1);
  });

  it('deleteAreaPhoto memanggil adminAction tanpa panggilan R2 klien', async () => {
    adminActionMock.mockResolvedValue({ success: true });
    await deleteAreaPhoto('aph_1', 'https://cdn.example/areas/a.jpg');
    expect(adminActionMock).toHaveBeenCalledWith('deleteAreaPhoto', { id: 'aph_1' });
    expect(adminActionMock).toHaveBeenCalledTimes(1);
  });

  it('deleteAlbumPhoto melempar saat server membalas success:false', async () => {
    adminActionMock.mockResolvedValue({ success: false, error: 'Foto tidak ada' });
    await expect(deleteAlbumPhoto('pho_x')).rejects.toThrow('Foto tidak ada');
  });
});
