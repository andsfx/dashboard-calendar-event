/**
 * Regresi normalizeUrl lewat imgUrl: garis miring ganda di path R2 dirapikan,
 * tetapi skema `https://` tetap utuh. Penjaga utama: parameter posisional
 * pertama callback `replace` tidak boleh hilang — kalau hilang, `protocol`
 * menerima full match dan URL rusak.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const R2 = 'https://cdn.example.com';

/** Static import tidak bisa: R2_PUBLIC_URL dibaca saat modul dimuat, jadi env
 *  harus di-stub dan modul dimuat ulang per kasus uji. */
async function loadImgUrl() {
  vi.stubEnv('VITE_R2_PUBLIC_URL', R2);
  vi.resetModules();
  return (await import('../imageOptim')).imgUrl;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('imageOptim normalizeUrl', () => {
  it('merapikan double slash di path tanpa merusak skema', async () => {
    const imgUrl = await loadImgUrl();
    const out = imgUrl(`${R2}//gallery//foto.jpg`, { w: 100 });
    const url = new URL(out).searchParams.get('url');
    expect(url).toBe(`${R2}/gallery/foto.jpg`);
  });

  it('URL tanpa double slash tidak berubah', async () => {
    const imgUrl = await loadImgUrl();
    const out = imgUrl(`${R2}/gallery/foto.jpg`, { w: 100 });
    expect(new URL(out).searchParams.get('url')).toBe(`${R2}/gallery/foto.jpg`);
  });
});
