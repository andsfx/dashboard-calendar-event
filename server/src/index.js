/**
 * Express entrypoint — backend REST VPS (Opsi B: Supabase dilepas total).
 *
 * Booting TANPA database tetap jalan (graceful): setiap endpoint yang butuh
 * DB merespons 503 bersih. Envelope respons mengikuti api/*.js legacy:
 *   { success: boolean, error?: string, data?: unknown }
 *
 * Routes:
 *   GET  /api/v1/events          — daftar event (public, tanpa PII)
 *   GET  /api/v1/events/:id      — detail event (public, tanpa PII)
 *   GET  /api/v1/calendar.ics    — feed ICS langganan publik (event belum selesai)
 *   GET  /api/v1/themes          — annual themes
 *   GET  /api/v1/holidays        — hari libur
 *   GET  /api/v1/news            — artikel published
 *   GET  /api/v1/news/:slug      — detail artikel by slug
 *   GET  /api/v1/albums          — photo albums + photos
 *   GET  /api/v1/albums/:slug    — detail album by slug
 *   GET  /api/v1/areas           — event areas (+ photos)
 *   GET  /api/v1/settings/:key   — site setting by key (JSON value)
 *   POST /api/v1/tenant-event-proposals            — pengajuan kolaborasi tenant (publik)
 *   POST /api/v1/tenant-event-proposals/attachment — presign lampiran proposal (publik terbatas)
 *   POST /api/v1/auth/login      — login (bcrypt + JWT cookie)
 *   POST /api/v1/auth/logout     — logout (clear cookie)
 *   GET  /api/v1/auth/me         — sesi aktif
 *   POST /api/v1/admin/:action   — aksi admin (mirror ACTION_SCHEMAS, staff roles)
 *   GET  /healthz                — health check (tanpa DB)
 *
 * Env:
 *   PORT           default 3001
 *   DATABASE_URL   pg connection string (wajib utk data; boot tanpa ini aman)
 *   JWT_SECRET     tanda tangan JWT (wajib utk auth; boot tanpa ini aman,
 *                  /auth/login + /auth/me akan 503/500 bersih)
 *   CORS_ORIGIN    daftar origin dipisah koma; entri ber-'*' = pola glob
 *                  beranchor (lib/corsOrigin.js); kosong = default-deny
 *                  untuk request lintas-origin ber-browser (produksi set ini)
 *   COOKIE_DOMAIN  opsional; Scope Domain cookie
 */
import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';

import { db, isDbReady } from './db.js';
import publicRouter from './routes/public.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';
import r2Router from './r2.js';
import surveyRouter from './routes/survey.js';
import tenantRouter from './routes/tenant.js';
import extraRouter from './routes/extra.js';
import exhibitionsRouter from './routes/exhibitions.js';
import tenantProposalsRouter from './routes/tenantProposals.js';
import tenantParticipationsRouter from './routes/tenantParticipations.js';
import { buildOriginMatcher, corsOptions, mutationOriginGuard } from './lib/corsOrigin.js';
import { getTrustedProxyCidrs } from './lib/rateLimit.js';
import { mapPgInputError } from './lib/pgErrors.js';

const app = express();
app.disable('x-powered-by');

// Trust proxy SEMPIT: hanya 1 hop tepercaya (nginx container, 172.19.0.0/16)
// + loopback. 'true' (percaya semua) membuat req.ip = XFF[0] palsu kiriman
// klien — sumber spoof rate-limit (audit 2026-09-09).
// Daftar yang sama dengan `clientIp` (env TRUSTED_PROXY_CIDRS), diambil dari
// rateLimit.js supaya req.ip dan kunci rate-limit tidak pernah memakai
// pandangan proxy yang berbeda. Entri tidak valid sudah dibuang di sana:
// proxy-addr MELEMPAR TypeError untuk entri non-IP, jadi meneruskan daftar
// mentah akan meng-crash API saat boot gara-gara satu typo.
app.set('trust proxy', getTrustedProxyCidrs());

// Whitelist strict (CORS_ORIGIN): entri eksak + pola glob beranchor — aturan
// `*` ada di lib/corsOrigin.js. Origin tak dikenal → 403, dan gejalanya di UI
// adalah "Gagal memuat data event" + dashboard tak bisa login, karena browser
// menolak membaca responsnya. Tanpa konfigurasi → default-deny; tanpa Origin
// (same-origin, dev server proxy, curl) selalu lolos dan tak terdampak.
const isAllowedOrigin = buildOriginMatcher(process.env.CORS_ORIGIN);

