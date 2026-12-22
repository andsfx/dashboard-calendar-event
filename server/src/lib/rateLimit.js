import { isIP } from 'node:net';


export const MAX_RATE_LIMIT_BUCKETS = 10_000;
const SWEEP_THRESHOLD = 5_000;
const SWEEP_INTERVAL_MS = 30_000;

const buckets = new Map();
let lastSweepAt = 0;

/** Hanya untuk isolasi unit test — jangan dipanggil di runtime produksi. */
export function resetRateLimitBucketsForTests() {
  buckets.clear();
  lastSweepAt = 0;
}

/** Hanya untuk verifikasi kapasitas di unit test. */
export function rateLimitBucketCountForTests() {
  return buckets.size;
}

// ─── Client IP — hanya percaya X-Real-IP dari proxy tepercaya ─────
//
// X-Real-IP diteruskan nginx hasil real_ip (kiriman Caddy yang sudah
// dimurnikan dari Cloudflare). Header itu HANYA boleh dipercaya bila
// permintaan benar-benar datang dari proxy tepercaya: bila suatu saat api
// ter-expose publik atau proxy baru lupa menimpa header, klien bisa mengirim
// X-Real-IP palsu untuk memecah bucket rate-limit per-IP (satu penyerang =
// banyak bucket, throttle lolos) dan mengotori kolom ip_address log.
//
// Daftar tepercaya: env TRUSTED_PROXY_CIDRS (dipisah koma), default
// loopback + subnet compose docker (172.19.0.0/16) — selaras `trust proxy`
// di index.js dan set_real_ip_from di nginx.conf. Entri tidak valid
// diabaikan (config salah tidak boleh membuat semua header dipercaya).
let trustedCidrs = null;
let trustedCidrsEnv = '';
/**
 * Daftar proxy tepercaya yang sudah divalidasi (entri non-IP/non-prefix dibuang).
 * Dipakai juga oleh `app.set('trust proxy', ...)` di index.js: Express/proxy-addr
 * MELEMPAR TypeError untuk entri tidak valid, jadi satu typo di
 * TRUSTED_PROXY_CIDRS tidak boleh meng-crash API saat boot.
 */
export function getTrustedProxyCidrs() {
  return trustedProxyCidrs();
}
function trustedProxyCidrs() {
  const raw = process.env.TRUSTED_PROXY_CIDRS || '127.0.0.1/32, ::1/128, 172.19.0.0/16';
  if (trustedCidrs && trustedCidrsEnv === raw) return trustedCidrs;
  trustedCidrsEnv = raw;
  trustedCidrs = [];
  for (const part of raw.split(',')) {
    const entry = part.trim();
    if (!entry) continue;
    const slash = entry.indexOf('/');
    const base = slash === -1 ? entry : entry.slice(0, slash);
    const version = isIP(base);
    if (version === 0) continue; // bukan IP literal → buang
    // Prefix wajib divalidasi SEBELUM disimpan: Number('abc') = NaN dan
    // (x << NaN) = x, yang akan mencocokkan semua IP sebagai proxy tepercaya.
    if (slash !== -1) {
      const prefix = entry.slice(slash + 1);
      if (!/^\d+$/.test(prefix)) continue;
      const max = version === 4 ? 32 : 128;
      if (Number(prefix) < 0 || Number(prefix) > max) continue;
    }
    trustedCidrs.push(entry);
  }
  return trustedCidrs;
}

/** IPv4 biasa dan IPv6 ter-pemetaan (::ffff:a.b.c.d) → 32-bit angka, atau null. */
function ipv4ToNumber(ip) {
  const m = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(ip);
  if (!m) return null;
  const [a, b, c, d] = m.slice(1).map(Number);
  if (a > 255 || b > 255 || c > 255 || d > 255) return null;
  return ((a << 24) >>> 0) + (b << 16) + (c << 8) + d;
}

/** Bandingkan IP dengan entri CIDR v4/v6; v6 non-mapped dibandingkan presisi. */
function ipInCidr(ip, cidr) {
  const slash = cidr.indexOf('/');
  const base = slash === -1 ? cidr : cidr.slice(0, slash);
  const bits = slash === -1 ? null : Number(cidr.slice(slash + 1));
  const baseV4 = ipv4ToNumber(base);
  const ipV4 = ipv4ToNumber(ip);
  if (baseV4 !== null && ipV4 !== null) {
    const prefix = bits === null ? 32 : bits;
    if (prefix <= 0) return true;
    if (prefix > 32) return false;
    const mask = prefix === 32 ? 0xffffffff : (0xffffffff << (32 - prefix)) >>> 0;
    return (baseV4 & mask) === (ipV4 & mask);
  }
  // v6: prefix penuh saja yang dicocokkan (daftar tepercaya ini tak butuh
  // subnet v6 parsial; ::1/128 dsb. cukup).
  if (bits !== null && bits !== 128 && isIP(base) === 6) return false;
  return base.toLowerCase() === ip.toLowerCase();
}

export function clientIp(req) {
  // Null-safe: logActivity memanggil dengan req opsional (req || {}).
  const socket = String(req?.socket?.remoteAddress || '').trim();
  const hop = String(req?.ip || '').trim();
  if (hop || socket) {
    const real = String(req?.headers?.['x-real-ip'] || '').trim();
    // Verifikasi PEER LANGSUNG (socket), bukan req.ip: req.ip sudah melalui
    // `trust proxy` sehingga bisa berisi XFF kiriman klien. Hanya bila hop
    // langsung memang proxy tepercaya, X-Real-IP (ditimpa nginx) boleh dipakai.
    const trustedPeer = Boolean(socket) && trustedProxyCidrs().some((c) => ipInCidr(socket, c));
    if (real && isIP(real) !== 0 && trustedPeer) {
      return real;
    }
    if (hop && hop !== 'unknown') return hop;
  }
  return socket || 'unknown';
}

/**
 * @param {object} req
 * @param {object} res
 * @param {string} bucketKey e.g. 'login'
 * @param {number} max max hits per window
 * @param {number} windowMs window length
 * @returns {boolean} true if allowed; false if 429 already sent
 */
export function enforceRateLimit(req, res, bucketKey, max, windowMs) {
  const ip = clientIp(req);
  const key = `${bucketKey}:${ip}`;
  const now = Date.now();
  let entry = buckets.get(key);
  if (!entry || now >= entry.resetAt) {
    // Sapu entri kedaluwarsa secara berkala (bukan setiap request), lalu
    // terapkan batas keras + eviksi FIFO agar banjir >10.000 IP unik dalam satu
    // jendela tidak memicu OOM maupun pemindaian O(N) berulang di event loop.
    if (buckets.size >= MAX_RATE_LIMIT_BUCKETS || (buckets.size > SWEEP_THRESHOLD && now - lastSweepAt >= SWEEP_INTERVAL_MS)) {
      lastSweepAt = now;
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k);
      }
      while (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey === undefined) break;
        buckets.delete(oldestKey);
      }
    }
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;

  const remaining = Math.max(0, max - entry.count);
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  res.setHeader('X-RateLimit-Limit', String(max));
  res.setHeader('X-RateLimit-Remaining', String(remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

  if (entry.count > max) {
    res.setHeader('Retry-After', String(retryAfter));
    res.status(429).json({
      success: false,
      error: 'Server menerima terlalu banyak permintaan dari kamu. Tunggu sebentar, lalu coba lagi.',
      retry_after: retryAfter,
    });
    return false;
  }
  return true;
}