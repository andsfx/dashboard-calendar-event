/**
 * Routes publik — read-only, tanpa auth. Mount di /api/v1.
 *
 *   GET /events              daftar event (tanpa draft; strip PII pic/phone)
 *   GET /events/:id          detail event (404 bila draft/tidak ada)
 *   GET /calendar.ics        feed ICS langganan (event belum selesai, tanpa PII)
 *   GET /themes              annual themes (urut date_start)
 *   GET /holidays            hari libur (urut date_str)
 *   GET /news                artikel status='published' (tanpa konten besar? — kirim semua)
 *   GET /news/:slug          detail artikel by slug (404 bila bukan published)
 *   GET /albums              photo albums + event_photos
 *   GET /albums/:slug        detail album by slug + foto-fotonya
 *   GET  /areas               event areas + area_photos (is_active)
 *   POST /drafts              pensiun (410 Gone); pengajuan event pindah ke /daftar
 *   GET  /letters/:id         surat ter-generate (status active)
 *   GET  /settings/:key       site_settings value JSONB — HANYA key publik (404 lainnya)
 *
 * Semua respons: { success: boolean, data?: unknown, error?: string }.
 * Kolom PII (pic/phone/email dsb) TIDAK pernah dikirim ke publik.
 */
import { Router } from 'express';
import { db } from '../db.js';
import { stripPii } from '../auth.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { jakartaToday, safeDate, notStartedOn, startedOnOrBefore } from '../lib/eventWindow.js';
import { buildCalendarFeed } from '../lib/ics.js';

const router = Router();

/**
 * Kolom untuk KANAL PUBLIK. Dipangkas 2026-11-07: sebelumnya `event_model`,
 * `event_nominal`, `event_model_notes`, `source_draft_id`, dan
 * `organization_id` ikut terkirim padahal tidak dibaca satu pun permukaan
 * publik — field komersial/relasi internal itu hanya dipakai dashboard
 * (`fetchAdminEvents`), yang punya SELECT-nya sendiri. Payload `/events`
 * turun ~32 kB raw (196 kB → 164 kB; ~1,4 kB br — kecil, tapi kolom itu memang
 * tak pernah dibaca kanal publik).
 *
 * Field yang WAJIB tetap ada (dipakai halaman publik):
 *   - `day_time_slots`, `is_multi_day` → status temporal + jam per hari
 *     (EventDetailContent, getStatus)
 *   - `poster_url`, `recurrence_group_id`, `is_recurring` → banner poster dan
 *     penggabungan seri berulang (collapseRecurringSeries)
 *   - `categories`, `priority`, `keterangan` → filter dan detail
 */
const EVENT_SELECT = `
  id, date_str, date_end, day, tanggal, jam, acara, lokasi, area_id, eo,
  keterangan, month, status, category, categories, priority,
  is_multi_day, day_time_slots, event_type, recurrence_group_id, is_recurring,
  poster_url
`;

// ─── GET /events ─────────────────────────────────────────────────
router.get('/events', async (req, res, next) => {
  try {
    // Tanpa PII: pic + phone TIDAK diseleksi (stripPii sebagai garda kedua).
    // Batasi halaman (default 500, maks 1000) supaya channel publik tidak
    // pernah menarik seluruh tabel sekaligus saat data bertambah.
    //
    // Urutan WAJIB upcoming-first sebelum LIMIT: dengan `date_str ASC` murni,
    // begitu jumlah event melewati batas halaman yang terpotong justru event
    // mendatang (dipakai hero + daftar mendatang), bukan arsip lama. Event
    // mendatang naik kronologis; arsip turun (terbaru dulu).
    //
    // Semua pembandingan tanggal lewat helper `eventWindow`: `date_str` TEXT
    // bisa berisi nilai legacy non-ISO, jadi cast dilakukan di dalam CASE
    // helper; "hari ini" dihitung di Asia/Jakarta lalu di-bind sebagai $3
    // (CURRENT_DATE di DB = UTC dan melenceng 00:00–07:00 WIB).
    const limit = Math.min(1000, Math.max(1, parseInt(req.query?.limit || '500', 10) || 500));
    const offset = Math.max(0, parseInt(req.query?.offset || '0', 10) || 0);
    const today = jakartaToday();
    const { rows } = await db.query(`
      SELECT ${EVENT_SELECT}
      FROM events
      WHERE status <> 'draft'
      ORDER BY
        CASE
          WHEN ${notStartedOn('date_str', '$3')} THEN 0
          WHEN ${startedOnOrBefore('date_str', '$3')} THEN 1
          ELSE 2
        END,
        CASE WHEN ${notStartedOn('date_str', '$3')} THEN ${safeDate('date_str')} END ASC,
        CASE WHEN ${startedOnOrBefore('date_str', '$3')} THEN ${safeDate('date_str')} END DESC,
        jam ASC
      LIMIT $1 OFFSET $2
    `, [limit, offset, today]);
    const events = rows.map((r) => stripPii(r, ['pic', 'phone']));
    res.json({ success: true, data: events });
  } catch (err) {
    next(err);
  }
});

