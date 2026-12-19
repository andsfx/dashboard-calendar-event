/**
 * `createTtlCache`: cache in-memory ber-TTL + dedupe in-flight + stale fallback.
 *
 * Kontrak yang dikunci:
 * - hit dalam TTL tidak memanggil loader;
 * - kedaluwarsa memicu satu refresh, dan pemanggil serentak berbagi promise;
 * - loader gagal dengan nilai lama tersedia → nilai lama dikembalikan + onError;
 * - loader gagal tanpa nilai lama → error diteruskan.
 */
import { describe, expect, it, vi } from 'vitest';
import { createTtlCache } from '../ttlCache.js';

describe('createTtlCache', () => {
  it('melayani dari cache selama TTL, lalu refresh sekali setelah kedaluwarsa', async () => {
    let now = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const loader = vi.fn(async () => ({ n: loader.mock.calls.length }));
    const cache = createTtlCache({ loader, ttlMs: 10_000 });

    expect(await cache.get()).toEqual({ n: 1 });
    now += 5_000;
    expect(await cache.get()).toEqual({ n: 1 });
    expect(loader).toHaveBeenCalledTimes(1);

    now += 6_000; // lewat TTL
    expect(await cache.get()).toEqual({ n: 2 });
    expect(loader).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });

  it('mendedupe permintaan serentak saat cache kosong menjadi satu fetch', async () => {
    let resolveLoader;
    const loader = vi.fn(() => new Promise((r) => { resolveLoader = r; }));
    const cache = createTtlCache({ loader, ttlMs: 10_000 });

    const a = cache.get();
    const b = cache.get();
    const c = cache.get();
    expect(loader).toHaveBeenCalledTimes(1);
    resolveLoader('hasil');
    expect(await Promise.all([a, b, c])).toEqual(['hasil', 'hasil', 'hasil']);
  });

  it('mengembalikan nilai lama dan melaporkan error saat refresh gagal (stale)', async () => {
    const onError = vi.fn();
    let fail = false;
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const loader = vi.fn(async () => {
      if (fail) throw new Error('upstream mati');
      return 'lama';
    });
    const cache = createTtlCache({ loader, ttlMs: 1_000, onError });

    expect(await cache.get()).toBe('lama');
    fail = true;
    now += 2_000;
    expect(await cache.get()).toBe('lama'); // stale, bukan error
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'upstream mati' }));
    vi.restoreAllMocks();
  });

  it('meneruskan error bila belum ada nilai lama', async () => {
    const cache = createTtlCache({ loader: async () => { throw new Error('gagal awal'); }, ttlMs: 1_000 });
    await expect(cache.get()).rejects.toThrow('gagal awal');
  });

  it('clear membuang nilai sehingga get berikutnya memuat ulang', async () => {
    const loader = vi.fn(async () => loader.mock.calls.length);
    const cache = createTtlCache({ loader, ttlMs: 10_000 });
    expect(await cache.get()).toBe(1);
    cache.clear();
    expect(await cache.get()).toBe(2);
  });
});
