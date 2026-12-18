/**
 * Routes tenant survey — mont di /api/v1/tenant.
 *
 * Pengganti api/tenant-survey.js (?mode=...&action=...) di VPS.
 *
 * Publik (tanpa auth):
 *   GET  /events             event past+ongoing dgn config is_active=true (60/mnt)
 *   GET  /event-info         detail event (bukan draft) + status survey aktif (60/mnt)
 *   GET  /tenants            cari tenant MID aktif (query >= 2 char; tanpa PIC; 30/mnt)
 *   GET  /tenant-detail      id+nama tenant saja (TANPA PIC; 30/mnt)
 *   GET  /check              cek duplikat perangkat (fingerprint; 30/mnt)
 *   POST /submit             submit publik anonim (15 / 15 mnt / IP)
 *   GET  /results-list       hasil submitted+reviewed, PII stripped (40 / mnt)
 *   GET  /results-analytics  agregat analitik publik (40 / mnt)
 *   GET  /results-roster     roster MID aktif tanpa PIC (12 / mnt)
 *   GET  /directory          direktori tenant MID aktif (12 / mnt)
 *
 * Auth (role matrix):
 *   STAFF=[superadmin,admin] → CRUD, review, config, export (CSV+PIC), delete
 *   ANALYTICS_READ=+tenant_relation → analytics, summary, roster
 *   LIST_READ=+eo_tenant → list, get (row milik sendiri; TR & demo PII stripped)
 *   demo → baca seluruh daftar (tanpa tulis), PII disamarkan; TIDAK boleh export
 *   viewer → tidak termasuk permukaan tenant (role survey dibaca di routes/survey.js)
 *
 * Boundary: server kembalikan row mentah snake_case; pemetaan camelCase
 * hanya di src/utils/api/* (client). Envelope GET publik/staff:
 * { success: true, data: ... }; POST flat { success, ... }.
 */
import { Router } from 'express';
import { db } from '../db.js';
import { mapPgInputError } from '../lib/pgErrors.js';
import {
  requireRole,
  logActivity,
  canAccessSurveyEvent,
  STAFF_ROLES,
  ANALYTICS_READ_ROLES_WITH_DEMO,
  LIST_READ_ROLES_WITH_DEMO,
  DEMO_ROLE,
  TENANT_EXPORT_ROLES,
} from '../auth.js';
import { enforceRateLimit, clientIp } from '../lib/rateLimit.js';
import { jakartaToday, startedOnOrBefore, startedStatusCase } from '../lib/eventWindow.js';
import { csvEscape } from '../lib/csv.js';

const router = Router();


// ─── Konfigurasi ───────────────────────────────────────────────────
const MID_API_KEY = process.env.MID_API_KEY || '';
const MID_API_URL = 'https://apiloyalty.metropolitanland.com/getAllTenants';

/** Fail-closed bila kunci MID tidak dikonfigurasi. */
function midConfigured() {
  return Boolean(MID_API_KEY);
}

/**
 * Cache memori singkat daftar tenant MID: setiap permintaan survei publik
 * (validasi tenant, picker, roster) akan memukul upstream yang sama, dan
 * upstream itu lambat/berkuota. TTL pendek supaya data tenant baru tetap
 * muncul cepat.
 *
 * TTL dari env supaya tes bisa mematikan cache (MID_CACHE_TTL_MS=0) dan tidak
 * saling bocor antar kasus. Yang disimpan adalah PROMISE, bukan hasil: request
 * paralel bergabung ke satu panggilan upstream, dan kegagalan tidak di-cache
 * (promise yang ditolak langsung dibuang agar bisa dicoba ulang).
 */
const MID_CACHE_TTL_MS = Number(process.env.MID_CACHE_TTL_MS ?? 60_000);
let midCache = { at: 0, promise: null };

/** Reset cache MID (dipakai tes antar-kasus). */
export function resetMidCacheForTests() {
  midCache = { at: 0, promise: null };
}

/** Fetch tenant aktif dari API loyalitas MID — tanpa PIC. */
async function fetchMidActiveTenants() {
  if (midCache.promise && Date.now() - midCache.at < MID_CACHE_TTL_MS) return midCache.promise;
  const entry = { at: Date.now(), promise: loadMidActiveTenants() };
  entry.promise.catch(() => {
    if (midCache.promise === entry.promise) midCache = { at: 0, promise: null };
  });
  midCache = entry;
  return entry.promise;
}

async function loadMidActiveTenants() {
  const resp = await fetch(MID_API_URL, {
    headers: { 'mid-api-key': MID_API_KEY },
    signal: AbortSignal.timeout(12000),
  });
  if (!resp.ok) {
    const err = new Error(`MID upstream ${resp.status}`);
    err.code = 'UPSTREAM';
    throw err;
  }
  const json = await resp.json();
  const list = Array.isArray(json.data) ? json.data : [];
  const tenants = list
    .filter((t) => String(t.TENANT_STATUS ?? '').toLowerCase() === 'active')
    .map((t) => ({
      id: String(t.TENANT_ID ?? ''),
      name: String(t.TENANT_NAME ?? '').trim(),
      floor: String(t.TENANT_FLOOR ?? '').trim(),
      lot: String(t.TENANT_LOT ?? '').trim(),
      category: String(t.TENANT_CATEGORY ?? '').trim(),
      logo: String(t.TENANT_LOGO ?? '').trim(),
    }))
    .filter((t) => t.id && t.name);
  return tenants;
}

// ─── Helpers ───────────────────────────────────────────────────────
function sanitize(val, maxLen = 1000) {
  if (typeof val !== 'string') return '';
  return val.replace(/\0/g, '').trim().slice(0, maxLen);
}

const SURVEY_OPTIONS = {
  lokasi_zona: ['Atrium Utama', 'Pintu Utara 2', 'Lantai Dasar', 'Lantai 1', 'Lantai 2', 'Lantai 3'],
  kategori: [
    'Food & Beverage (F&B)',
    'Fashion & Aksesoris',
    'Lifestyle & Hobi',
    'Hiburan / Mainan Anak',
    'Servis / Jasa',
    'Supermarket / Department Store',
  ],
  kenaikan_traffic: ['Signifikan', 'Sedikit Naik', 'Tidak Ada', 'Menurun'],
  kenaikan_sales: [
    'Tidak ada kenaikan / Sama saja',
    '< 10%',
    '10% - 30%',
    '30% - 50%',
    '> 50%',
  ],
};

/**
 * Label Bahasa Indonesia untuk pesan validasi. WAJIB di module scope.
 *
 * Regresi: `LABELS` pernah dideklarasikan di dalam `pushTextLimitErrors`,
 * padahal dipakai juga oleh `validateDraftSubmission`. Dua pemakai yang
 * tidak bisa saling melihat → `ReferenceError: LABELS is not defined` saat
 * `POST /api/v1/tenant/create` menerima enum di luar daftar, yang manifest
 * sebagai HTTP 500 (bukan 400 + pesan yang bisa ditindaklanjuti). `server/`
 * tidak dicek tsc dan tidak diimpor tes, jadi ReferenceError seperti ini
 * lolos tooling apa pun — hanya muncul saat endpoint dipanggil produksi.
 */
const LABELS = {
  feedback_teks: 'Teks masukan',
  feedback_comment: 'Komentar',
  improvement_suggestion: 'Saran perbaikan',
  pic_name: 'Nama penanggung jawab',
  pic_phone: 'Nomor telepon penanggung jawab',
  lokasi_zona: 'Lokasi/zona',
  kategori: 'Kategori',
  kenaikan_traffic: 'Kenaikan traffic',
  kenaikan_sales: 'Kenaikan sales',
  venue_rating: 'Rating venue',
  management_rating: 'Rating manajemen',
  event_organization_rating: 'Rating organisasi event',
  booth_facility_rating: 'Rating fasilitas booth',
  overall_rating: 'Rating keseluruhan',
  sales_lift_pct: 'Kenaikan penjualan (%)',
  traffic_lift_pct: 'Kenaikan pengunjung (%)',
};

/**
 * Normalisasi input ke enum `business_category_enum` Postgres ('fnb','retail',
 * 'jasa','other'). Kolomnya USER-DEFINED enum, jadi string asing tidak bisa
 * "dibiarkan ke CHECK" — harus dipetakan ke nilai yang valid SEBELUM query,
 * atau insert gagal dengan error 22P02 yang bocor sebagai HTTP 500.
 * Nilai kosong = null (field opsional), bukan 'other' paksa.
 */