// ─── GET /events/:id ─────────────────────────────────────────────
router.get('/events/:id', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT ${EVENT_SELECT} FROM events WHERE id = $1 AND status <> 'draft' LIMIT 1`,
      [req.params.id],
    );
    if (!rows[0]) return res.status(404).json({ success: false, error: 'Event ini tidak ada atau sudah dihapus. Cek daftar event terbaru.' });
    res.json({ success: true, data: stripPii(rows[0], ['pic', 'phone']) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /calendar.ics ───────────────────────────────────────────
/**
 * URL langganan kalender. Isinya event yang belum selesai (ongoing + semua
 * yang akan datang): feed langganan tidak perlu membawa riwayat bertahun-tahun,
 * dan Google/Apple memperlakukan perubahan feed sebagai update entri ber-UID
 * sama. Draft tetap tertutup lewat `status <> 'draft'`.
 *
 * `date_str` TEXT bisa berisi nilai non-tanggal (impor legacy), jadi perbandingan
 * memakai `safeDate` (CASE + regex) seperti `eventWindow.js`, bukan cast langsung.
 */
router.get('/calendar.ics', async (_req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT e.id, e.date_str, e.date_end, e.jam, e.acara,
             COALESCE(ea.name, e.lokasi) AS lokasi, e.keterangan, e.day_time_slots
      FROM events e
      LEFT JOIN event_areas ea ON ea.id = e.area_id
      WHERE e.status <> 'draft'
        AND ${safeDate('e.date_str')} IS NOT NULL
        AND GREATEST(${safeDate('e.date_str')}, COALESCE(e.date_end, ${safeDate('e.date_str')})) >= $1::date
      ORDER BY e.date_str ASC, e.jam ASC
    `, [jakartaToday()]);

    const feed = buildCalendarFeed(rows);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="jadwal-event-mmb.ics"');
    // Perubahan jadwal tidak instan; 5 menit cukup menahan trafik crawler
    // langganan tanpa membuat subscriber melihat data basi terlalu lama.
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(feed);
  } catch (err) {
    next(err);
  }
});

