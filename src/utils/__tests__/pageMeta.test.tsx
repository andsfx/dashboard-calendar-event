import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { usePageMeta } from '../pageMeta';

afterEach(() => {
  cleanup();
  document.head.querySelectorAll('meta[name="robots"], meta[name="description"]').forEach(el => el.remove());
});

describe('usePageMeta', () => {
  it('memasang noindex selama viewer aktif dan menghapusnya sebelum halaman berikutnya', () => {
    const viewer = renderHook(() => usePageMeta({ title: 'Surat', robots: 'noindex,nofollow' }));
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
    viewer.unmount();
    const nextPage = renderHook(() => usePageMeta({ title: 'Jadwal event' }));
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
    nextPage.unmount();
  });

  it('memulihkan elemen robots sebelumnya setelah perubahan opsi dan unmount', () => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'index,follow';
    document.head.appendChild(robots);
    const { rerender, unmount } = renderHook(
      ({ value }: { value?: string }) => usePageMeta({ title: 'Halaman', robots: value }),
      { initialProps: { value: 'noindex,nofollow' } as { value?: string } },
    );
    rerender({ value: 'noindex' });
    expect(document.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(robots.content).toBe('noindex');
    rerender({ value: undefined });
    expect(robots.content).toBe('index,follow');
    unmount();
    expect(document.querySelector('meta[name="robots"]')).toBe(robots);
    expect(robots.content).toBe('index,follow');
  });

  it('memulihkan atribut kosong serta title dan description tanpa meninggalkan meta baru', () => {
    document.title = 'Sebelumnya';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    document.head.appendChild(robots);
    const { unmount } = renderHook(() => usePageMeta({ title: 'Surat', description: 'Deskripsi surat', robots: 'noindex' }));
    expect(document.title).toBe('Surat');
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', 'Deskripsi surat');
    unmount();
    expect(document.title).toBe('Sebelumnya');
    expect(robots.hasAttribute('content')).toBe(false);
    expect(document.querySelector('meta[name="description"]')).toBeNull();
  });
});