function businessCategory(value) {
  if (value == null || value === '') return null;
  const v = String(value).trim().toLowerCase();
  return BUSINESS_CATEGORIES.has(v) ? v : null;
}

/**
 * Normalisasi `business_subcategory`: CHECK Postgres mewajibkan NULL atau
 * panjang 1..50 (`tenant_event_surveys_business_subcategory_length`). String
 * kosong / spasi-saja WAJIB dipetakan ke null agar tidak memicu 23514.
 */
function businessSubcategory(value) {
  if (value == null) return null;
  const cleaned = sanitize(String(value), 50);
  return cleaned === '' ? null : cleaned;
}

/**
 * Persentase kenaikan — kolom NUMERIC(5,2) dengan CHECK -100..1000.
 * Input form dikirim sebagai string dan bisa kosong. Nilai di luar rentang
 * dikembalikan null (bukan diteruskan): CHECK melanggar → 23514 → 500 opak,
 * padahal isian ini tidak wajib.
 */
function liftPct(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < -100 || n > 1000) return null;
  return n;
}
/** Semua kolom rating self-assessment: CHECK 1..5 di schema.sql. */
const RATING_FIELDS = [
  'venue_rating', 'management_rating', 'event_organization_rating', 'booth_facility_rating', 'overall_rating',
];

/**
 * Nilai rating yang aman ditulis: kosong → null, selain itu harus bilangan
 * bulat 1..5. Di luar itu ditolak pemanggil (400), bukan dibiarkan sampai
 * CHECK Postgres (23514 → 500 opak).
 */
function parseRating(value) {
  if (value === null || value === undefined || value === '') return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false };
  return { ok: true, value: n };
}

/** Nilai yang diizinkan enum `business_category_enum` (lihat schema.sql §0). */
const BUSINESS_CATEGORIES = new Set(['fnb', 'retail', 'jasa', 'other']);

function pushTextLimitErrors(body, errors) {
  const limits = [
    ['feedback_teks', 2000],
    ['feedback_comment', 2000],
    ['improvement_suggestion', 2000],
    ['pic_name', 100],
    ['pic_phone', 20],
  ];

  for (const [field, max] of limits) {
    const raw = body[field];
    if (raw != null && String(raw).length > max) {
      errors.push(`${LABELS[field] ?? field} terlalu panjang, maksimal ${max} huruf.`);
    }
  }
}

function validatePublicSubmission(body) {
  const errors = [];

  if (!body.event_id || typeof body.event_id !== 'string' || !body.event_id.trim()) {
    errors.push('Event survey belum terpilih. Buka ulang tautan survey.');
  }

  if (!body.nama_gerai || typeof body.nama_gerai !== 'string' || !body.nama_gerai.trim()) {
    errors.push('Nama tenant belum diisi. Tulis nama gerai kamu.');
  } else if (body.nama_gerai.trim().length > 100) {
    errors.push('Nama tenant terlalu panjang, maksimal 100 huruf.');
  }

  if (!body.lokasi_zona || !SURVEY_OPTIONS.lokasi_zona.includes(body.lokasi_zona)) {
    errors.push('Pilih lokasi/zona dari daftar yang tersedia.');
  }
  if (!body.kategori || !SURVEY_OPTIONS.kategori.includes(body.kategori)) {
    errors.push('Pilih kategori gerai dari daftar yang tersedia.');
  }
  if (!body.kenaikan_traffic || !SURVEY_OPTIONS.kenaikan_traffic.includes(body.kenaikan_traffic)) {
    errors.push('Pilih perkiraan kenaikan pengunjung dari daftar yang tersedia.');
  }
  if (!body.kenaikan_sales || !SURVEY_OPTIONS.kenaikan_sales.includes(body.kenaikan_sales)) {
    errors.push('Pilih perkiraan kenaikan penjualan dari daftar yang tersedia.');
  }

  pushTextLimitErrors(body, errors);
  return errors;
}

/**
 * Validator untuk DRAFT (`POST /create`, yang selalu menyisipkan status
 * 'draft'). Berbeda dari `validatePublicSubmission` yang menuntut semua pilihan
 * enum terisi: draft sengaja boleh setengah jadi. Yang tetap ditegakkan adalah
 * ID event dan batas panjang teks; field enum hanya divalidasi BILA terisi,
 * supaya draft yang dikirim bertahap tidak pernah ditolak karena belum lengkap.
 */
function validateDraftSubmission(body) {
  const errors = [];

  if (!body.event_id || typeof body.event_id !== 'string' || !body.event_id.trim()) {
    errors.push('Event survey belum terpilih. Buka ulang tautan survey.');
  }

  const enumFields = ['lokasi_zona', 'kategori', 'kenaikan_traffic', 'kenaikan_sales'];
  for (const field of enumFields) {
    const value = body[field];
    if (value == null || value === '') continue; // draft: boleh belum diisi
    if (!SURVEY_OPTIONS[field].includes(value)) {
      errors.push(`${LABELS[field] ?? field} tidak ada di daftar pilihan. Pilih ulang dari daftar.`);
    }
  }

  if (body.nama_gerai != null && sanitize(body.nama_gerai).length > 100) {
    errors.push('Nama tenant terlalu panjang, maksimal 100 huruf.');
  }

  // Rating & persentase: kolomnya punya CHECK (1..5 dan -100..1000). Tanpa
  // validasi di sini, nilai di luar rentang lolos ke Postgres → 23514 → 500
  // "Server sedang bermasalah", padahal pengguna bisa memperbaiki isiannya.
  for (const field of RATING_FIELDS) {
    if (body[field] === undefined) continue;
    const parsed = parseRating(body[field]);
    if (!parsed.ok) errors.push(`${LABELS[field] ?? field} harus angka 1 sampai 5.`);
  }
  for (const field of ['sales_lift_pct', 'traffic_lift_pct']) {
    if (body[field] === undefined || body[field] === null || body[field] === '') continue;
    const n = Number(body[field]);
    if (!Number.isFinite(n) || n < -100 || n > 1000) {
      errors.push(`${LABELS[field] ?? field} harus angka antara -100 dan 1000.`);
    }
  }

  pushTextLimitErrors(body, errors);
  return errors;
}

const V3_MARKER_FIELDS = ['nama_gerai', 'lokasi_zona', 'kategori', 'kenaikan_traffic', 'kenaikan_sales', 'feedback_teks', 'tenant_id'];

function hasV3Shape(row) {
  return V3_MARKER_FIELDS.some(field => row[field] != null && String(row[field]).trim() !== '');
}

function validateSurveyCompletion(row) {
  // ponytail: hanya baris v2 yang sudah memiliki rating memakai kontrak lama; draft kosong wajib melengkapi v3.
  if (!hasV3Shape(row) && RATING_FIELDS.some(field => row[field] != null)) return [];
  const errors = validatePublicSubmission(row);
  if (typeof row.tenant_id !== 'string' || !row.tenant_id.trim() || row.tenant_id.length > 100) {
    errors.push('Pilih tenant dari daftar, bukan ketik bebas.');
  }
  return errors;
}

async function assertActiveMidTenant(tenantId) {
  const fail = (status, message) => Object.assign(new Error(message), { status, code: 'MID_VALIDATION' });
  if (!midConfigured()) throw fail(503, 'Layanan data tenant belum terhubung. Coba lagi beberapa saat.');
  let list;
  try {
    list = await fetchMidActiveTenants();
  } catch {
    throw fail(502, 'Server belum bisa memverifikasi tenant. Coba lagi sebentar.');
  }
  if (!list.some(tenant => tenant.id === tenantId.trim())) {
    throw fail(400, 'Pilih tenant dari daftar, bukan ketik bebas.');
  }
}

/** Config tidak ada = inactive (default aman untuk publik). */
async function tenantSurveyActive(eventId, client = db) {
  const { rows } = await client.query(
    'SELECT is_active FROM tenant_survey_config WHERE event_id = $1 LIMIT 1',
    [eventId],
  );
  return rows[0]?.is_active === true;
}

/**
 * PII strip utk tenant_relation & demo — null/'' utk field kontak, plus
 * metadata perangkat: `ip_address`, `user_agent`, `device_fingerprint` cukup
 * untuk melacak perangkat fisik satu orang, jadi tidak ikut keluar.
 */
function stripSurveyPii(row) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  out.pic_name = null;
  out.pic_phone = null;
  out.tenant_email = '';
  out.tenant_phone = '';
  out.ip_address = null;
  out.user_agent = null;
  out.device_fingerprint = null;
  return out;
}

