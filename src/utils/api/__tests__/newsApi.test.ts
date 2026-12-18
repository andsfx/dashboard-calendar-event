import { describe, it, expect, vi, beforeEach } from 'vitest';

const { adminActionMock, deleteFromR2Mock } = vi.hoisted(() => ({
  adminActionMock: vi.fn(),
  deleteFromR2Mock: vi.fn(),
}));

vi.mock('../_shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../_shared')>();
  return {
    ...actual,
    adminAction: adminActionMock,
  };
});

vi.mock('../albumsApi', () => ({
  deleteFromR2: deleteFromR2Mock,
}));

import { deleteNewsArticle } from '../newsApi';

describe('deleteNewsArticle (P1-15)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminActionMock.mockResolvedValue({ success: true });
    deleteFromR2Mock.mockRejectedValue(new Error('R2 delete failed'));
  });

  it('tidak memanggil deleteFromR2 duplikat karena server sudah menghapus cover dari R2', async () => {
    await expect(deleteNewsArticle('news_1', 'https://cdn.example/news/cover.jpg')).resolves.toBeUndefined();
    expect(adminActionMock).toHaveBeenCalledWith('deleteNewsArticle', { id: 'news_1' });
    expect(deleteFromR2Mock).not.toHaveBeenCalled();
  });
});