app.use(cors(corsOptions(isAllowedOrigin)));
// Guard Origin/Referer untuk MUTASI: CORS tidak mencegah browser mengirim
// POST lintas situs (hanya mencegah membacanya). Origin asing atau Referer
// asing saat Origin tidak ada → 403 sebelum body/sesi diproses. Request tanpa
// keduanya (curl, healthcheck, cron) tetap lolos.
app.use(mutationOriginGuard(isAllowedOrigin));
// `inflate: false` menolak body ber-`Content-Encoding` (415) alih-alih
// mengembanginya. Mitigasi GHSA-27r3-jxmh-p828: body-parser 1.20.x rentan DoS
// lewat byte sisa setelah body terkompresi — kita tidak pernah butuh body
// terkompresi (SPA mengirim JSON polos tanpa Content-Encoding), jadi jalur itu
// ditutup tanpa mengubah parsing JSON biasa. Advisory terkait:
// https://github.com/advisories/GHSA-27r3-jxmh-p828
//
// Batas ukuran dibedakan per jalur: hanya jalur admin yang butuh 5 MB (PDF
// surat dikirim sebagai base64 di createLetter/updateLetter); endpoint publik
// dan survei anonim cukup 256 KB, jadi body besar tidak bisa dipakai untuk
// membebani server lewat rute yang terbuka tanpa login.
const jsonAdmin = express.json({ limit: '5mb', inflate: false });
const jsonPublic = express.json({ limit: '256kb', inflate: false });
app.use((req, res, next) => {
  const isAdminPath = req.path === '/api/v1/admin' || req.path.startsWith('/api/v1/admin/');
  return (isAdminPath ? jsonAdmin : jsonPublic)(req, res, next);
});
app.use(cookieParser());

// Middleware: semua request yang menyentuh DB mendapat status DB terkini.
app.use((req, _res, next) => {
  req.db = db;
  req.dbReady = isDbReady();
  next();
});

app.use('/api/v1', publicRouter);
app.use('/api/v1', extraRouter);
app.use('/api/v1', exhibitionsRouter);
app.use('/api/v1', tenantProposalsRouter);
app.use('/api/v1', tenantParticipationsRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/r2', r2Router);
app.use('/api/v1/survey', surveyRouter);
app.use('/api/v1/tenant', tenantRouter);

// Health check tanpa DB (untuk docker healthcheck / uptime probe).
app.get('/healthz', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', db: isDbReady() } });
});

// 404 JSON (bukan HTML) — konsisten dengan envelope.
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint tidak ditemukan' });
});

// Error handler terakhir — selalu envelope JSON.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  // Detail koneksi (host/port/driver pg) hanya ke log server — klien menerima
  // pesan generik. `db.js` menyisipkan lastError ke err.message.
  if (err?.code === 'DB_UNAVAILABLE') {
    console.error('[api] database tidak tersedia:', err?.message || err);
    return res.status(503).json({ success: false, error: 'Database tidak tersedia. Coba lagi beberapa saat.' });
  }

  // SQLSTATE dari input klien (22P02 UUID/array, 22007 tanggal, 23503 FK,
  // 22001 terlalu panjang, 23514 CHECK) → 400 dengan pesan yang bisa
  // ditindaklanjuti, bukan 500 generik. Pemetaan dipusatkan di lib/pgErrors.js.
  const inputError = mapPgInputError(err);
  if (inputError) {
    return res.status(inputError.status).json({ success: false, error: inputError.error });
  }

  const status = err?.status || err?.statusCode || 500;
  const isServerError = status >= 500;
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && status === 400 && 'body' in err)) {
    return res.status(400).json({ success: false, error: 'Format JSON permintaan tidak valid. Periksa isi data yang dikirim.' });
  }
  if (err?.type === 'entity.too.large' || status === 413) {
    return res.status(413).json({ success: false, error: 'Ukuran data permintaan terlalu besar.' });
  }
  if (err?.type === 'encoding.unsupported' || status === 415) {
    return res.status(415).json({ success: false, error: 'Format pengodean permintaan tidak didukung.' });
  }
  // 4xx = pesan yang memang disusun untuk pengguna. 5xx = pesan internal
  // (termasuk teks Postgres seperti "date/time field value out of range")
  // yang tidak boleh keluar ke klien, apalagi klien anonim.
  const message = isServerError
    ? 'Terjadi kesalahan server. Coba lagi.'
    : (err?.message || 'Permintaan tidak dapat diproses.');
  if (isServerError) console.error('[api] error:', err?.code ? `${err.code}: ${err.message}` : (err?.message || String(err)));
  res.status(status).json({ success: false, error: message });
});

const PORT = Number(process.env.PORT || 3001);

// Boot aman: listen dulu, verifikasi DB di latar belakang (warning saja).
const server = app.listen(PORT, () => {
  console.log(`[api] REST server jalan di http://localhost:${PORT} (db: ${isDbReady() ? 'siap' : 'belum-siap'})`);
});

// Shutdown bersih (SIGTERM dari docker stop).
function shutdown() {
  console.log('[api] shutdown ...');
  server.close(() => {
    db.end().catch(() => {}).finally(() => process.exit(0));
  });
  // Paksa keluar bila ada koneksi bandel.
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export default app;