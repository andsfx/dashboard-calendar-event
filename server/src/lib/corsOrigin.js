/**
 * Pencocokan origin CORS — whitelist eksak + pola glob beranchor.
 *
 * Entri `CORS_ORIGIN` tanpa `*` harus sama persis; entri ber-`*` diperlakukan
 * sebagai pola. Pola dipakai untuk hostname deployment Vercel yang berubah
 * setiap push (`https://metmal-community-<hash>-andy-safiis-projects.vercel.app`):
 * slug tim di ekor hostname membuat pola hanya cocok untuk deployment milik
 * akun sendiri — project `vercel.app` milik orang lain memakai slug berbeda.
 *
 * `*` cocok dengan satu label host (`[a-z0-9-]+`) — bukan karakter bebas —
 * sehingga wildcard tidak bisa melintasi titik atau garis miring. Regex-nya
 * beranchor (`^…$`) dan bagian literalnya di-escape, sehingga host yang hanya
 * berawalan atau berakhiran sama (mis. `https://<pola>.evil.com`) TIDAK lolos.
 * Karena itu jangan pernah menulis pola selebar `https://*.vercel.app`.
 *
 * Diparse sekali saat boot (env statis) — bukan per request.
 */

/** @param {string} raw isi `CORS_ORIGIN` (daftar dipisah koma) */
export function buildOriginMatcher(raw) {
  const exact = new Set();
  const patterns = [];

  const entries = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const entry of entries) {
    if (!entry.includes('*')) {
      exact.add(entry);
      continue;
    }
    // `*` → satu label host: tidak boleh memuat titik/garis miring, sehingga
    // pola tidak bisa melebar ke domain lain atau path.
    const source = entry
      .split('*')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('[a-z0-9-]+');
    patterns.push(new RegExp(`^${source}$`));
  }

  // Tanpa Origin (same-origin, curl, health check) selalu lolos: CORS hanya
  // mengatur apa yang boleh DIBACA browser lintas-origin. Tanpa konfigurasi,
  // daftar kosong = default-deny untuk request ber-browser lintas-origin.
  return (origin) => !origin || exact.has(origin) || patterns.some((re) => re.test(origin));
}

/**
 * Opsi middleware `cors()` Express: allowlist ketat + credentials.
 *
 * `origin` sengaja callback, BUKAN `'*'`: dengan `credentials: true` browser
 * menolak `Access-Control-Allow-Origin: *`, dan `*` juga membuka API ke semua
 * situs. Origin yang lolos dipantulkan apa adanya (satu origin per respons,
 * plus `Vary: Origin` dari library); yang tidak lolos menjadi error 403 yang
 * diteruskan ke error handler Express (envelope JSON, bukan HTML).
 *
 * @param {(origin?: string) => boolean} isAllowedOrigin hasil buildOriginMatcher
 */
export function corsOptions(isAllowedOrigin) {
  return {
    origin(origin, cb) {
      if (isAllowedOrigin(origin)) return cb(null, true);
      const err = new Error('Origin tidak diizinkan');
      err.status = 403;
      return cb(err);
    },
    credentials: true,
  };
}

/** Metode yang mengubah state — guard Origin/Referer hanya berlaku di sini. */
const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function rejectForeignOrigin(res) {
  return res.status(403).json({
    success: false,
    error: 'Permintaan ditolak: origin pengirim tidak dikenali.',
  });
}

/**
 * Middleware verifikasi Origin/Referer untuk endpoint MUTASI.
 *
 * CORS hanya mengatur apa yang boleh DIBACA browser; ia tidak mencegah browser
 * MENGIRIM request mutasi (form POST lintas situs tetap berangkat, cookie ikut
 * bila SameSite mengizinkan). Guard ini menutup celah itu:
 *   - `Origin` ada → wajib cocok allowlist, selain itu 403.
 *   - `Origin` tidak ada → `Referer` diperiksa; origin dari Referer wajib
 *     cocok allowlist, selain itu 403.
 *   - keduanya tidak ada → lolos: curl/CLI/healthcheck bukan vektor CSRF
 *     karena browser selalu mengirim `Origin` untuk POST lintas-origin.
 *
 * Origin `null` (sandbox iframe / file://) tidak pernah cocok kecuali ditulis
 * eksplisit di CORS_ORIGIN. Referer yang tidak bisa diparse diperlakukan asing.
 *
 * @param {(origin?: string) => boolean} isAllowedOrigin hasil buildOriginMatcher
 */
export function mutationOriginGuard(isAllowedOrigin) {
  return (req, res, next) => {
    if (!MUTATION_METHODS.has(String(req.method || '').toUpperCase())) return next();
    const headers = req.headers || {};

    const origin = String(headers.origin || '').trim();
    if (origin) {
      return isAllowedOrigin(origin) ? next() : rejectForeignOrigin(res);
    }

    const referer = String(headers.referer || '').trim();
    if (!referer) return next();

    let refererOrigin = '';
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = '';
    }
    if (refererOrigin && refererOrigin !== 'null' && isAllowedOrigin(refererOrigin)) {
      return next();
    }
    return rejectForeignOrigin(res);
  };
}
