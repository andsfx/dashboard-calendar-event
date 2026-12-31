import { describe, it, expect, vi, beforeEach } from 'vitest';

const { adminActionMock } = vi.hoisted(() => ({
  adminActionMock: vi.fn(),
}));

vi.mock('../_shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../_shared')>();
  return {
    ...actual,
    adminAction: adminActionMock,
  };
});

import { deleteNewsArticle } from '../newsApi';

describe('deleteNewsArticle (P1-15)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminActionMock.mockResolvedValue({ success: true });
  });

  it('hanya memanggil adminAction karena server pemilik pembersihan R2', async () => {
    await expect(deleteNewsArticle('news_1', 'https://cdn.example/news/cover.jpg')).resolves.toBeUndefined();
    expect(adminActionMock).toHaveBeenCalledWith('deleteNewsArticle', { id: 'news_1' });
  });
});
