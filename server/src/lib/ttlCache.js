/**
 * Cache in-memory ber-TTL dengan dedupe in-flight dan stale-while-revalidate.
 *
 * Dipakai untuk data pihak ketiga yang mahal/lambat (mis. daftar tenant MID):
 * - selama nilai masih segar (< ttlMs) pemanggil dilayani dari memori;
 * - saat kedaluwarsa, SATU fetch dijalankan dan pemanggil serentak menunggu
 *   promise yang sama (in-flight deduplication) — bukan N request upstream;
 * - bila fetch gagal tetapi masih ada nilai lama, nilai lama dikembalikan
 *   (stale-while-revalidate) dan kegagalan dilaporkan lewat `onError`, bukan
 *   dilempar ke pengguna. Tanpa nilai lama, error diteruskan.
 *
 * State disimpan per instance (bukan modul global) supaya tiap use case punya
 * cache sendiri dan mudah diuji tanpa saling bocor.
 */

/**
 * @param {object} opts
 * @param {() => Promise<any>} opts.loader  pengambil nilai baru dari upstream
 * @param {number} opts.ttlMs               umur segar nilai, milidetik
 * @param {(err: Error) => void} [opts.onError] dipanggil saat refresh gagal
 *                                       tetapi nilai lama masih dipakai
 */
export function createTtlCache({ loader, ttlMs, onError = () => {} }) {
  if (typeof loader !== 'function') throw new TypeError('createTtlCache butuh loader function');
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new TypeError('ttlMs harus angka positif');

  let value;
  let hasValue = false;
  let expiresAt = 0;
  let inFlight = null;

  async function refresh() {
    try {
      const fresh = await loader();
      value = fresh;
      hasValue = true;
      expiresAt = Date.now() + ttlMs;
      return fresh;
    } catch (err) {
      if (hasValue) {
        // Stale-while-revalidate: layani nilai lama, laporkan kegagalan,
        // dan jangan perpanjang TTL supaya percobaan berikutnya mencoba lagi.
        onError(err);
        return value;
      }
      throw err;
    } finally {
      inFlight = null;
    }
  }

  return {
    async get() {
      if (hasValue && Date.now() < expiresAt) return value;
      if (!inFlight) inFlight = refresh();
      return inFlight;
    },
    /** Buang nilai (mis. untuk tes atau saat upstream berubah drastis). */
    clear() {
      value = undefined;
      hasValue = false;
      expiresAt = 0;
      inFlight = null;
    },
    /** Introspeksi untuk tes/log. */
    peek() {
      return { hasValue, expiresAt, isFresh: hasValue && Date.now() < expiresAt };
    },
  };
}
