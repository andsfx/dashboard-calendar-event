/**
 * Tes logika murni sweep orphan R2 (tanpa R2/DB).
 *
 * Kontrak yang dijaga:
 * - objek yang direferensikan DB TIDAK PERNAH dihapus, apa pun umurnya;
 * - objek muda (< 24 jam) dipertahankan walau tanpa referensi (unggahan yang
 *   masih dalam proses submit);
 * - umur tidak diketahui → dipertahankan (fail-closed);
 * - URL di host lain tidak pernah dihitung sebagai milik kita.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MIN_AGE_MS,
  formatBytes,
  isOrphan,
  keyFromPublicUrl,
  referencedKeySet,
  selectOrphans,
} from '../orphanSweep.js';

const PUBLIC = 'https://cdn.example';
const NOW = new Date('2026-12-19T12:00:00Z');
const JAM = 3_600_000;

/** lastModified `n` jam sebelum NOW. */
function olderThanNow(jam) {
  return new Date(NOW.getTime() - jam * JAM);
}

describe('keyFromPublicUrl', () => {
  it('memotong basis publik menjadi key', () => {
    expect(keyFromPublicUrl(`${PUBLIC}/tenant-proposals/a.pdf`, PUBLIC)).toBe('tenant-proposals/a.pdf');
  });

  it('membuang query string dan fragment', () => {
    expect(keyFromPublicUrl(`${PUBLIC}/tenant-proposals/a.pdf?v=2#x`, PUBLIC)).toBe('tenant-proposals/a.pdf');
  });

  it('men-decode key yang tersimpan ter-encode di URL', () => {
    expect(keyFromPublicUrl(`${PUBLIC}/tenant-proposals/a%20b.pdf`, PUBLIC)).toBe('tenant-proposals/a b.pdf');
  });

  it('mengembalikan kosong untuk URL host lain', () => {
    expect(keyFromPublicUrl('https://cdn.lain.example/tenant-proposals/a.pdf', PUBLIC)).toBe('');
  });

  it('menerima key mentah tanpa skema (kolom berisi key saja)', () => {
    expect(keyFromPublicUrl('tenant-proposals/a.pdf', PUBLIC)).toBe('tenant-proposals/a.pdf');
  });

  it('mengembalikan kosong untuk nilai kosong/bukan string', () => {
    expect(keyFromPublicUrl('', PUBLIC)).toBe('');
    expect(keyFromPublicUrl(null, PUBLIC)).toBe('');
    expect(keyFromPublicUrl(undefined, PUBLIC)).toBe('');
  });

  it('tidak melempar pada escape % liar', () => {
    expect(keyFromPublicUrl(`${PUBLIC}/tenant-proposals/100%.pdf`, PUBLIC)).toBe('tenant-proposals/100%.pdf');
  });

  it('mengabaikan slash akhir pada basis publik', () => {
    expect(keyFromPublicUrl(`${PUBLIC}/tenant-proposals/a.pdf`, `${PUBLIC}/`)).toBe('tenant-proposals/a.pdf');
  });
});

describe('referencedKeySet', () => {
  it('mengumpulkan key unik dari URL publik kita', () => {
    const set = referencedKeySet([
      `${PUBLIC}/tenant-proposals/a.pdf`,
      `${PUBLIC}/tenant-proposals/a.pdf`, // duplikat
      '',
      null,
    ], PUBLIC);
    expect([...set]).toEqual(['tenant-proposals/a.pdf']);
  });

  it('tetap mengambil path dari host asing (CDN lama) — salah lewat lebih berbahaya', () => {
    const set = referencedKeySet([
      'https://cdn.lama.example/tenant-proposals/b.pdf?x=1',
      `${PUBLIC}/tenant-proposals/c.pdf`,
    ], PUBLIC);
    expect(set.has('tenant-proposals/b.pdf')).toBe(true);
    expect(set.has('tenant-proposals/c.pdf')).toBe(true);
  });

  it('aman untuk daftar kosong', () => {
    expect(referencedKeySet([], PUBLIC).size).toBe(0);
    expect(referencedKeySet(undefined, PUBLIC).size).toBe(0);
  });
});