// ─── GET /themes ─────────────────────────────────────────────────
router.get('/themes', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, name, date_start, date_end, color FROM annual_themes ORDER BY date_start ASC',
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// ─── GET /holidays ───────────────────────────────────────────────
router.get('/holidays', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, tanggal, date_str, day, month, name, type, description FROM holidays ORDER BY date_str ASC',
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// ─── GET /news ───────────────────────────────────────────────────
router.get('/news', async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, title, slug, excerpt, content, cover_image_url, author, published_at, created_at, updated_at
       FROM news_articles
       WHERE status = 'published'
       ORDER BY COALESCE(published_at, created_at) DESC`,
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// ─── GET /news/:slug ─────────────────────────────────────────────
router.get('/news/:slug', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, title, slug, excerpt, content, cover_image_url, author, published_at, created_at, updated_at
       FROM news_articles
       WHERE slug = $1 AND status = 'published'
       LIMIT 1`,
      [req.params.slug],
    );
    if (!rows[0]) return res.status(404).json({ success: false, error: 'Artikel ini tidak ada atau sudah diarsipkan. Buka daftar berita untuk artikel terbaru.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ─── GET /albums ─────────────────────────────────────────────────
router.get('/albums', async (_req, res, next) => {
  try {
    // Kolom eksplisit, bukan SELECT *: kolom internal yang ditambah nanti
    // (mis. uploader/note/hidden) tidak otomatis jadi publik. Sama pola
    // dengan EVENT_SELECT di atas.
    const [albums, photos] = await Promise.all([
      db.query(`
        SELECT id, name, slug, description, event_date, cover_photo_url, sort_order,
               event_id, lokasi, theme_id, created_at
        FROM photo_albums ORDER BY sort_order ASC, created_at DESC`),
      db.query(`
        SELECT id, url, caption, event_date, sort_order, album_id, event_id
        FROM event_photos ORDER BY sort_order ASC`),
    ]);
    res.json({ success: true, data: { albums: albums.rows, photos: photos.rows } });
  } catch (err) {
    next(err);
  }
});

// ─── GET /albums/:slug ───────────────────────────────────────────
router.get('/albums/:slug', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT id, name, slug, description, event_date, cover_photo_url, sort_order,
             event_id, lokasi, theme_id, created_at
      FROM photo_albums WHERE slug = $1 LIMIT 1`, [req.params.slug]);
    if (!rows[0]) return res.status(404).json({ success: false, error: 'Album ini tidak ada atau sudah dihapus. Cek daftar album di halaman galeri.' });
    const photos = await db.query(`
      SELECT id, url, caption, event_date, sort_order, album_id, event_id
      FROM event_photos WHERE album_id = $1 ORDER BY sort_order ASC`, [rows[0].id]);
    res.json({ success: true, data: { album: rows[0], photos: photos.rows } });
  } catch (err) {
    next(err);
  }
});

// ─── GET /areas ──────────────────────────────────────────────────
router.get('/areas', async (_req, res, next) => {
  try {
    // Kolom eksplisit — area publik hanya aktif; foto area juga disaring di SQL
    // (plus filter memori sebagai garda kedua) supaya foto area non-aktif tidak
    // pernah ditarik keluar dari DB.
    const [areas, photos] = await Promise.all([
      db.query(`
        SELECT id, name, description, cover_photo_url, sort_order, is_active,
               capacity, space_type, created_at
        FROM event_areas WHERE is_active = true ORDER BY sort_order ASC`),
      db.query(`
        SELECT id, area_id, url, caption, sort_order
        FROM area_photos
        WHERE area_id IN (SELECT id FROM event_areas WHERE is_active = true)
        ORDER BY sort_order ASC`),
    ]);
    const activeAreaIds = new Set((areas.rows || []).map((a) => a.id));
    const activePhotos = (photos.rows || []).filter((p) => activeAreaIds.has(p.area_id));
    res.json({ success: true, data: { areas: areas.rows, photos: activePhotos } });
  } catch (err) {
    next(err);
  }
});

// ─── POST /drafts ────────────────────────────────────────────────
// Pensiun (A-001): pengajuan event publik pindah ke /daftar (pendaftaran
// organisasi). Endpoint lama ditutup permanen dengan 410 Gone supaya klien
// lama tidak diam-diam tetap menyisipkan draft, dan tidak ada jalur tulis
// publik tanpa identitas. Admin tetap membuat draft via POST /admin/action
// (createDraft), bukan lewat rute publik ini.
router.post('/drafts', (_req, res) => {
  res.status(410).json({
    success: false,
    error: 'Pengajuan event lewat halaman ini sudah ditutup. Silakan daftar lewat /daftar.',
  });
});

// ─── GET /letters/:id ─────────────────────────────────────────────
// Baca surat ter-generate (publik — link dibagikan EO via /letter/:id).
// ID `ltr_` + UUID 122-bit tidak bisa ditebak; pemegang tautan memang boleh
// membuka. (Alternatif token per-surat ditolak: memutus tautan lama.)
// Kolom terbatas (tanpa PII pembuat); status archived/deleted → 404.
// noindex: tautan surat memuat PII peserta/tenant dan bukan halaman yang
// boleh diindeks mesin pencari; halaman viewer-nya juga menyuntik meta robots.
router.get('/letters/:id', async (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (!enforceRateLimit(req, res, 'lettersPublic', 30, 60_000)) return;
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const { rows } = await db.query(
      `SELECT id, event_id, draft_event_id, letter_data, pdf_url, pdf_base64, created_at, status
       FROM generated_letters WHERE id = $1 AND status = 'active' LIMIT 1`,
      [req.params.id],
    );
    if (!rows[0]) {
      return res.status(404).json({ success: false, error: 'Surat ini tidak ada atau sudah dinonaktifkan. Minta EO yang membagikan tautan untuk mengirim ulang.' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ─── GET /settings/:key ──────────────────────────────────────────
// Hanya key yang memang dikonsumsi halaman publik. Tanpa allowlist ini endpoint
// adalah pembaca JSONB generik untuk seluruh isi `site_settings` (termasuk key
// internal yang mungkin ditambahkan nanti).
const PUBLIC_SETTINGS_KEYS = new Set([
  'featured_upcoming_event_ids',
  'hero_image',
  'instagram_cache',
  'instagram_posts',
]);

router.get('/settings/:key', async (req, res, next) => {
  if (!PUBLIC_SETTINGS_KEYS.has(req.params.key)) {
    return res.status(404).json({ success: false, error: 'Pengaturan ini tidak tersedia untuk halaman publik.' });
  }
  try {
    const { rows } = await db.query('SELECT value FROM site_settings WHERE key = $1 LIMIT 1', [req.params.key]);
    if (!rows[0]) return res.status(404).json({ success: false, error: 'Nilai untuk pengaturan ini belum diisi.' });
    res.json({ success: true, data: rows[0].value });
  } catch (err) {
    next(err);
  }
});

export default router;