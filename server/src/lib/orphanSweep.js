/**
 * Logika murni sweep orphan R2 (tanpa R2/DB) — dipakai
 * server/scripts/r2-orphan-sweep.mjs dan dites di
 * server/src/lib/__tests__/orphanSweep.test.js.
 *
 * Aturan orphan sengaja fail-closed: objek hanya dianggap orphan bila
 * (1) key-nya TIDAK direferensikan DB dan (2) umurnya PASTI lebih tua dari
 * batas minimum. Objek tanpa `lastModified` yang valid, atau key aneh/kosong,
 * dipertahankan — menghapus objek yang masih mungkin dipakai jauh lebih mahal
 * daripada menyisakan satu file yatim.
 */

/** Umur minimum bawaan: 24 jam. */
export const DEFAULT_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Ubah URL publik R2 (atau key mentah) menjadi object key.
 *
 * - Query string / fragment dibuang.
 * - `decodeURIComponent` dicoba (key bisa tersimpan ter-encode di URL).
 * - URL di luar `publicUrl` (host lain) → '' supaya aset pihak lain tidak
 *   pernah ikut dihitung sebagai milik kita.
 * - Nilai tanpa skema dianggap key mentah (kolom bisa berisi key saja).
 *
 * @param {string} url
 * @param {string} publicUrl basis publik, mis. https://cdn.example (tanpa slash akhir)
 * @returns {string} key tanpa slash awal, atau '' bila bukan milik kita
 */
export function keyFromPublicUrl(url, publicUrl) {
  if (typeof url !== 'string') return '';
  let value = url.trim();
  if (!value) return '';

  const base = String(publicUrl || '').replace(/\/+$/, '');
  if (base && value.startsWith(`${base}/`)) {
    value = value.slice(base.length + 1);
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || value.startsWith('//')) {
    // URL absolut milik host lain — bukan objek kita.
    return '';
  }

  value = value.split(/[?#]/, 1)[0].replace(/^\/+/, '');
  try {
    value = decodeURIComponent(value);
  } catch {
    // '%' liar: pakai nilai apa adanya, jangan sampai melempar.
  }
  return value;
}

/**
 * Kumpulan key yang direferensikan DB dari daftar URL.
 *
 * Sengaja LEBIH longgar dari `keyFromPublicUrl`: URL absolut di host lain
 * (mis. domain CDN lama sebelum migrate-cdn-domain, atau baris lama yang belum
 * dimigrasi) tetap diambil path-nya. Salah memasukkan referensi hanya membuat
 * satu objek tidak terhapus; salah MELEWATKAN referensi menghapus file yang
 * masih dipakai DB — kerugian yang tidak bisa dibatalkan. Objek yang disapu
 * tetap dibatasi prefix, jadi kelebihan referensi tidak menyentuh folder lain.
 *
 * @param {Iterable<string>} urls nilai kolom (mis. proposal_file_url)
 * @param {string} publicUrl
 * @returns {Set<string>}
 */
export function referencedKeySet(urls, publicUrl) {
  const keys = new Set();
  for (const url of urls || []) {
    let key = keyFromPublicUrl(url, publicUrl);
    if (!key && typeof url === 'string' && /^[a-z][a-z0-9+.-]*:\/\//i.test(url.trim())) {
      // Host asing: ambil path saja, buang query/fragment.
      key = url.trim().split(/[?#]/, 1)[0].replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '').replace(/^\/+/, '');
      try {
        key = decodeURIComponent(key);
      } catch {
        /* pakai apa adanya */
      }
    }
    if (key) keys.add(key);
  }
  return keys;
}

/**
 * Apakah satu objek R2 boleh dihapus sweep?
 *
 * @param {{key?: string, lastModified?: Date|string|number|null}} object
 * @param {Set<string>|Iterable<string>} referencedKeys key yang dipakai DB
 * @param {Date|number} now waktu acuan
 * @param {number} [minAgeMs] umur minimum (bawaan 24 jam)
 * @returns {boolean}
 */
export function isOrphan(object, referencedKeys, now, minAgeMs = DEFAULT_MIN_AGE_MS) {
  const key = typeof object?.key === 'string' ? object.key : '';
  if (!key) return false;

  const refs = referencedKeys instanceof Set ? referencedKeys : new Set(referencedKeys || []);
  if (refs.has(key)) return false;

  const modified = object.lastModified instanceof Date
    ? object.lastModified.getTime()
    : new Date(object.lastModified ?? NaN).getTime();
  if (!Number.isFinite(modified)) return false; // umur tak diketahui → pertahankan

  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(nowMs)) return false;

  // Harus PASTI lebih tua: tepat 24 jam belum dianggap orphan (batas ketat).
  return nowMs - modified > minAgeMs;
}

/**
 * Saring daftar objek menjadi orphan, sekaligus hitung total byte.
 *
 * @param {Array<{key: string, size?: number, lastModified?: Date|string|number|null}>} objects
 * @param {Set<string>|Iterable<string>} referencedKeys
 * @param {Date|number} now
 * @param {number} [minAgeMs]
 * @returns {{orphans: Array<{key: string, size: number, lastModified: Date|null, ageMs: number|null}>, totalBytes: number}}
 */
export function selectOrphans(objects, referencedKeys, now, minAgeMs = DEFAULT_MIN_AGE_MS) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const orphans = [];
  let totalBytes = 0;

  for (const object of objects || []) {
    if (!isOrphan(object, referencedKeys, nowMs, minAgeMs)) continue;
    const modifiedMs = new Date(object.lastModified).getTime();
    const size = Number.isFinite(Number(object.size)) ? Number(object.size) : 0;
    orphans.push({
      key: object.key,
      size,
      lastModified: new Date(modifiedMs),
      ageMs: Number.isFinite(nowMs) ? nowMs - modifiedMs : null,
    });
    totalBytes += size;
  }

  return { orphans, totalBytes };
}

/**
 * Format byte ringkas untuk laporan operator (MB bila ≥ 1 MB).
 *
 * @param {number} bytes
 * @returns {string} mis. "512 B", "3.4 KB", "12.5 MB"
 */
export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