describe('isOrphan', () => {
  const refs = new Set(['tenant-proposals/dipakai.pdf']);

  it('orphan bila tanpa referensi dan lebih tua dari 24 jam', () => {
    expect(isOrphan({ key: 'tenant-proposals/yatim.pdf', lastModified: olderThanNow(25) }, refs, NOW)).toBe(true);
  });

  it('BUKAN orphan bila direferensikan, walau sangat tua', () => {
    expect(isOrphan({ key: 'tenant-proposals/dipakai.pdf', lastModified: olderThanNow(24 * 365) }, refs, NOW)).toBe(false);
  });

  it('BUKAN orphan bila umurnya masih di bawah batas', () => {
    expect(isOrphan({ key: 'tenant-proposals/baru.pdf', lastModified: olderThanNow(1) }, refs, NOW)).toBe(false);
  });

  it('tepat 24 jam belum dianggap orphan (batas ketat, harus LEBIH tua)', () => {
    const tepat = new Date(NOW.getTime() - DEFAULT_MIN_AGE_MS);
    expect(isOrphan({ key: 'tenant-proposals/batas.pdf', lastModified: tepat }, refs, NOW)).toBe(false);
  });

  it('BUKAN orphan bila lastModified tidak diketahui/invalid (fail-closed)', () => {
    expect(isOrphan({ key: 'tenant-proposals/x.pdf', lastModified: null }, refs, NOW)).toBe(false);
    expect(isOrphan({ key: 'tenant-proposals/x.pdf', lastModified: 'bukan tanggal' }, refs, NOW)).toBe(false);
    expect(isOrphan({ key: 'tenant-proposals/x.pdf' }, refs, NOW)).toBe(false);
  });

  it('BUKAN orphan bila key kosong', () => {
    expect(isOrphan({ key: '', lastModified: olderThanNow(48) }, refs, NOW)).toBe(false);
    expect(isOrphan({}, refs, NOW)).toBe(false);
  });

  it('menerima lastModified string ISO dan now berupa angka', () => {
    expect(isOrphan(
      { key: 'tenant-proposals/x.pdf', lastModified: olderThanNow(30).toISOString() },
      refs,
      NOW.getTime(),
    )).toBe(true);
  });

  it('menghormati minAgeMs kustom', () => {
    const obj = { key: 'tenant-proposals/x.pdf', lastModified: olderThanNow(2) };
    expect(isOrphan(obj, refs, NOW, JAM)).toBe(true);
    expect(isOrphan(obj, refs, NOW, 5 * JAM)).toBe(false);
  });
});

describe('selectOrphans', () => {
  const refs = new Set(['tenant-proposals/dipakai.pdf']);

  it('memisahkan orphan dan menjumlah byte-nya', () => {
    const objects = [
      { key: 'tenant-proposals/dipakai.pdf', size: 1000, lastModified: olderThanNow(100) },
      { key: 'tenant-proposals/yatim-1.pdf', size: 2048, lastModified: olderThanNow(48) },
      { key: 'tenant-proposals/baru.pdf', size: 512, lastModified: olderThanNow(2) },
      { key: 'tenant-proposals/yatim-2.pdf', size: 1024, lastModified: olderThanNow(30) },
    ];
    const { orphans, totalBytes } = selectOrphans(objects, refs, NOW);
    expect(orphans.map((o) => o.key)).toEqual(['tenant-proposals/yatim-1.pdf', 'tenant-proposals/yatim-2.pdf']);
    expect(totalBytes).toBe(3072);
    expect(orphans[0].ageMs).toBe(48 * JAM);
  });

  it('aman untuk daftar kosong dan size tidak valid', () => {
    expect(selectOrphans([], refs, NOW)).toEqual({ orphans: [], totalBytes: 0 });
    const { orphans, totalBytes } = selectOrphans(
      [{ key: 'tenant-proposals/x.pdf', size: 'oops', lastModified: olderThanNow(48) }],
      refs,
      NOW,
    );
    expect(orphans).toHaveLength(1);
    expect(totalBytes).toBe(0);
  });
});

describe('formatBytes', () => {
  it('memakai satuan yang sesuai', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