/** Peta row sesuai role: tenant_relation & demo → PII stripped. */
function mapRowsForRole(rows, role) {
  if (role !== 'tenant_relation' && role !== DEMO_ROLE) return rows;
  return (rows || []).map(stripSurveyPii);
}

/**
 * UID scope utk tenant (bukan superset staff): hanya milik sendiri.
 * Demo BUKAN tenant — ia boleh melihat seluruh permukaan (read-only), jadi
 * tidak boleh jatuh ke cabang "hanya baris milik sendiri" (dulu True → semua
 * row tersaring habis dan demo melihat daftar kosong).
 */
function isScopedTenant(role) {
  if (role === DEMO_ROLE) return false;
  return !STAFF_ROLES.includes(role) && role !== 'tenant_relation';
}

// ═══════════════════════════════════════════════════════════════════
// PUBLIC
// ═══════════════════════════════════════════════════════════════════

// ─── GET /events — event yang SUDAH MULAI + survey aktif ───────────
//
// Status event diturunkan dari tanggal (ADR 002), bukan dari kolom
// `events.status` yang basi: `publishDraft` tidak pernah mengisinya, jadi tiap
// event dari draft terkunci 'upcoming' (produksi 258/258) dan filter
// `status IN ('past','ongoing')` hanya mengembalikan 1 dari 5 event aktif.
// Kolom `status` kini hanya dibaca untuk menyingkirkan draft (gerbang
// visibilitas publik), bukan untuk menentukan waktu.
router.get('/events', async (req, res, next) => {
  // 60 / menit — endpoint publik yang dipanggil tiap muat halaman survey.
  if (!enforceRateLimit(req, res, 'tenant-events', 60, 60_000)) return;
  try {
    const { rows: configs } = await db.query(
      'SELECT event_id FROM tenant_survey_config WHERE is_active = true',
    );
    const activeIds = configs.map((c) => c.event_id).filter(Boolean);
    if (activeIds.length === 0) {
      return res.json({ success: true, data: { events: [] } });
    }
    const { rows } = await db.query(
      `SELECT e.id, e.acara, e.tanggal, e.lokasi, e.eo,
              ${startedStatusCase('e.date_str', 'e.date_end', '$2')} AS status
       FROM events e
       WHERE e.status <> 'draft'
         AND ${startedOnOrBefore('e.date_str', '$2')}
         AND e.id = ANY($1::text[])
       ORDER BY e.date_str DESC
       LIMIT 200`,
      [activeIds, jakartaToday()],
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /event-info ───────────────────────────────────────────────
router.get('/event-info', async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-event-info', 60, 60_000)) return;
  const eventId = String(req.query?.event_id || '').trim();
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });

  try {
    // Draft tidak pernah publik: tanpa guard ini siapa pun yang menebak/melihat
    // id draft bisa membaca detail event yang belum terbit.
    const { rows } = await db.query(
      "SELECT id, acara, tanggal, lokasi, eo, status FROM events WHERE id = $1 AND status <> 'draft' LIMIT 1",
      [eventId],
    );
    if (!rows[0]) return res.status(404).json({ success: false, error: 'Event ini tidak ada atau sudah dihapus. Buka ulang tautan survey.' });
    const isActive = await tenantSurveyActive(eventId);
    return res.json({ success: true, data: { ...rows[0], is_active: isActive } });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /tenants — pencarian tenant MID (tanpa PIC) ───────────────
router.get('/tenants', async (req, res, next) => {
  // 30 / menit — endpoint ini memanggil API upline MID, jadi lebih ketat.
  if (!enforceRateLimit(req, res, 'tenant-list', 30, 60_000)) return;
  const q = String(req.query?.q || '').trim().toLowerCase();
  if (q.length < 2) {
    return res.status(400).json({
      success: false,
      error: 'Tulis minimal 2 huruf untuk mencari tenant.',
      data: [],
    });
  }
  if (!midConfigured()) {
    return res.status(500).json({ success: false, error: 'Konfigurasi server tidak lengkap' });
  }

  try {
    const list = await fetchMidActiveTenants();
    const tenants = list
      .filter((t) => t.name.toLowerCase().includes(q))
      .slice(0, 50)
      .map((t) => ({
        ...t,
        pic: '',
        picTelp: '',
        status: 'active',
        participantEvoucher: '',
      }));
    return res.json({ success: true, data: tenants });
  } catch (err) {
    console.error('[tenant/tenants]', err);
    if (!midConfigured()) return res.status(500).json({ success: false, error: 'Layanan data tenant belum terhubung. Coba lagi beberapa saat atau hubungi admin.' });
    if (err?.code === 'UPSTREAM') return res.status(502).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
    return res.status(500).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
  }
});

// ─── GET /tenant-detail — nama tenant publik (TANPA PIC) ────────────
// Endpoint ini publik: siapa pun bisa memanggilnya tanpa auth. Karena itu
// hanya `{ id, name }` yang boleh keluar — PIC dan nomor teleponnya adalah
// data pribadi tenant, bukan bagian dari konfirmasi "tenant ini siapa".
router.get('/tenant-detail', async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-detail', 30, 60_000)) return;
  const id = String(req.query?.id || '').trim();
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });
  if (!midConfigured()) return res.status(500).json({ success: false, error: 'Layanan data tenant belum terhubung. Coba lagi beberapa saat atau hubungi admin.' });

  try {
    const resp = await fetch(MID_API_URL, {
      headers: { 'mid-api-key': MID_API_KEY },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return res.status(502).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
    const json = await resp.json();
    const list = Array.isArray(json.data) ? json.data : [];
    const t = list.find((x) => String(x.TENANT_ID ?? '') === id);
    if (!t) return res.status(404).json({ success: false, error: 'Tenant ini tidak ada di daftar. Cari ulang dengan nama lain.' });

    return res.json({
      success: true,
      data: {
        id: String(t.TENANT_ID ?? ''),
        name: String(t.TENANT_NAME ?? '').trim(),
      },
    });
  } catch (err) {
    console.error('[tenant/tenant-detail]', err);
    return res.status(500).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
  }
});

// ─── GET /check — duplikat perangkat (publik) ──────────────────────
router.get('/check', async (req, res, next) => {
  // 30 / menit — dipanggil sebelum submit; tanpa batas ini fingerprint bisa
  // dienumerasi (respons mengungkap device mana yang sudah mengisi).
  if (!enforceRateLimit(req, res, 'tenant-check', 30, 60_000)) return;
  const eventId = String(req.query?.event_id || '').trim();
  const fingerprint = String(req.query?.fingerprint || '').trim();
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });
  if (!fingerprint) return res.json({ success: true, data: { submitted: false } });

  try {
    const { rows } = await db.query(
      `SELECT EXISTS (
         SELECT 1 FROM tenant_event_surveys
         WHERE event_id = $1 AND device_fingerprint = $2
           AND tenant_user_id IS NULL AND status IN ('submitted','reviewed')
       ) AS submitted`,
      [eventId, fingerprint],
    );
    return res.json({ success: true, data: { submitted: !!rows[0]?.submitted } });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /submit — publik anonim ──────────────────────────────────
router.post('/submit', async (req, res, next) => {
  // 15 submit / 15 mnt per IP (mirror api/tenant-survey.js).
  if (!enforceRateLimit(req, res, 'tenant-survey-submit', 15, 15 * 60 * 1000)) return;

  const body = req.body || {};

  const errors = validatePublicSubmission(body);
  if (typeof body.tenant_id !== 'string' || !body.tenant_id.trim() || body.tenant_id.length > 100) {
    errors.push('Pilih tenant dari daftar, bukan ketik bebas.');
  }
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }

  const fingerprint = sanitize(body.device_fingerprint || '', 100);
  if (!fingerprint) {
    return res.status(400).json({
      success: false,
      error: 'Perangkat kamu belum terdaftar dengan benar. Muat ulang halaman lalu kirim ulang survey.',
    });
  }

  const eventId = sanitize(body.event_id, 200);

  try {
    await assertActiveMidTenant(body.tenant_id);
    const outcome = await db.withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`tenant-survey:${eventId}:${fingerprint}`]);
      const { rows: dup } = await client.query(
      `SELECT 1 FROM tenant_event_surveys
       WHERE event_id = $1 AND device_fingerprint = $2
         AND tenant_user_id IS NULL AND status IN ('submitted','reviewed')
       LIMIT 1`,
      [eventId, fingerprint],
    );
    if (dup[0]) {
      return { status: 409, body: {
        success: false,
        error: 'Perangkat ini sudah mengirim survey untuk event ini. Terima kasih sudah berpartisipasi.',
        already_submitted: true,
      } };
    }

    const { rows: eventRow } = await client.query("SELECT id FROM events WHERE id = $1 AND status <> 'draft' LIMIT 1", [eventId]);
    if (!eventRow[0]) return { status: 404, body: { success: false, error: 'Event ini tidak ada atau sudah dihapus. Buka ulang tautan survey.' } };

    const active = await tenantSurveyActive(eventId, client);
    if (!active) {
      return { status: 403, body: {
        success: false,
        error: 'Periode survey untuk event ini sudah ditutup. Terima kasih atas ketertarikannya.',
      } };
    }

    const { rows } = await client.query(
      `INSERT INTO tenant_event_surveys
        (event_id, tenant_user_id, tenant_name, tenant_organization, tenant_email, tenant_phone,
         business_category, business_subcategory, venue_rating, management_rating,
         event_organization_rating, booth_facility_rating, overall_rating,
         sales_lift_pct, traffic_lift_pct,
         feedback_comment, improvement_suggestion, nama_gerai, lokasi_zona, kategori,
         kenaikan_traffic, kenaikan_sales, feedback_teks, tenant_id,
         pic_name, pic_phone, device_fingerprint, ip_address, user_agent, status, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
               $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31)
       RETURNING id, created_at`,
      [
        eventId,
        null,
        null, null, null, null,
        null, null, null, null,
        null, null, null,
        null, null,
        sanitize(body.feedback_comment || '', 2000),
        sanitize(body.improvement_suggestion || '', 2000),
        sanitize(body.nama_gerai || '', 100),
        body.lokasi_zona || null,
        body.kategori || null,
        body.kenaikan_traffic || null,
        body.kenaikan_sales || null,
        sanitize(body.feedback_teks || '', 2000),
        sanitize(body.tenant_id || '', 100),
        sanitize(body.pic_name || '', 100),
        sanitize(body.pic_phone || '', 20),
        fingerprint,
        clientIp(req),
        sanitize(req.headers['user-agent'] || '', 500),
        'submitted',
        new Date().toISOString(),
      ],
    );
    const row = rows[0] || null;
    return { status: 201, body: { success: true, id: row?.id || '', created_at: row?.created_at || null } };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    if (err?.code === 'MID_VALIDATION') return res.status(err.status).json({ success: false, error: err.message });
    // Partial unique violation (23505) → ramah pengguna (pola legacy).
    if (String(err?.code) === '23505') {
      return res.status(409).json({
        success: false,
        error: 'Perangkat ini sudah mengirim survey untuk event ini. Terima kasih sudah berpartisipasi.',
        already_submitted: true,
      });
    }
    return next(err);
  }
});

// ─── GET /results-list ─────────────────────────────────────────────
const PUBLIC_RESULTS_SELECT = [
  'id', 'event_id', 'tenant_id', 'tenant_name', 'nama_gerai', 'lokasi_zona', 'kategori',
  'kenaikan_traffic', 'kenaikan_sales', 'feedback_teks', 'status',
  'submitted_at', 'created_at', 'updated_at',
].join(',');

router.get('/results-list', async (req, res, next) => {
  // 40 req / mnt per IP.
  if (!enforceRateLimit(req, res, 'results-list', 40, 60_000)) return;

  const eventId = String(req.query?.event_id || '').trim();
  try {
    const { rows } = await db.query(
      `SELECT ${PUBLIC_RESULTS_SELECT}
       FROM tenant_event_surveys
       WHERE status IN ('submitted', 'reviewed')
         AND ($1 = '' OR event_id = $1)
       ORDER BY created_at DESC
       LIMIT 3000`,
      [eventId],
    );
    // Defense in depth — jangan pernah bocorkan PII.
    return res.json({ success: true, data: rows.map(stripSurveyPii) });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /results-analytics — agregat publik ───────────────────────
router.get('/results-analytics', async (req, res, next) => {
  // 40 req / mnt per IP.
  if (!enforceRateLimit(req, res, 'results-analytics', 40, 60_000)) return;

  const group = String(req.query?.group || 'tenant').trim();
  const eventId = String(req.query?.event_id || '').trim() || null;
  const allowedGroups = new Set(['tenant', 'event', 'month']);
  const groupBy = allowedGroups.has(group) ? group : 'tenant';

  try {
    const where = [`status IN ('submitted', 'reviewed')`];
    const params = [];
    if (eventId) {
      params.push(eventId);
      where.push(`event_id = $${params.length}`);
    }
    const whereSql = where.join(' AND ');

    let select;
    let groupClause;
    let order;
    let limitClause = '';
    if (groupBy === 'month') {
      select = `
        to_char(DATE_TRUNC('month', COALESCE(submitted_at, created_at)), 'YYYY-MM') AS period,
        COUNT(*)::int AS total_submissions,
        COUNT(*) FILTER (WHERE venue_rating IS NOT NULL)::int AS v2_count,
        COUNT(*) FILTER (WHERE venue_rating IS NULL AND nama_gerai IS NOT NULL)::int AS v3_count,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY period`;
      order = `ORDER BY period DESC`;
      limitClause = ` LIMIT 12`;
    } else if (groupBy === 'event') {
      select = `
        event_id,
        COUNT(*)::int AS total_surveys,
        COUNT(*) FILTER (WHERE status IN ('submitted', 'reviewed'))::int AS submitted_surveys,
        COUNT(DISTINCT nama_gerai) FILTER (WHERE nama_gerai IS NOT NULL AND nama_gerai <> '')::int AS unique_tenants,
        COUNT(DISTINCT kategori) FILTER (WHERE kategori IS NOT NULL AND kategori <> '')::int AS unique_categories,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        MAX(created_at) AS last_survey_at,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY event_id`;
      order = `ORDER BY submitted_surveys DESC`;
    } else {
      // `tenant_user_id` (UUID akun) sengaja TIDAK dipilih di endpoint publik
      // ini: cukup nama organisasi yang ditampilkan. GROUP BY tetap memakai
      // kolom itu agar satu baris tetap = satu tenant.
      select = `
        tenant_organization,
        COUNT(*)::int AS total_surveys,
        COUNT(*) FILTER (WHERE status IN ('submitted', 'reviewed'))::int AS submitted_surveys,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        MAX(created_at) AS last_survey_at,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY tenant_user_id, tenant_organization`;
      order = `ORDER BY submitted_surveys DESC`;
    }

    const { rows } = await db.query(
      `SELECT ${select} FROM tenant_event_surveys WHERE ${whereSql} ${groupClause} ${order}${limitClause}`,
      params,
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /results-roster — roster MID tanpa PIC (publik) ───────────
router.get('/results-roster', async (req, res, next) => {
  // MID upstream mahal — limit ketat.
  if (!enforceRateLimit(req, res, 'results-roster', 12, 60_000)) return;
  if (!midConfigured()) return res.status(500).json({ success: false, error: 'Layanan data tenant belum terhubung. Coba lagi beberapa saat atau hubungi admin.' });

  try {
    const tenants = await fetchMidActiveTenants();
    tenants.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return res.json({ success: true, data: tenants });
  } catch (err) {
    console.error('[tenant/results-roster]', err);
    if (err?.code === 'UPSTREAM') return res.status(502).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
    return res.status(500).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
  }
});

// ─── GET /directory — direktori tenant MID (publik) ────────────────
router.get('/directory', async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'directory', 12, 60_000)) return;
  if (!midConfigured()) return res.status(500).json({ success: false, error: 'Layanan data tenant belum terhubung. Coba lagi beberapa saat atau hubungi admin.' });

  try {
    const tenants = await fetchMidActiveTenants();
    tenants.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return res.json({ success: true, data: tenants });
  } catch (err) {
    console.error('[tenant/directory]', err);
    if (err?.code === 'UPSTREAM') return res.status(502).json({ success: false, error: 'Layanan data tenant sedang bermasalah. Coba lagi beberapa saat.' });
    return res.status(500).json({ success: false, error: 'Server belum bisa mengambil direktori tenant. Coba lagi sebentar.' });
  }
});

// ═══════════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════════

// ─── GET /list ─────────────────────────────────────────────────────
router.get('/list', requireRole(LIST_READ_ROLES_WITH_DEMO), async (req, res, next) => {
  const eventId = String(req.query?.event_id || '').trim();
  const { user } = req.auth;
  const role = user?.role;

  try {
    const where = [];
    const params = [];
    if (eventId) {
      params.push(eventId);
      where.push(`event_id = $${params.length}`);
    }
    // EO/tenant: hanya row milik sendiri. TR: hanya final (bukan draft).
    // eo_tenant juga hanya boleh melihat event yang ditugaskan padanya
    // (assigned_events) — menyembunyikan pilihan event di UI tidak cukup.
    if (isScopedTenant(role)) {
      params.push(user.id);
      where.push(`tenant_user_id = $${params.length}`);
      if (role === 'eo_tenant') {
        const assigned = Array.isArray(user.assigned_events) ? user.assigned_events : [];
        const idx = params.length;
        where.push(assigned.length === 0
          ? 'FALSE'
          : `event_id IN (${assigned.map((_, i) => `$${idx + i + 1}`).join(', ')})`);
        params.push(...assigned);
      }
    } else if (role === 'tenant_relation') {
      where.push(`status IN ('submitted', 'reviewed')`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const { rows } = await db.query(
      `SELECT * FROM tenant_event_surveys ${whereSql} ORDER BY created_at DESC`,
      params,
    );
    return res.json({ success: true, data: mapRowsForRole(rows, role) });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /get ──────────────────────────────────────────────────────
router.get('/get', requireRole(LIST_READ_ROLES_WITH_DEMO), async (req, res, next) => {
  const id = String(req.query?.id || '').trim();
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });

  const { user } = req.auth;
  const role = user?.role;
  try {
    const { rows } = await db.query('SELECT * FROM tenant_event_surveys WHERE id = $1 LIMIT 1', [id]);
    const row = rows[0] || null;
    if (!row) return res.status(404).json({ success: false, error: 'Survey ini tidak ada atau sudah dihapus. Muat ulang daftar survey.' });
    // Demo = akun peragaan: boleh melihat baris siapa pun (read-only), dengan
    // PII disamarkan seperti tenant_relation.
    // eo_tenant: hanya survey miliknya DAN pada event yang ditugaskan padanya
    // (assigned_events) — selaras dengan /create dan /update.
    const canSeeAll = STAFF_ROLES.includes(role) || role === 'tenant_relation' || role === DEMO_ROLE;
    if (role === 'eo_tenant' && !canAccessSurveyEvent(user, row.event_id)) {
      return res.status(403).json({
        success: false,
        error: 'Event ini belum ditugaskan ke akun kamu. Minta admin untuk menambahkannya.',
      });
    }
    if (!canSeeAll && row.tenant_user_id !== user.id) {
      return res.status(403).json({ success: false, error: 'Survey ini tidak termasuk cakupan akun kamu. Minta admin atau hubungi pemilik survey.' });
    }
    if (role === 'tenant_relation' && row.status === 'draft') {
      return res.status(403).json({ success: false, error: 'Survey ini tidak termasuk cakupan akun kamu. Minta admin atau hubungi pemilik survey.' });
    }
    const masked = role === 'tenant_relation' || role === DEMO_ROLE;
    return res.json({ success: true, data: masked ? stripSurveyPii(row) : row });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /create ──────────────────────────────────────────────────
router.post('/create', requireRole([...STAFF_ROLES, 'eo_tenant']), async (req, res, next) => {
  // Staff longgar, akun EO eksternal lebih ketat (satu akun bisa dibagikan).
  const maxCreate = req.auth?.user?.role === 'eo_tenant' ? 20 : 60;
  if (!enforceRateLimit(req, res, 'tenant-survey-create', maxCreate, 60_000)) return;
  const body = req.body || {};
  const { user } = req.auth;

  const errors = validateDraftSubmission(body);
  if (errors.length > 0) return res.status(400).json({ success: false, errors });

  // `eo_tenant` hanya boleh membuat survey untuk event yang ditugaskan
  // (`users.assigned_events`). Staff bebas. Tanpa ini role EO bisa menyisipkan
  // survey ke event mana pun portal dengan mengirim event_id tebakan.
  const eventId = sanitize(body.event_id, 200);
  if (!canAccessSurveyEvent(user, eventId)) {
    return res.status(403).json({
      success: false,
      error: 'Event ini belum ditugaskan ke akun kamu. Minta admin untuk menambahkannya.',
    });
  }

  try {
    const { rows } = await db.query(
      `INSERT INTO tenant_event_surveys
        (event_id, tenant_user_id, tenant_name, tenant_organization, tenant_email, tenant_phone,
         venue_rating, management_rating, event_organization_rating, booth_facility_rating, overall_rating,
         feedback_comment, improvement_suggestion, nama_gerai, lokasi_zona, kategori,
         kenaikan_traffic, kenaikan_sales, feedback_teks, tenant_id,
         business_category, business_subcategory, sales_lift_pct, traffic_lift_pct,
         pic_name, pic_phone, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,'draft')
       RETURNING *`,
      [
        eventId,
        user.id,
        sanitize(body.tenant_name || '', 100),
        sanitize(body.tenant_organization || '', 200),
        sanitize(body.tenant_email || '', 254),
        sanitize(body.tenant_phone || '', 20),
        parseRating(body.venue_rating).value,
        parseRating(body.management_rating).value,
        parseRating(body.event_organization_rating).value,
        parseRating(body.booth_facility_rating).value,
        parseRating(body.overall_rating).value,
        sanitize(body.feedback_comment || '', 2000),
        sanitize(body.improvement_suggestion || '', 2000),
        sanitize(body.nama_gerai || '', 100),
        body.lokasi_zona || null,
        body.kategori || null,
        body.kenaikan_traffic || null,
        body.kenaikan_sales || null,
        sanitize(body.feedback_teks || '', 2000),
        sanitize(body.tenant_id || '', 100),
        // Keempat kolom ini menerima input dari client (surveysApi.ts createTenantSurvey)
        // dan bisa ditulis lewat /update, tapi INSERT di sini pernah mengabaikannya
        // sehingga draft staff/eo_tenant diam-diam kehilangan isian dan tetap balas 201.
        businessCategory(body.business_category),
        businessSubcategory(body.business_subcategory),
        liftPct(body.sales_lift_pct),
        liftPct(body.traffic_lift_pct),
        sanitize(body.pic_name || '', 100),
        sanitize(body.pic_phone || '', 20),
      ],
    );
    const created = rows[0] || null;
    // Hanya NAMA kolom yang dicatat — nilai bisa memuat PII tenant.
    await logActivity(user, 'create_tenant_survey', 'tenant_survey', created?.id || null, {
      event_id: eventId,
      fields: ['tenant_name', 'tenant_organization', 'ratings', 'feedback', 'nama_gerai', 'business_category', 'lift_pct', 'pic'],
    }, req);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    const mapped = mapPgInputError(err);
    if (mapped) return res.status(mapped.status).json({ success: false, error: mapped.error });
    return next(err);
  }
});

// ─── POST /update — draft milik sendiri (staff bisa semua) ─────────
router.post('/update', requireRole([...STAFF_ROLES, 'eo_tenant']), async (req, res, next) => {
  const maxUpdate = req.auth?.user?.role === 'eo_tenant' ? 30 : 90;
  if (!enforceRateLimit(req, res, 'tenant-survey-update', maxUpdate, 60_000)) return;
  const body = req.body || {};
  const id = sanitize(body.id || '', 100);
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });

  const { user } = req.auth;
  const role = user?.role;
  try {
    // 1. Pra-baca & validasi di LUAR transaksi agar panggilan HTTP MID (timeout
    // 12 dtk) tidak pernah menahan koneksi pool DB maupun row lock FOR UPDATE.
    const { rows: preRows } = await db.query(
      'SELECT * FROM tenant_event_surveys WHERE id = $1 LIMIT 1',
      [id],
    );
    const existing = preRows[0] || null;
    if (!existing) return res.status(404).json({ success: false, error: 'Survey ini tidak ada atau sudah dihapus. Muat ulang daftar survey.' });

    const isStaff = STAFF_ROLES.includes(role);
    if (!isStaff && existing.tenant_user_id !== user.id) {
      return res.status(403).json({ success: false, error: 'Survey ini milik pengguna lain. Kamu hanya bisa mengubah survey buatanmu sendiri.' });
    }
    // Event juga harus ditugaskan ke EO ini (`users.assigned_events`). Baris
    // miliknya sendiri tidak cukup: survey lama bisa menunjuk event yang sudah
    // dicabut dari akunnya, dan update tetap akan menulis ke sana.
    if (!canAccessSurveyEvent(user, existing.event_id)) {
      return res.status(403).json({ success: false, error: 'Event survey ini belum ditugaskan ke akun kamu. Minta admin untuk menambahkannya.' });
    }
    if (!isStaff && existing.status !== 'draft') {
      return res.status(400).json({ success: false, error: 'Hanya survey berstatus draft yang bisa diperbarui.' });
    }
    if (existing.status === 'reviewed') {
      return res.status(400).json({ success: false, error: 'Tinjauan survey ini sudah final. Hanya superadmin yang dapat membuka kembali sebelum diubah.' });
    }
    if (body.status === 'draft' && existing.status !== 'draft') {
      return res.status(400).json({ success: false, error: 'Survey yang sudah dikirim tidak bisa dikembalikan menjadi draft.' });
    }
    if (body.status !== undefined && !['draft', 'submitted'].includes(body.status)) {
      return res.status(400).json({ success: false, error: 'Status survey tidak valid.' });
    }
    const draftErrors = validateDraftSubmission({ ...body, event_id: existing.event_id });
    if (draftErrors.length) return res.status(400).json({ success: false, errors: draftErrors });

    // Whitelist kolom yang boleh di-update.
    const textFields = [
      'tenant_name', 'tenant_organization', 'tenant_email', 'tenant_phone',
      'feedback_comment', 'improvement_suggestion', 'pic_name', 'pic_phone',
      'nama_gerai', 'lokasi_zona', 'kategori', 'kenaikan_traffic', 'kenaikan_sales',
      'feedback_teks', 'tenant_id', 'business_category', 'business_subcategory',
    ];
    // Rating & persentase lewat helper ber-CHECK yang sama dengan /create —
    // nilai di luar rentang ditolak 400 di sini, bukan sampai Postgres.
    const ratingValues = new Map();
    for (const f of RATING_FIELDS) {
      if (body[f] === undefined) continue;
      const parsed = parseRating(body[f]);
      if (!parsed.ok) {
        return res.status(400).json({ success: false, error: `${LABELS[f] ?? f} harus angka 1 sampai 5.` });
      }
      ratingValues.set(f, parsed.value);
    }
    for (const f of ['sales_lift_pct', 'traffic_lift_pct']) {
      if (body[f] === undefined) continue;
      const bounded = liftPct(body[f]);
      const raw = body[f] === '' ? null : Number(body[f]);
      if (body[f] !== '' && body[f] !== null && body[f] !== undefined && (!Number.isFinite(raw) || bounded === null)) {
        return res.status(400).json({ success: false, error: `${LABELS[f] ?? f} harus angka antara -100 dan 1000.` });
      }
      ratingValues.set(f, bounded);
    }
    const sets = [];
    const values = [];
    const merged = { ...existing };

    for (const [f, v] of ratingValues) {
      values.push(v);
      merged[f] = v;
      sets.push(`${f} = $${values.length}`);
    }
    for (const f of textFields) {
      if (body[f] !== undefined) {
        // Enum Postgres & CHECK panjang subkategori: normalkan seperti /create
        // agar nilai kosong/asing tidak memicu 22P02/23514.
        const val = f === 'business_category'
          ? businessCategory(body[f])
          : f === 'business_subcategory'
            ? businessSubcategory(body[f])
            : body[f] === null ? null : sanitize(String(body[f]) || '', 3000);
        values.push(val);
        merged[f] = val;
        sets.push(`${f} = $${values.length}`);
      }
    }
    if (body.status === 'draft' || (body.status === 'submitted' && existing.status === 'draft')) {
      values.push(body.status);
      sets.push(`status = $${values.length}`);
      if (body.status === 'submitted') {
        values.push(new Date().toISOString());
        sets.push(`submitted_at = $${values.length}`);
      }
    }
    if (sets.length === 0) return res.status(400).json({ success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' });

    const finalCheckNeeded = body.status === 'submitted' || existing.status === 'submitted';
    if (finalCheckNeeded) {
      const completionErrors = validateSurveyCompletion(merged);
      if (completionErrors.length) return res.status(400).json({ success: false, errors: completionErrors });
    }

    // 2. Verifikasi tenant aktif MID di LUAR transaksi DB — hanya saat finalisasi
    // draft→submitted atau saat `tenant_id` benar-benar diubah pada baris submitted.
    // Edit koreksi catatan/typo pada data historis tanpa mengubah tenant_id tetap
    // diizinkan walau tenant sudah keluar dari MID.
    const transitioningToSubmitted = existing.status === 'draft' && body.status === 'submitted';
    const changingTenantOnSubmitted = existing.status === 'submitted'
      && body.tenant_id !== undefined
      && String(merged.tenant_id || '') !== String(existing.tenant_id || '');
    if ((transitioningToSubmitted || changingTenantOnSubmitted) && hasV3Shape(merged)) {
      await assertActiveMidTenant(merged.tenant_id);
    }

    // 3. Transaksi singkat + row lock FOR UPDATE untuk mencegah race kondisi status/duplikat.
    const outcome = await db.withTransaction(async (client) => {
      const { rows: lockedRows } = await client.query(
        'SELECT id, event_id, tenant_user_id, device_fingerprint, status, tenant_id FROM tenant_event_surveys WHERE id = $1 LIMIT 1 FOR UPDATE',
        [id],
      );
      const locked = lockedRows[0] || null;
      if (!locked) return { status: 404, body: { success: false, error: 'Survey ini tidak ada atau sudah dihapus. Muat ulang daftar survey.' } };
      if (locked.status === 'reviewed') {
        return { status: 400, body: { success: false, error: 'Tinjauan survey ini sudah final. Hanya superadmin yang dapat membuka kembali sebelum diubah.' } };
      }
      if (locked.status !== existing.status || String(locked.tenant_id || '') !== String(existing.tenant_id || '')) {
        return { status: 409, body: { success: false, error: 'Status atau data survey berubah bersamaan. Muat ulang daftar survey lalu coba lagi.' } };
      }

      if (finalCheckNeeded) {
        const identity = locked.tenant_user_id ?? locked.device_fingerprint;
        if (identity) {
          await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`tenant-survey:${locked.event_id}:${identity}`]);
        }
        const { rows: duplicates } = await client.query(
          `SELECT id FROM tenant_event_surveys WHERE event_id = $1
           AND (
             tenant_user_id = $2
             OR ($2 IS NULL AND tenant_user_id IS NULL AND device_fingerprint <> '' AND device_fingerprint = $3)
           )
           AND status IN ('submitted','reviewed') AND id <> $4 LIMIT 1`,
          [locked.event_id, locked.tenant_user_id, locked.device_fingerprint || '', id],
        );
        if (duplicates[0]) return { status: 409, body: { success: false, error: 'Survey untuk event ini sudah dikirim sebelumnya. Buka daftar survey untuk melihat isinya.' } };
      }

      const updateValues = [...values, id];
      const { rows: updated } = await client.query(
        `UPDATE tenant_event_surveys SET ${sets.join(', ')} WHERE id = $${updateValues.length} RETURNING *`,
        updateValues,
      );
      return { status: 200, body: { success: true, data: updated[0] || null }, fields: sets.map(set => set.split(' = ')[0]) };
    });
    if (outcome.fields) await logActivity(user, 'update_tenant_survey', 'tenant_survey', id, { fields: outcome.fields }, req);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    if (err?.code === 'MID_VALIDATION') return res.status(err.status).json({ success: false, error: err.message });
    if (String(err?.code) === '23505') {
      return res.status(409).json({ success: false, error: 'Survey untuk event ini sudah terkirim sebelumnya. Buka daftar survey untuk melihat isinya.' });
    }
    const mapped = mapPgInputError(err);
    if (mapped) return res.status(mapped.status).json({ success: false, error: mapped.error });
    return next(err);
  }
});

// ─── POST /submit (auth, submit draft milik sendiri) — DIHAPUS ──────
// Dead code: route POST /submit public (line 327) match lebih dulu di
// Express; FE submit draft via /tenant/update (updateTenantSurvey) —
// duplikat ini tak terjangkau. Dihapus saat audit 2026-09-09.

// ─── POST /review — staff ──────────────────────────────────────────
router.post('/review', requireRole(STAFF_ROLES), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-survey-review', 30, 60_000)) return;
  const body = req.body || {};
  const id = sanitize(body.id || '', 100);
  const reviewNotes = sanitize(body.review_notes || '', 2000);
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });

  try {
    const outcome = await db.withTransaction(async (client) => {
      const { rows: existing } = await client.query('SELECT status FROM tenant_event_surveys WHERE id = $1 FOR UPDATE', [id]);
      if (!existing[0]) return { status: 404, body: { success: false, error: 'Survey ini tidak ada atau sudah dihapus. Muat ulang daftar survey.' } };
      if (existing[0].status === 'draft') return { status: 400, body: { success: false, error: 'Survey masih draf; kirim dulu sebelum ditinjau.' } };
      if (existing[0].status === 'reviewed') {
        return { status: 400, body: { success: false, error: 'Tinjauan survey ini sudah final. Hanya superadmin yang dapat membuka kembali sebelum ditinjau ulang.' } };
      }
      const { rows } = await client.query(
        `UPDATE tenant_event_surveys
         SET status = 'reviewed', reviewed_by = $1, reviewed_at = $2, review_notes = $3
         WHERE id = $4
         RETURNING *`,
        [req.auth.user.id, new Date().toISOString(), reviewNotes, id],
      );
      return { status: 200, body: { success: true, data: rows[0] } };
    });
    if (outcome.status === 200) await logActivity(req.auth.user, 'review_tenant_survey', 'tenant_survey', id, { status: 'reviewed' }, req);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    return next(err);
  }
});

router.post('/reopen', requireRole(['superadmin']), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-survey-reopen', 30, 60_000)) return;
  const id = sanitize(req.body?.id || '', 100);
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });
  try {
    const outcome = await db.withTransaction(async (client) => {
      const { rows: lockedRows } = await client.query(
        'SELECT id, event_id, tenant_user_id, device_fingerprint, status FROM tenant_event_surveys WHERE id = $1 LIMIT 1 FOR UPDATE',
        [id],
      );
      const locked = lockedRows[0] || null;
      if (!locked || locked.status !== 'reviewed') {
        return { status: 400, body: { success: false, error: 'Hanya survey berstatus Ditinjau yang dapat dibuka kembali.' } };
      }
      const identity = locked.tenant_user_id ?? locked.device_fingerprint;
      if (identity) {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`tenant-survey:${locked.event_id}:${identity}`]);
      }
      const { rows: duplicates } = await client.query(
        `SELECT id FROM tenant_event_surveys WHERE event_id = $1
         AND (
           tenant_user_id = $2
           OR ($2 IS NULL AND tenant_user_id IS NULL AND device_fingerprint <> '' AND device_fingerprint = $3)
         )
         AND status IN ('submitted','reviewed') AND id <> $4 LIMIT 1`,
        [locked.event_id, locked.tenant_user_id, locked.device_fingerprint || '', id],
      );
      if (duplicates[0]) {
        return { status: 409, body: { success: false, error: 'Survey lain untuk event ini sudah terkirim. Periksa daftar survey sebelum membuka kembali.' } };
      }
      const { rows } = await client.query(
        `UPDATE tenant_event_surveys SET status = 'submitted', reviewed_by = NULL, reviewed_at = NULL
         WHERE id = $1 AND status = 'reviewed' RETURNING *`,
        [id],
      );
      if (!rows[0]) return { status: 400, body: { success: false, error: 'Hanya survey berstatus Ditinjau yang dapat dibuka kembali.' } };
      return { status: 200, body: { success: true, data: rows[0] } };
    });
    if (outcome.status === 200) await logActivity(req.auth.user, 'reopen_tenant_survey', 'tenant_survey', id, { status: 'submitted' }, req);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    if (String(err?.code) === '23505') return res.status(409).json({ success: false, error: 'Survey lain untuk event ini sudah terkirim. Periksa daftar survey sebelum membuka kembali.' });
    return next(err);
  }
});

// ─── POST /delete — staff hard-delete ──────────────────────────────
router.post('/delete', requireRole(STAFF_ROLES), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-survey-delete', 30, 60_000)) return;
  const body = req.body || {};
  const id = sanitize(body.id || '', 100);
  if (!id) return res.status(400).json({ success: false, error: 'Data belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });

  try {
    const outcome = await db.withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT id, status FROM tenant_event_surveys WHERE id = $1 LIMIT 1 FOR UPDATE',
        [id],
      );
      if (!rows[0]) return { status: 404, body: { success: false, error: 'Survey ini tidak ada atau sudah dihapus. Muat ulang daftar survey.' } };
      if (rows[0].status === 'reviewed') {
        return { status: 400, body: { success: false, error: 'Tinjauan survey ini sudah final. Hanya superadmin yang dapat membuka kembali sebelum dihapus.' } };
      }
      await client.query('DELETE FROM tenant_event_surveys WHERE id = $1', [id]);
      return { status: 200, body: { success: true, id } };
    });
    if (outcome.status === 200) logActivity(req.auth.user, 'delete_tenant_survey', 'tenant_survey', id, null, req);
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    return next(err);
  }
});

// ─── GET /analytics — group tenant/event/month ─────────────────────
router.get('/analytics', requireRole(ANALYTICS_READ_ROLES_WITH_DEMO), async (req, res, next) => {
  const group = String(req.query?.group || 'tenant').trim();
  const eventId = String(req.query?.event_id || '').trim() || null;
  const allowedGroups = new Set(['tenant', 'event', 'month']);
  const groupBy = allowedGroups.has(group) ? group : 'tenant';

  // Gate di atas sudah membatasi ke ANALYTICS_READ_ROLES_WITH_DEMO — himpunan
  // yang sama dengan yang dulu dipakai `isAdminScope`. Karena itu cabang
  // "hanya row tenant sendiri" tidak pernah tercapai; seluruh pemanggil memakai
  // cakupan penuh (filter event opsional).
  try {
    const where = [`status IN ('submitted', 'reviewed')`];
    const params = [];
    if (eventId) {
      params.push(eventId);
      where.push(`event_id = $${params.length}`);
    }
    const whereSql = where.join(' AND ');

    let select;
    let groupClause;
    let order;
    let limitClause = '';
    if (groupBy === 'month') {
      select = `
        to_char(DATE_TRUNC('month', COALESCE(submitted_at, created_at)), 'YYYY-MM') AS period,
        COUNT(*)::int AS total_submissions,
        COUNT(*) FILTER (WHERE venue_rating IS NOT NULL)::int AS v2_count,
        COUNT(*) FILTER (WHERE venue_rating IS NULL AND nama_gerai IS NOT NULL)::int AS v3_count,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY period`;
      order = `ORDER BY period DESC`;
      limitClause = ` LIMIT 12`;
    } else if (groupBy === 'event') {
      select = `
        event_id,
        COUNT(*)::int AS total_surveys,
        COUNT(*) FILTER (WHERE status IN ('submitted', 'reviewed'))::int AS submitted_surveys,
        COUNT(DISTINCT nama_gerai) FILTER (WHERE nama_gerai IS NOT NULL AND nama_gerai <> '')::int AS unique_tenants,
        COUNT(DISTINCT kategori) FILTER (WHERE kategori IS NOT NULL AND kategori <> '')::int AS unique_categories,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        MAX(created_at) AS last_survey_at,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY event_id`;
      order = `ORDER BY submitted_surveys DESC`;
    } else {
      select = `
        tenant_user_id,
        tenant_organization,
        COUNT(*)::int AS total_surveys,
        COUNT(*) FILTER (WHERE status IN ('submitted', 'reviewed'))::int AS submitted_surveys,
        ROUND(AVG(venue_rating) FILTER (WHERE venue_rating IS NOT NULL), 2)::float8 AS avg_venue_rating,
        ROUND(AVG(management_rating) FILTER (WHERE management_rating IS NOT NULL), 2)::float8 AS avg_management_rating,
        ROUND(AVG(event_organization_rating) FILTER (WHERE event_organization_rating IS NOT NULL), 2)::float8 AS avg_event_organization_rating,
        ROUND(AVG(booth_facility_rating) FILTER (WHERE booth_facility_rating IS NOT NULL), 2)::float8 AS avg_booth_facility_rating,
        ROUND(AVG(overall_rating) FILTER (WHERE overall_rating IS NOT NULL), 2)::float8 AS avg_overall_rating,
        MAX(created_at) AS last_survey_at,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Signifikan')::int AS traffic_signifikan,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Sedikit Naik')::int AS traffic_sedikit_naik,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Tidak Ada')::int AS traffic_tidak_ada,
        COUNT(*) FILTER (WHERE kenaikan_traffic = 'Menurun')::int AS traffic_menurun,
        COUNT(*) FILTER (WHERE kenaikan_sales = 'Tidak ada kenaikan / Sama saja')::int AS sales_no_change,
        COUNT(*) FILTER (WHERE kenaikan_sales = '< 10%')::int AS sales_lt_10,
        COUNT(*) FILTER (WHERE kenaikan_sales = '10% - 30%')::int AS sales_10_30,
        COUNT(*) FILTER (WHERE kenaikan_sales = '30% - 50%')::int AS sales_30_50,
        COUNT(*) FILTER (WHERE kenaikan_sales = '> 50%')::int AS sales_gt_50`;
      groupClause = `GROUP BY tenant_user_id, tenant_organization`;
      order = `ORDER BY submitted_surveys DESC`;
    }

    const { rows } = await db.query(
      `SELECT ${select} FROM tenant_event_surveys WHERE ${whereSql} ${groupClause} ${order}${limitClause}`,
      params,
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /summary — ringkasan per-event (tenant + visitor) ─────────
router.get('/summary', requireRole(ANALYTICS_READ_ROLES_WITH_DEMO), async (req, res, next) => {
  const eventId = String(req.query?.event_id || '').trim();
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });

  // Selaras dengan /list & /get: tenant_relation tidak boleh membaca baris
  // draft (survey belum dikirim). Staff/demo tetap melihat seluruh baris.
  const statusFilter = req.auth?.user?.role === 'tenant_relation'
    ? " AND tes.status IN ('submitted', 'reviewed')"
    : '';

  try {
    const { rows } = await db.query(
      `SELECT
         tes.event_id,
         tes.tenant_name,
         tes.tenant_organization,
         tes.status AS tenant_survey_status,
         tes.venue_rating,
         tes.management_rating,
         tes.event_organization_rating,
         tes.booth_facility_rating,
         tes.overall_rating,
         tes.nama_gerai,
         tes.lokasi_zona,
         tes.kategori,
         tes.kenaikan_traffic,
         tes.kenaikan_sales,
         tes.feedback_teks,
         tes.feedback_comment,
         tes.improvement_suggestion,
         tes.created_at AS tenant_survey_created_at,
         COALESCE(sr.total_visitor_responses, 0)::int AS total_visitor_responses,
         sr.visitor_mall_overall,
         sr.visitor_eo_overall
       FROM tenant_event_surveys tes
       LEFT JOIN LATERAL (
         SELECT
           COUNT(*)::int AS total_visitor_responses,
           ROUND(AVG((mall_cleanliness + mall_staff_service + mall_coordination + mall_security)::numeric / 4), 1)::float8 AS visitor_mall_overall,
           ROUND(AVG(
             (COALESCE(eo_event_quality, 0) + COALESCE(eo_organization, 0) +
              COALESCE(eo_committee_service, 0) + COALESCE(eo_promotion_accuracy, 0) +
              COALESCE(eo_recommendation, 0))::numeric / 5
           ) FILTER (WHERE survey_type = 'public'), 1)::float8 AS visitor_eo_overall
         FROM survey_responses
         WHERE survey_responses.event_id = tes.event_id
       ) sr ON true
       WHERE tes.event_id = $1${statusFilter}
       ORDER BY tes.created_at DESC
       LIMIT 1`,
      [eventId],
    );
    return res.json({
      success: true,
      data: rows[0] || { event_id: eventId, tenant_survey_status: 'none' },
    });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /roster — roster tenant penuh untuk TR/staff (tanpa PIC) ──
router.get('/roster', requireRole(ANALYTICS_READ_ROLES_WITH_DEMO), async (_req, res, next) => {
  if (!enforceRateLimit(_req, res, 'tenant-roster', 12, 60_000)) return;
  if (!midConfigured()) return res.status(500).json({ success: false, error: 'Layanan data tenant belum terhubung. Coba lagi beberapa saat atau hubungi admin.' });
  try {
    const tenants = await fetchMidActiveTenants();
    tenants.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return res.json({ success: true, data: tenants });
  } catch (err) {
    console.error('[tenant/roster]', err);
    if (err?.code === 'UPSTREAM') return res.status(502).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
    return res.status(500).json({ success: false, error: 'Server belum bisa mengambil daftar tenant. Coba lagi sebentar.' });
  }
});

// ─── GET /config — staff + EO ─────────────────────────────────────
router.get('/config', requireRole([...LIST_READ_ROLES_WITH_DEMO, 'eo_tenant']), async (req, res, next) => {
  const eventId = sanitize(req.query?.event_id || '', 200);
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });
  // Sama dengan /create dan /update: EO hanya event di `users.assigned_events`.
  // Tanpa ini EO bisa membaca config event mana pun (hanya boolean is_active,
  // tapi garis pertahanannya harus satu pola).
  if (req.auth?.user?.role === 'eo_tenant' && !canAccessSurveyEvent(req.auth.user, eventId)) {
    return res.status(403).json({ success: false, error: 'Event survey ini belum ditugaskan ke akun kamu. Minta admin untuk menambahkannya.' });
  }

  try {
    const { rows } = await db.query('SELECT * FROM tenant_survey_config WHERE event_id = $1 LIMIT 1', [eventId]);
    return res.json({
      success: true,
      data: rows[0] || {
        event_id: eventId,
        is_active: false,
        activated_at: null,
        deactivated_at: null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /config-set — staff ─────────────────────────────────────
router.post('/config-set', requireRole(STAFF_ROLES), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-survey-config', 30, 60_000)) return;
  const body = req.body || {};
  const eventId = sanitize(body.event_id || '', 200);
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });

  const now = new Date().toISOString();
  const isActive = !!body.is_active;

  try {
    const { rows } = await db.query(
      `INSERT INTO tenant_survey_config (event_id, is_active, activated_at, deactivated_at, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (event_id) DO UPDATE SET
         is_active = EXCLUDED.is_active,
         activated_at = EXCLUDED.activated_at,
         deactivated_at = EXCLUDED.deactivated_at,
         updated_at = EXCLUDED.updated_at
       RETURNING *`,
      [eventId, isActive, isActive ? now : null, !isActive ? now : null, now],
    );
    logActivity(req.auth.user, 'set_tenant_survey_config', 'tenant_survey_config', eventId, { is_active: isActive }, req);
    return res.json({ success: true, data: rows[0] || null });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /export — staff saja (CSV dengan PIC mentah) ─────────────
// CSV ini memuat PIC + telepon apa adanya dan tidak bisa disamarkan setelah
// diunduh, jadi demo ditutup. tenant_relation memakai alur PDF di klien,
// bukan endpoint ini.
router.get('/export', requireRole(TENANT_EXPORT_ROLES), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'tenant-export', 30, 15 * 60 * 1000)) return;
  const eventId = String(req.query?.event_id || '').trim();
  if (!eventId) return res.status(400).json({ success: false, error: 'Event survey belum terpilih. Buka ulang halaman dari dashboard.' });

  try {
    const { rows } = await db.query(
      `SELECT * FROM tenant_event_surveys
       WHERE event_id = $1 AND status IN ('submitted', 'reviewed')
       ORDER BY created_at ASC
       LIMIT 5000`,
      [eventId],
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Belum ada respons survey untuk event ini. Unduhan akan tersedia setelah ada yang mengisi.' });
    }

    const headers = [
      'ID', 'Nama Tenant', 'Lokasi', 'Kategori', 'Traffic', 'Sales', 'Feedback',
      'PIC Name', 'PIC Phone', 'Venue', 'Manajemen', 'Organisasi', 'Fasilitas', 'Overall',
      'Feedback V2', 'Saran', 'Status', 'Tanggal',
    ];
    const csvRows = [headers.join(',')];
    for (const r of rows) {
      csvRows.push([
        r.id,
        csvEscape(r.nama_gerai || r.tenant_name || ''),
        csvEscape(r.lokasi_zona || ''),
        csvEscape(r.kategori || ''),
        csvEscape(r.kenaikan_traffic || ''),
        csvEscape(r.kenaikan_sales || ''),
        csvEscape(r.feedback_teks || ''),
        csvEscape(r.pic_name || ''),
        csvEscape(r.pic_phone || ''),
        r.venue_rating ?? '', r.management_rating ?? '', r.event_organization_rating ?? '',
        r.booth_facility_rating ?? '', r.overall_rating ?? '',
        csvEscape(r.feedback_comment || ''),
        csvEscape(r.improvement_suggestion || ''),
        r.status,
        r.created_at,
      ].join(','));
    }

    const csv = csvRows.join('\n');
    const safeEventSlug = String(eventId || 'all').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    const filename = `tenant-survey-${safeEventSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(`\uFEFF${csv}`);
  } catch (err) {
    return next(err);
  }
});

export default router;