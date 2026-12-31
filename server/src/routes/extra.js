/**
 * Routes ekstra — mont di /api/v1.
 *
 * Menggabungkan endpoint api/*.js legacy yang belum dipindahkan ke router
 * public/admin/tenant/survey:
 *
 *   POST /registrations        publik — community registration (10 / 15 mnt, CORS *)
 *   POST /registrations/attachment publik — presign lampiran (folder registrations/, 10 / 15 mnt)
 *   GET  /directory            publik — direktori organisasi approved (60 / mnt, cache header)
 *   GET  /sponsor/events       publik — event upcoming + proposal (60 / mnt, tanpa PII)
 *   POST /sponsor-leads        publik — minat support (zod, 10 / 15 mnt)
 *   GET  /users                superadmin — daftar user
 *   POST /users-invite         superadmin — undang user (tanpa email infra: buat user is_active=false)
 *   POST /users-create         superadmin — buat user manual (bcrypt password_hash)
 *   POST /users-update         superadmin — update role/status/profil
 *   POST /users-delete         superadmin — nonaktifkan (soft delete)
 *   GET  /activity-log         staff — log aktivitas (paginated + filter)
 *   GET  /instagram            publik — cache Instagram dari site_settings
 *   POST /instagram-sync       staff — sync via Apify + simpan cache site_settings
 *   GET  /event-og?id=         crawler — inject meta OG ke <head> (fail-open)
 *
 * Envelope: GET publik/staff → { success: true, data: ... }; POST flat
 * { success, ... }. Server mengembalikan row mentah snake_case; mapper
 * client pemilik konversi camelCase.
 */
import { Router } from 'express';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PutObjectCommand } from '@aws-sdk/client-s3';

import { db } from '../db.js';
import { toTextArray } from '../lib/pgValues.js';
import { requireRole, logActivity, STAFF_ROLES, DEMO_ROLE, DEMO_READ_ROLES, maskEmail, maskName, maskPiiDeep } from '../auth.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { jakartaToday, notStartedOn } from '../lib/eventWindow.js';
import {
  createPresignedUpload,
  headR2File,
  MAX_PROPOSAL_BYTES,
  r2Ready,
  verifyMimeMagicBytes,
  R2_PUBLIC_URL,
} from '../r2.js';
// Namespace terpisah untuk dua export yang tidak ada di mock test lama
// (r2Client/R2_BUCKET) — import bernama akan error pada modul tiruan.
import * as r2 from '../r2.js';

const router = Router();

// ─── Regex bersama (port api/community-registration.js + api/sponsor-lead.js) ──
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const PHONE_REGEX = /^(\+62|62|0)8[0-9]{8,12}$/;
const INSTAGRAM_REGEX = /^(@?[\w.]{1,30}|https?:\/\/(www\.)?instagram\.com\/[\w.]{1,30}\/?|[\w.]{1,30})$/;

function sanitizeString(value, maxLength) {
  if (typeof value !== 'string') return '';
  let sanitized = value.replace(/\0/g, '');
  sanitized = sanitized.trim();
  if (maxLength && sanitized.length > maxLength) sanitized = sanitized.slice(0, maxLength);
  return sanitized;
}

// ═══════════════════════════════════════════════════════════════════
// COMMUNITY REGISTRATION (POST /registrations) + DIRECTORY (GET /directory)
// ═══════════════════════════════════════════════════════════════════

const VALID_ORG_TYPES = ['community', 'school', 'company', 'eo', 'campus', 'government', 'ngo', 'other'];

function validateOrgType(value) {
  if (!value || typeof value !== 'string') return { valid: false, error: 'Pilih dulu tipe organisasinya di bagian atas form.' };
  const sanitized = sanitizeString(value, 50);
  if (!VALID_ORG_TYPES.includes(sanitized)) {
    return { valid: false, error: `Pilih tipe organisasi dari daftar: ${VALID_ORG_TYPES.join(', ')}.` };
  }
  return { valid: true, value: sanitized };
}

function validateOrgName(value) {
  if (!value || typeof value !== 'string') return { valid: false, error: 'Nama organisasi belum diisi. Tulis namanya.' };
  const sanitized = sanitizeString(value, 200);
  if (sanitized.length < 3) return { valid: false, error: 'Nama organisasi terlalu pendek, minimal 3 huruf.' };
  if (sanitized.length > 200) return { valid: false, error: 'Nama organisasi terlalu panjang, maksimal 200 huruf.' };
  return { valid: true, value: sanitized };
}

function validatePic(value) {
  if (!value || typeof value !== 'string') return { valid: false, error: 'Nama penanggung jawab belum diisi. Tulis namanya.' };
  const sanitized = sanitizeString(value, 100);
  if (sanitized.length < 3) return { valid: false, error: 'Nama penanggung jawab terlalu pendek, minimal 3 huruf.' };
  if (sanitized.length > 100) return { valid: false, error: 'Nama penanggung jawab terlalu panjang, maksimal 100 huruf.' };
  return { valid: true, value: sanitized };
}

function validatePhone(value) {
  if (!value || typeof value !== 'string') return { valid: false, error: 'Nomor telepon belum diisi. Isi nomor WhatsApp yang aktif.' };
  // DB `chk_phone_length` menghitung panjang literal kolom (10..15). Tanda '+'
  // ikut terhitung, jadi `+628...` 16 karakter akan ditolak 23514. Buang '+'
  // lebih dulu; format 62... tetap diterima dan disimpan konsisten.
  const normalized = value.trim().replace(/[\s-]/g, '').replace(/^\+/, '');
  if (!/^[0-9]+$/.test(normalized)) {
    return { valid: false, error: 'Nomor telepon hanya boleh berisi angka, tanda +, spasi, atau tanda -.' };
  }
  if (!PHONE_REGEX.test(normalized)) {
    return { valid: false, error: 'Nomor telepon belum sesuai format. Gunakan 08xxx, +628xxx, atau 628xxx dengan 10-15 digit angka.' };
  }
  if (normalized.length > 15) {
    return { valid: false, error: 'Nomor telepon terlalu panjang, maksimal 15 digit angka.' };
  }
  return { valid: true, value: normalized };
}

/** `community_name` NOT NULL dengan CHECK length(trim) >= 3 — kosong ditolak sebelum 23514. */
function validateCommunityName(value) {
  if (!value || typeof value !== 'string' || sanitizeString(value, 200).length < 3) {
    return { valid: false, error: 'Nama komunitas belum diisi. Tulis nama komunitas minimal 3 huruf.' };
  }
  return { valid: true, value: sanitizeString(value, 200) };
}

function validateEmail(value) {
  if (!value || value === '') return { valid: true, value: '' };
  if (typeof value !== 'string') return { valid: false, error: 'Email belum sesuai format. Contoh yang benar: nama@email.com.' };
  const sanitized = sanitizeString(value, 254);
  if (sanitized.length < 5) return { valid: false, error: 'Email terlalu pendek, minimal 5 huruf.' };
  if (!EMAIL_REGEX.test(sanitized)) return { valid: false, error: 'Email belum sesuai format. Contoh yang benar: nama@email.com.' };
  // Disimpan lowercase; kunci unik registrations memakai lower(trim(email)).
  return { valid: true, value: sanitized.toLowerCase() };
}

function validateInstagram(value) {
  if (!value || value === '') return { valid: true, value: '' };
  if (typeof value !== 'string') return { valid: false, error: 'Isian Instagram belum sesuai format. Isi @username atau tautan profil Instagram.' };
  const sanitized = sanitizeString(value, 100);
  if (sanitized.length < 3) return { valid: false, error: 'Username Instagram terlalu pendek, minimal 3 huruf.' };
  if (sanitized.length > 100) return { valid: false, error: 'Isian Instagram terlalu panjang, maksimal 100 huruf.' };
  if (sanitized.includes('http') && !sanitized.includes('instagram.com')) {
    return { valid: false, error: 'Tautan yang dikirim bukan Instagram. Isi tautan dari instagram.com atau tulis @username-nya.' };
  }
  if (!INSTAGRAM_REGEX.test(sanitized)) {
    return { valid: false, error: 'Isian Instagram belum sesuai format. Isi @username, username biasa, atau tautan profil Instagram.' };
  }
  return { valid: true, value: sanitized };
}

function validateOptionalText(value, maxLen, label) {
  if (!value || value === '') return { valid: true, value: '' };
  if (typeof value !== 'string') return { valid: false, error: `Isian ${label} tidak bisa dibaca. Periksa kembali penulisannya.` };
  return { valid: true, value: sanitizeString(value, maxLen) };
}


function validatePreferredAreaId(value) {
  if (value === undefined || value === null) return { valid: true, value: null };
  if (typeof value !== 'string') {
    return { valid: false, error: 'Pilihan area tidak valid. Pilih area yang tersedia.' };
  }
  const sanitized = value.trim();
  if (!sanitized) return { valid: true, value: null };
  if (sanitized.length > 100 || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(sanitized)) {
    return { valid: false, error: 'Pilihan area tidak valid. Pilih area yang tersedia.' };
  }
  return { valid: true, value: sanitized };
}

const REGISTRATION_SUPPORT_NEEDS = new Set(['promotion', 'tenant_collaboration', 'sponsor_connection']);

function validateRegistrationSupportNeeds(value) {
  if (value === undefined) return { valid: true, value: [] };
  if (!Array.isArray(value) || value.length > 3
    || value.some((need) => typeof need !== 'string' || !REGISTRATION_SUPPORT_NEEDS.has(need))
    || new Set(value).size !== value.length) {
    return { valid: false, error: 'Pilih maksimal tiga kebutuhan dukungan yang tersedia.' };
  }
  return { valid: true, value };
}

// ─── Lampiran pendaftaran komunitas (folder R2 `registrations/`) ─────
// Presign publik terbatas, pola sama dengan /tenant-event-proposals/attachment:
// folder dipaksa, tipe dibatasi, dan isi file diverifikasi ulang saat submit.
const REGISTRATION_ATTACHMENT_FOLDER = 'registrations/';

/** Lampiran pendaftaran: dokumen (PDF/Word) atau materi gambar (PNG/JPEG). */
const REGISTRATION_ATTACHMENT_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
]);

const MIME_BY_EXTENSION = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

/**
 * Tebak MIME dari ekstensi nama file — HANYA fallback bila klien tidak
 * mengirim `proposal_mime_type`. Ekstensi bisa dipalsukan, jadi tipe hasil
 * tebakan tetap harus lolos verifikasi magic bytes.
 */
function mimeFromFileName(name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  return MIME_BY_EXTENSION[ext] || '';
}

/** Verifikasi lampiran terunggah: origin/folder, MIME, ukuran, lalu magic bytes. */
async function verifyRegistrationAttachment(url, mimeType) {
  const prefix = `${R2_PUBLIC_URL}/`;
  const key = String(url || '').slice(prefix.length);
  if (!R2_PUBLIC_URL || !String(url || '').startsWith(prefix)) {
    return { ok: false, error: 'Lampiran tidak terbaca dari storage. Unggah ulang berkasnya lalu kirim ulang.' };
  }
  if (!key.startsWith(REGISTRATION_ATTACHMENT_FOLDER)) {
    return { ok: false, error: 'Lampiran tidak terbaca dari storage. Unggah ulang berkasnya lalu kirim ulang.' };
  }

  const ct = String(mimeType || '').toLowerCase();
  if (!REGISTRATION_ATTACHMENT_MIME.has(ct)) {
    return { ok: false, error: 'Lampiran harus berupa PDF, Word (DOC/DOCX), PNG, atau JPEG. Konversi berkasnya lalu unggah ulang.' };
  }

  const head = await headR2File(url);
  if (!head.ok) return { ok: false, error: head.error };
  if (head.contentLength > MAX_PROPOSAL_BYTES) {
    return { ok: false, error: 'Lampiran melebihi 20MB. Kompres berkasnya lalu unggah ulang.' };
  }

  const magic = await verifyMimeMagicBytes(url, ct);
  if (!magic.ok) return { ok: false, error: magic.error };

  return { ok: true, contentLength: head.contentLength };
}

// ─── POST /registrations/attachment — presign publik terbatas ────────
// Folder dipaksa `registrations/` dan tipe dibatasi, jadi route tanpa sesi ini
// tidak bisa dipakai menulis tipe/folder lain ke bucket.
router.post('/registrations/attachment', async (req, res, next) => {
  // 10 unggahan / 15 menit per IP — sejajar submit pendaftaran.
  if (!enforceRateLimit(req, res, 'registration-attachment', 10, 15 * 60 * 1000)) return;
  if (!r2Ready) {
    return res.status(503).json({ success: false, error: 'Layanan unggah sedang tidak tersedia. Coba lagi beberapa saat.' });
  }

  const body = req.body || {};
  const contentType = String(body.contentType || '').split(';')[0].trim().toLowerCase();
  if (!REGISTRATION_ATTACHMENT_MIME.has(contentType)) {
    return res.status(400).json({ success: false, error: 'Lampiran harus berupa PDF, Word (DOC/DOCX), PNG, atau JPEG. Konversi berkasnya lalu unggah ulang.' });
  }

  const originalName = sanitizeString(body.originalName || '', 255);
  if (!originalName) {
    return res.status(400).json({ success: false, error: 'Nama berkas tidak bisa dibaca. Ganti nama berkasnya (huruf/angka) lalu unggah ulang.' });
  }

  // Tanpa ukuran, `content-length` tidak ikut ditandatangani dan penyerang
  // anonim bisa mengunggah objek raksasa ke bucket. Ketiga pemanggil klien
  // sudah mengirim `size: file.size`.
  const size = Number(body.size);
  if (!Number.isInteger(size) || size < 1) {
    return res.status(400).json({ success: false, error: 'Ukuran berkas wajib dikirim agar batas 20MB bisa ditandatangani.' });
  }

  try {
    const safe = await createPresignedUpload({
      folder: REGISTRATION_ATTACHMENT_FOLDER,
      originalName,
      contentType,
      maxBytes: MAX_PROPOSAL_BYTES,
      // Ukuran yang sudah divalidasi di atas ikut ditandatangani → objek tidak
      // bisa diunggah lebih besar dari batas 20MB yang berlaku saat submit.
      contentLength: size,
    });
    if (!safe.ok) return res.status(400).json({ success: false, error: safe.error });

    return res.json({
      success: true,
      uploadUrl: safe.uploadUrl,
      publicUrl: safe.publicUrl,
      fileName: safe.key,
      contentType: safe.contentType,
    });
  } catch (err) {
    console.error('[registrations] presign error:', err?.code || err?.message);
    return next(err);
  }
});

// ─── POST /registrations — publik ──────────────────────────────────
// CORS ditangani middleware cors() global (whitelist CORS_ORIGIN +
// credentials) — JANGAN set ACAO '*' manual: fetch SPA memakai
// credentials:'include', dan ACAO '*' + Allow-Credentials ditolak browser.

router.post('/registrations', async (req, res, next) => {


  // 10 submit / 15 mnt per IP.
  if (!enforceRateLimit(req, res, 'community-registration', 10, 15 * 60 * 1000)) return;

  const body = req.body || {};
  const errors = {};

  const orgType = validateOrgType(body.organization_type);
  if (!orgType.valid) errors.organization_type = orgType.error;
  const orgName = validateOrgName(body.organization_name);
  if (!orgName.valid) errors.organization_name = orgName.error;
  const pic = validatePic(body.pic);
  if (!pic.valid) errors.pic = pic.error;
  const phone = validatePhone(body.phone);
  if (!phone.valid) errors.phone = phone.error;
  const email = validateEmail(body.email);
  if (!email.valid) errors.email = email.error;
  const instagram = validateInstagram(body.instagram);
  if (!instagram.valid) errors.instagram = instagram.error;
  const description = validateOptionalText(body.description, 1000, 'deskripsi');
  if (!description.valid) errors.description = description.error;
  const preferredDate = validateOptionalText(body.preferred_date, 100, 'tanggal preferensi');
  if (!preferredDate.valid) errors.preferred_date = preferredDate.error;
  const communityName = validateCommunityName(body.community_name || body.organization_name);
  if (!communityName.valid) errors.community_name = communityName.error;
  const communityType = validateOptionalText(body.community_type, 100, 'tipe komunitas');
  if (!communityType.valid) errors.community_type = communityType.error;

  const preferredArea = validatePreferredAreaId(body.preferred_area_id);
  if (!preferredArea.valid) errors.preferred_area_id = preferredArea.error;
  const supportNeeds = validateRegistrationSupportNeeds(body.support_needs);
  if (!supportNeeds.valid) errors.support_needs = supportNeeds.error;
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Beberapa isian belum benar. Perbaiki kolom yang ditandai lalu kirim ulang.',
      details: errors,
    });
  }

  // `type_specific_data` adalah objek bebas dari form komunitas (JSONB). Batasi
  // ukuran & kedalamannya supaya rute anonim ini tidak bisa dipakai menyimpan
  // struktur raksasa: maks 50 kunci, nilai string ≤ 1000 karakter, objek/array
  // bersarang ≤ 3 level, total ≤ 32 KB.
  const rawTypeSpecificData = (body.type_specific_data && typeof body.type_specific_data === 'object')
    ? body.type_specific_data
    : {};
  function trimTypeSpecificData(value, depth) {
    if (depth > 3) return null;
    if (typeof value === 'string') return value.slice(0, 1000);
    if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
    if (Array.isArray(value)) return value.slice(0, 50).map((v) => trimTypeSpecificData(v, depth + 1));
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value).slice(0, 50).map(([k, v]) => [String(k).slice(0, 100), trimTypeSpecificData(v, depth + 1)]),
      );
    }
    return null;
  }
  const typeSpecificData = trimTypeSpecificData(rawTypeSpecificData, 1) || {};
  if (JSON.stringify(typeSpecificData).length > 32 * 1024) {
    return res.status(400).json({
      success: false,
      error: 'Isian tambahan terlalu besar. Ringkas isian lalu kirim ulang.',
      details: { type_specific_data: 'Maksimal 32 KB.' },
    });
  }
  const proposalFileUrl = sanitizeString(body.proposal_file_url || '', 2048);
  const proposalFileName = sanitizeString(body.proposal_file_name || '', 255);
  const proposalMimeType = sanitizeString(body.proposal_mime_type || '', 150).toLowerCase();
  const proposalFileSize = Number.isFinite(Number(body.proposal_file_size))
    ? Math.max(0, Math.floor(Number(body.proposal_file_size)))
    : 0;

  try {
    // Tolak area tidak aktif/tidak dikenal sebelum verifikasi lampiran.
    if (preferredArea.value) {
      const { rows: activeAreas } = await db.query(
        'SELECT id FROM event_areas WHERE id = $1 AND is_active = TRUE LIMIT 1',
        [preferredArea.value],
      );
      if (!activeAreas.length) {
        return res.status(400).json({
          success: false,
          error: 'Area pilihan tidak ditemukan atau sudah tidak tersedia. Pilih area aktif.',
          details: { preferred_area_id: 'Area pilihan tidak ditemukan atau sudah tidak tersedia.' },
        });
      }
    }

    // Lampiran opsional, tapi bila ada harus benar-benar objek kita, ≤20MB, dan
    // isinya cocok dengan tipe yang diklaim. Tipe diutamakan dari
    // `proposal_mime_type` (dikirim frontend); ekstensi nama file hanya
    // fallback — dan hasil tebakan tetap diverifikasi magic bytes.
    let verifiedFileSize = proposalFileSize;
    if (proposalFileUrl) {
      const mimeType = proposalMimeType || mimeFromFileName(proposalFileName);
      if (!mimeType) {
        return res.status(400).json({
          success: false,
          error: 'Tipe lampiran tidak dikenali karena berkas tidak punya ekstensi. Unggah ulang berkas PDF/Word/gambar.',
          details: { proposal_file_url: 'Tipe lampiran tidak dikenali' },
        });
      }
      const verification = await verifyRegistrationAttachment(proposalFileUrl, mimeType);
      if (!verification.ok) {
        return res.status(400).json({
          success: false,
          error: verification.error,
          details: { proposal_file_url: verification.error },
        });
      }
      verifiedFileSize = verification.contentLength;
    }

    const { rows } = await db.query(
      `INSERT INTO community_registrations
        (organization_type, organization_name, pic, phone, email, instagram, description,
         preferred_date, community_name, community_type, type_specific_data,
         proposal_file_url, proposal_file_name, proposal_file_size, preferred_area_id, support_needs)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       RETURNING id`,
      [
        orgType.value,
        orgName.value,
        pic.value,
        phone.value,
        email.value || '',
        instagram.value || '',
        description.value || '',
        preferredDate.value || '',
        communityName.value || '',
        communityType.value || '',
        JSON.stringify(typeSpecificData),
        proposalFileUrl,
        proposalFileName,
        verifiedFileSize,
        preferredArea.value,
        toTextArray(supportNeeds.value),
      ],
    );
    return res.status(200).json({
      success: true,
      id: rows[0]?.id || '',
      message: 'Pendaftaran kamu sudah tersimpan. Tim kami akan menghubungi lewat WhatsApp.',
    });
  } catch (err) {
    // Jangan log objek error Postgres utuh: `detail` memuat nilai kolom
    // (email/telepon) yang dikirim klien.
    console.error('[registrations] Database error:', err?.code, err?.message);
    if (String(err?.code) === '23505') {
      return res.status(409).json({
        success: false,
        error: 'Pendaftaran dengan email, nomor telepon, dan tanggal acara yang sama sudah pernah dikirim. Tim kami akan menghubungi lewat WhatsApp.',
      });
    }
    if (String(err?.code) === '23514') {
      return res.status(400).json({
        success: false,
        error: 'Isian form belum sesuai ketentuan data. Perbaiki kolom yang ditandai lalu kirim ulang.',
      });
    }
    return next(err);
  }
});

// ─── GET /directory — publik ───────────────────────────────────────
const DIRECTORY_TYPES = new Set(VALID_ORG_TYPES);

function directoryNameKey(raw) {
  const value = String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  const aliases = {
    'b one': 'bone',
    'b-one': 'bone',
    'ldai light dream anak indonesia': 'ldai',
    'lulaby tales': 'lulabi tales',
    'sanggar andini': 'sanggar tari andini',
    'dragon heart lion dance troupe': 'dragon heart lion dance',
  };
  return aliases[value] || value;
}

function directoryHash(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function directoryInstagram(raw) {
  const v = String(raw || '').trim();
  if (!v) return undefined;
  if (v.startsWith('http://') || v.startsWith('https://')) {
    try {
      const u = new URL(v);
      const host = u.hostname.toLowerCase();
      if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) return undefined;
      const username = u.pathname.split('/').filter(Boolean)[0];
      return username && /^[A-Za-z0-9._]{1,30}$/.test(username)
        ? `https://instagram.com/${encodeURIComponent(username)}`
        : undefined;
    } catch {
      return undefined;
    }
  }
  const bare = v.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(bare) ? `https://instagram.com/${encodeURIComponent(bare)}` : undefined;
}

router.get('/directory', async (req, res, next) => {
  // CORS via middleware cors() global — JANGAN set ACAO manual di sini.
  // Cache-Control publik hanya boleh dipasang pada respons 200 di bawah,
  // supaya 429 / 500 tidak pernah ikut tersimpan di cache CDN.
  if (!enforceRateLimit(req, res, 'community-directory', 60, 60_000)) return;
  try {
    const [orgsRes, eventsRes] = await Promise.all([
      db.query(
        `SELECT id, organization_name, organization_type, description, instagram, status
         FROM community_registrations ORDER BY created_at DESC`,
      ),
      // Gerbang visibilitas publik = `status <> 'draft'` (ADR 008): event yang
      // disembunyikan admin tidak boleh menambah hitungan organisasi maupun
      // memunculkan entri 'event-history' di direktori publik.
      db.query(`SELECT organization_id, eo, date_str, date_end FROM events WHERE status <> 'draft'`).catch(async () => {
        // Fallback bila kolom organization_id belum ada di DB prod lama.
        const { rows } = await db.query(`SELECT eo, date_str, date_end FROM events WHERE status <> 'draft'`);
        return { rows };
      }),
    ]);
    const today = jakartaToday();

    const seen = new Set();
    const orgs = [];
    for (const row of orgsRes.rows) {
      if (row.status !== 'approved') continue;
      const name = String(row.organization_name || '').trim();
      const nameKey = directoryNameKey(name);
      if (!name || !nameKey || seen.has(nameKey)) continue;
      seen.add(nameKey);

      orgs.push({
        id: String(row.id),
        name,
        type: DIRECTORY_TYPES.has(row.organization_type) ? row.organization_type : 'other',
        description: String(row.description || '').trim() || undefined,
        link: directoryInstagram(row.instagram),
        eventCount: 0,
        upcomingEventCount: 0,
        source: 'registered',
      });
    }
    const orgById = new Map();
    const orgByName = new Map();
    for (const org of orgs) {
      orgById.set(org.id, org);
      orgByName.set(directoryNameKey(org.name), org);
    }

    // Hitungkan event per organisasi (by organization_id / eo name).
    const derivedByName = new Map();
    for (const ev of eventsRes.rows) {
      const orgId = ev.organization_id ? String(ev.organization_id) : null;
      const eoName = String(ev.eo || '').trim();
      const eoKey = directoryNameKey(eoName);
      const dateEnd = String(ev.date_end || ev.date_str || '');
      const isUpcoming = Boolean(dateEnd) && dateEnd >= today;

      let org = orgId ? orgById.get(orgId) : undefined;
      if (!org && eoKey.length >= 3) org = orgByName.get(eoKey);
      if (org) {
        org.eventCount += 1;
        if (isUpcoming) org.upcomingEventCount += 1;
        continue;
      }

      if (eoKey.length >= 3) {
        const d = derivedByName.get(eoKey) ?? { name: eoName, count: 0, upcoming: 0 };
        d.count += 1;
        if (isUpcoming) d.upcoming += 1;
        derivedByName.set(eoKey, d);
      }
    }

    for (const [nameKey, d] of derivedByName) {
      if (orgByName.has(nameKey)) continue;
      orgs.push({
        id: `ev-${directoryHash(nameKey)}`,
        name: d.name,
        type: 'eo',
        eventCount: d.count,
        upcomingEventCount: d.upcoming,
        source: 'event-history',
      });
    }

    const categories = Array.from(new Set(orgs.map((o) => o.type)));
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=240');
    return res.status(200).json({ success: true, data: { organizations: orgs, categories } });
  } catch (err) {
    return next(err);
  }
});

// ─── GET /sponsor/events — publik ─────────────────────────────────
// Daftar event upcoming yang punya proposal (landing sponsor). Shape
// NESTED event_proposals (objek jsonb; 1-to-1 via FK UNIQUE) — persis
// kontrak legacy Supabase yang sudah dipetakan mapProposalEvent di
// src/utils/api/sponsorshipApi.ts (row.event_proposals: {id, file_url,
// file_name, mime_type} | null). Server mengembalikan row mentah
// snake_case; tanpa PII pic/phone.
router.get('/sponsor/events', async (req, res, next) => {
  // 60 req / mnt per IP (baca publik — longgar).
  if (!enforceRateLimit(req, res, 'sponsor-events', 60, 60_000)) return;

  try {
    const { rows } = await db.query(
      `SELECT e.id, e.date_str, e.acara, e.lokasi, e.jam, e.eo,
              (SELECT jsonb_build_object(
                        'id', ep.id,
                        'file_url', ep.file_url,
                        'file_name', ep.file_name,
                        'mime_type', ep.mime_type)
                 FROM event_proposals ep
                WHERE ep.event_id = e.id) AS event_proposals
         FROM events e
        -- "Upcoming" murni urusan tanggal, bukan kolom status (ADR 002):
        -- kolom itu menyimpan nilai basi karena publishDraft tidak pernah
        -- mengisinya. Draft tetap disingkirkan sebagai gerbang visibilitas.
        WHERE e.status <> 'draft'
          AND ${notStartedOn('e.date_str', '$1')}
        ORDER BY e.date_str ASC
        LIMIT 100`,
      [jakartaToday()],
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (err) {
    return next(err);
  }
});

// ═══════════════════════════════════════════════════════════════════
// SPONSOR LEADS (POST /sponsor-leads)
// ═══════════════════════════════════════════════════════════════════

/** Port persis api/sponsor-lead.js — validasi zod penuh, strip key tak dikenal. */
const sponsorLeadSchema = z.object({
  eventId: z.string().trim().min(1, 'Pilih dulu event yang ingin didukung.'),
  companyName: z
    .string()
    .trim()
    .min(1, 'Nama brand atau perusahaan belum diisi. Tulis namanya.')
    .max(200, 'Nama brand terlalu panjang, maksimal 200 huruf.'),
  contactName: z
    .string()
    .trim()
    .min(1, 'Nama PIC belum diisi. Tulis namanya.')
    .max(100, 'Nama PIC terlalu panjang, maksimal 100 huruf.'),
  phone: z
    .string()
    .refine(
      (v) => /^[+0-9]+$/.test(v.trim().replace(/[\s-]/g, '')),
      'Nomor telepon hanya boleh berisi angka, tanda +, spasi, atau tanda -.',
    )
    .refine(
      (v) => PHONE_REGEX.test(v.trim().replace(/[\s-]/g, '')),
      'Nomor telepon belum sesuai format. Gunakan 08xxx, +628xxx, atau 628xxx dengan 10-15 digit angka.',
    ),
  email: z
    .string()
    .trim()
    .max(254, 'Email terlalu panjang, maksimal 254 huruf.')
    .refine(
      (v) => v === '' || (v.length >= 5 && EMAIL_REGEX.test(v)),
      'Email belum sesuai format. Contoh yang benar: nama@email.com.',
    )
    .optional(),
  message: z
    .string()
    .max(2000, 'Pesan terlalu panjang, maksimal 2000 huruf.')
    .optional(),
});

// CORS sponsor-leads ditangani cors() global (whitelist + credentials) —
// ACAO '*' manual + credentials:'include' ditolak browser (bug fix sama
// dengan /registrations di atas).

router.post('/sponsor-leads', async (req, res, next) => {
  // 10 submit / 15 mnt per IP.
  if (!enforceRateLimit(req, res, 'sponsor-lead', 10, 15 * 60 * 1000)) return;

  try {
    const parsed = sponsorLeadSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const details = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key && typeof key === 'string' && !details[key]) details[key] = issue.message;
      }
      return res.status(400).json({
        success: false,
        error: 'Beberapa isian belum benar. Perbaiki kolom yang ditandai lalu kirim ulang.',
        details,
      });
    }

    const v = parsed.data;
    // HANYA kolom yang diizinkan — status/internal_notes/id tak pernah dari klien.
    const insertData = {
      event_id: v.eventId,
      company_name: sanitizeString(v.companyName, 200),
      contact_name: sanitizeString(v.contactName, 100),
      phone: sanitizeString(v.phone, 20),
      email: v.email ? sanitizeString(v.email, 254) : '',
      message: v.message ? sanitizeString(v.message, 2000) : '',
    };

    // Pastikan event benar-benar publik (bukan draft) dan belum mulai/lewat
    // sebelum INSERT — selaras dengan GET /sponsor/events.
    const { rows: evRows } = await db.query(
      `SELECT id FROM events
        WHERE id = $1
          AND status <> 'draft'
          AND ${notStartedOn('date_str', '$2')}
        LIMIT 1`,
      [insertData.event_id, jakartaToday()],
    );
    if (!evRows[0]) {
      return res.status(400).json({
        success: false,
        error: 'Event yang dipilih tidak tersedia untuk pengajuan sponsor. Pilih ulang event dari daftar.',
      });
    }

    const { rows } = await db.query(
      `INSERT INTO sponsor_leads (event_id, company_name, contact_name, phone, email, message)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [insertData.event_id, insertData.company_name, insertData.contact_name, insertData.phone, insertData.email, insertData.message],
    );
    return res.status(200).json({ success: true, id: rows[0]?.id || '' });
  } catch (err) {
    console.error('[sponsor-leads] Database error:', err?.code, err?.message);
    if (String(err?.code) === '23503') {
      // FK event_id tidak ada.
      return res.status(400).json({ success: false, error: 'Event yang dipilih tidak ada atau sudah dihapus. Pilih ulang event dari daftar.' });
    }
    return next(err);
  }
});

// (Dihapus 2026-09-09: definisi duplikat GET /sponsor/events — Express hanya
// memakai definisi pertama (:371). Satu sumber kebenaran di atas.)

// ═══════════════════════════════════════════════════════════════════
// USERS (superadmin-only)
// ═══════════════════════════════════════════════════════════════════

const VALID_ROLES = ['admin', 'demo', 'viewer', 'eo_tenant', 'tenant_relation'];
const ALL_VALID_ROLES = ['superadmin', ...VALID_ROLES];

// Guard per-route eksplisit (audit 2026-09-09): router.use array rentan
// order-dependent — route staff baru di atas baris ini lolos tanpa auth.
// Tiap endpoint users-* membawa requireRole sendiri (defense-in-depth;
// router.use di bawah dipertahankan sebagai jaring kedua).
// `/users` (baca) sengaja TIDAK ikut di sini — demo boleh melihat daftar
// user read-only; mutasi tetap superadmin-only.
router.use(['/users-invite', '/users-create', '/users-update', '/users-delete'], requireRole(['superadmin']));

// ─── GET /users — superadmin (penuh) + demo (read-only, email disamarkan) ──
// `admin` TIDAK termasuk: UI membatasi Manajemen Pengguna ke superadmin+demo
// (`usePermission.canViewUsers`), dan daftar ini memuat email utuh.
router.get('/users', requireRole(['superadmin', DEMO_ROLE]), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT id, email, display_name, role, is_active, eo_organization, assigned_events,
              last_login_at, created_at
       FROM users ORDER BY created_at ASC`,
    );
    // Demo: samarkan email (PII) — struktur tetap terlihat, identitas tidak.
    const isDemo = req.auth?.user?.role === DEMO_ROLE;
    const users = isDemo
      ? rows.map(u => ({
        ...u,
        email: maskEmail(u.email),
        display_name: maskName(u.display_name),
        eo_organization: maskName(u.eo_organization),
      }))
      : rows;
    return res.json({ success: true, data: { users } });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /users-invite — undang (tanpa email infra: buat user pending) ──
router.post('/users-invite', requireRole(['superadmin']), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'users-write', 30, 60_000)) return;
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || '').trim();
  const displayName = sanitizeString(body.display_name || '', 100) || email.split('@')[0] || '';
  const eoOrganization = sanitizeString(body.eo_organization || '', 200);
  const assignedEvents = Array.isArray(body.assigned_events)
    ? Array.from(new Set(body.assigned_events.map((x) => String(x).trim()).filter(Boolean)))
    : [];

  if (!email || !role) return res.status(400).json({ success: false, error: 'Isi email dan pilih role untuk mengundang pengguna baru.' });
  if (!VALID_ROLES.includes(role)) return res.status(400).json({ success: false, error: 'Role belum tersedia di daftar. Pilih salah satu dari pilihan role yang ada.' });
  if (!EMAIL_REGEX.test(email) || email.length < 5) {
    return res.status(400).json({ success: false, error: 'Email belum sesuai format. Contoh yang benar: nama@email.com.' });
  }

  try {
    const { rows: existing } = await db.query('SELECT id FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
    if (existing[0]) return res.status(409).json({ success: false, error: 'Email ini sudah terdaftar. Gunakan email lain, atau buka data pengguna yang sudah ada.' });

    const { rows } = await db.query(
      `INSERT INTO users (email, display_name, role, is_active, password_hash, eo_organization, assigned_events, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, false, NULL, $4, $5, $6, NOW(), NOW())
       RETURNING id`,
      [email, displayName, role, eoOrganization, assignedEvents, req.auth.user.id],
    );
    // Nama kolom saja — email target TIDAK masuk details (PII). Identitas
    // target ada di resource_id (users.id); pola sama dengan users-update.
    logActivity(req.auth.user, 'invite', 'user', rows[0]?.id || '', { role }, req);
    return res.json({
      success: true,
      user_id: rows[0]?.id || '',
      message: 'Undangan dibuat. Pengguna baru masih tanpa password, atur lewat menu buat manual.',
    });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /users-create — buat manual (bcrypt) ─────────────────────
router.post('/users-create', requireRole(['superadmin']), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'users-write', 30, 60_000)) return;
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const role = String(body.role || '').trim();
  const displayName = sanitizeString(body.display_name || '', 100) || email.split('@')[0] || '';
  const eoOrganization = sanitizeString(body.eo_organization || '', 200);
  const assignedEvents = Array.isArray(body.assigned_events)
    ? Array.from(new Set(body.assigned_events.map((x) => String(x).trim()).filter(Boolean)))
    : [];

  if (!email || !password || !role) {
    return res.status(400).json({ success: false, error: 'Isi email, password, dan pilih role untuk membuat pengguna baru.' });
  }
  if (!VALID_ROLES.includes(role)) return res.status(400).json({ success: false, error: 'Role belum tersedia di daftar. Pilih salah satu dari pilihan role yang ada.' });
  if (password.length < 6) return res.status(400).json({ success: false, error: 'Password terlalu pendek. Gunakan minimal 6 huruf.' });
  if (!EMAIL_REGEX.test(email) || email.length < 5) {
    return res.status(400).json({ success: false, error: 'Email belum sesuai format. Contoh yang benar: nama@email.com.' });
  }

  try {
    const { rows: existing } = await db.query('SELECT id FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
    if (existing[0]) return res.status(409).json({ success: false, error: 'Email ini sudah terdaftar. Gunakan email lain, atau buka data pengguna yang sudah ada.' });

    const hash = await bcrypt.hash(password, 12);
    const { rows } = await db.query(
      `INSERT INTO users (email, display_name, role, is_active, password_hash, eo_organization, assigned_events, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, true, $4, $5, $6, $7, NOW(), NOW())
       RETURNING id`,
      [email, displayName, role, hash, eoOrganization, assignedEvents, req.auth.user.id],
    );
    logActivity(req.auth.user, 'create', 'user', rows[0]?.id || '', { role }, req);
    return res.json({ success: true, user_id: rows[0]?.id || '' });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /users-update — superadmin (role/status/profil/email/password) ──
router.post('/users-update', requireRole(['superadmin']), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'users-write', 30, 60_000)) return;
  const body = req.body || {};
  const userId = String(body.user_id || '').trim();
  if (!userId) return res.status(400).json({ success: false, error: 'Pengguna belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });

  // Jangan biarkan superadmin menurunkan role sendiri.
  if (userId === req.auth.user.id && body.role && body.role !== 'superadmin') {
    return res.status(400).json({ success: false, error: 'Role akun sendiri tidak bisa diturunkan dari sini. Minta superadmin lain untuk mengubahnya.' });
  }

  // Konsisten dengan /users-delete: jangan menonaktifkan akun sendiri.
  if (userId === req.auth.user.id && body.is_active === false) {
    return res.status(400).json({ success: false, error: 'Akun sendiri tidak bisa dinonaktifkan. Minta superadmin lain untuk mengubahnya.' });
  }

  const updates = {};
  if (body.role !== undefined) {
    // Dulu role tak dikenal diabaikan diam-diam (bila itu satu-satunya field,
    // hasilnya 'Tidak ada perubahan' yang menyesatkan). Sekarang 400 eksplisit.
    const role = String(body.role).trim();
    if (!ALL_VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, error: 'Role belum tersedia di daftar. Pilih salah satu dari pilihan role yang ada.' });
    }
    updates.role = role;
  }
  if (body.is_active !== undefined) updates.is_active = !!body.is_active;
  if (body.display_name !== undefined) updates.display_name = String(body.display_name).trim().slice(0, 100);
  if (body.eo_organization !== undefined) updates.eo_organization = String(body.eo_organization).trim().slice(0, 200);
  if (body.password !== undefined && String(body.password).length >= 6) {
    updates.password_hash = await bcrypt.hash(String(body.password), 12);
  } else if (body.password !== undefined) {
    return res.status(400).json({ success: false, error: 'Password terlalu pendek. Gunakan minimal 6 huruf.' });
  }
  if (body.email !== undefined) {
    const email = String(body.email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(email) || email.length < 5) {
      return res.status(400).json({ success: false, error: 'Email belum sesuai format. Contoh yang benar: nama@email.com.' });
    }
    updates.email = email;
  }
  if (body.assigned_events !== undefined && Array.isArray(body.assigned_events)) {
    updates.assigned_events = body.assigned_events.map((x) => String(x));
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ success: false, error: 'Tidak ada perubahan' });
  }

  try {
    // Jaring kedua: jangan sampai superadmin aktif terakhir diturunkan atau
    // dinonaktifkan. Lewat route ini jalur tersebut sebenarnya sudah tertutup
    // oleh guard "akun sendiri" di atas (pelaku harus superadmin, jadi bila
    // target = diri sendiri self-guard lebih dulu menangkap; bila target orang
    // lain, jumlah superadmin aktif pasti >= 2). Guard ini dipertahankan
    // sebagai jaring bila daftar role yang diizinkan route ini melebar nanti.
    const losingSuperadmin =
      (updates.role !== undefined && updates.role !== 'superadmin') ||
      (updates.is_active !== undefined && updates.is_active === false);
    if (losingSuperadmin) {
      const { rows } = await db.query(
        "SELECT role, is_active FROM users WHERE id = $1 LIMIT 1",
        [userId],
      );
      const target = rows[0];
      if (target?.role === 'superadmin' && target.is_active) {
        const { rows: countRows } = await db.query(
          "SELECT COUNT(*)::int AS n FROM users WHERE role = 'superadmin' AND is_active = true",
        );
        if ((countRows[0]?.n ?? 0) <= 1) {
          return res.status(400).json({
            success: false,
            error: 'Akun ini satu-satunya superadmin aktif. Angkat superadmin lain dulu, baru ubah akun ini.',
          });
        }
      }
    }

    // Email unik — bandingkan case-insensitive (login memakai lower(email)),
    // supaya varian huruf besar/kecil tidak saling menutupi.
    if (updates.email !== undefined) {
      const { rows } = await db.query(
        'SELECT id FROM users WHERE lower(email) = $1 AND id <> $2 LIMIT 1',
        [updates.email, userId],
      );
      if (rows[0]) return res.status(409).json({ success: false, error: 'Email ini sudah terdaftar. Gunakan email lain, atau buka data pengguna yang sudah ada.' });
    }

    const keys = Object.keys(updates);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const values = keys.map((k) => updates[k]);
    values.push(userId);
    // Reset password, ubah role, atau penonaktifan akun WAJIB mencabut token lama:
    // tanpa bump `token_version`, refresh token 30 hari milik sesi aktif masih bisa
    // menukar access token baru atau bangkit kembali saat akun diaktifkan ulang.
    const shouldRevokeTokens =
      'password_hash' in updates ||
      'role' in updates ||
      updates.is_active === false;
    const bumpTokenVersion = shouldRevokeTokens ? ', token_version = token_version + 1' : '';
    const updateRes = await db.query(
      `UPDATE users SET ${sets.join(', ')}${bumpTokenVersion}, updated_at = NOW() WHERE id = $${values.length}`,
      values,
    );
    if (updateRes?.rowCount === 0) return res.status(404).json({ success: false, error: 'Pengguna ini tidak ada atau sudah dihapus. Muat ulang daftar pengguna.' });

    // Catat nama field saja — nilai password/email tidak pernah masuk log.
    logActivity(req.auth.user, 'update', 'user', userId, { changes: keys }, req);
    return res.json({ success: true });
  } catch (err) {
    return next(err);
  }
});

// ─── POST /users-delete — nonaktifkan (soft delete) ────────────────
router.post('/users-delete', requireRole(['superadmin']), async (req, res, next) => {
  if (!enforceRateLimit(req, res, 'users-write', 30, 60_000)) return;
  const body = req.body || {};
  const userId = String(body.user_id || '').trim();
  if (!userId) return res.status(400).json({ success: false, error: 'Pengguna belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' });
  if (userId === req.auth.user.id) {
    return res.status(400).json({ success: false, error: 'Akun sendiri tidak bisa dihapus. Minta superadmin lain untuk mengubahnya.' });
  }

  try {
    // Jaring kedua (lihat catatan di /users-update): jalur ini sudah tertutup
    // guard "tidak bisa menghapus akun sendiri" di atas.
    const { rows } = await db.query(
      "SELECT role, is_active FROM users WHERE id = $1 LIMIT 1",
      [userId],
    );
    const target = rows[0];
    if (target?.role === 'superadmin' && target.is_active) {
      const { rows: countRows } = await db.query(
        "SELECT COUNT(*)::int AS n FROM users WHERE role = 'superadmin' AND is_active = true",
      );
      if ((countRows[0]?.n ?? 0) <= 1) {
        return res.status(400).json({
          success: false,
          error: 'Akun ini satu-satunya superadmin aktif. Angkat superadmin lain dulu, baru nonaktifkan akun ini.',
        });
      }
    }

    const delRes = await db.query(
      'UPDATE users SET is_active = false, token_version = token_version + 1, updated_at = NOW() WHERE id = $1',
      [userId],
    );
    if (delRes?.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Pengguna ini tidak ada atau sudah dihapus. Muat ulang daftar pengguna.' });
    }
    logActivity(req.auth.user, 'delete', 'user', userId, { deactivated: true }, req);
    return res.json({ success: true });
  } catch (err) {
    return next(err);
  }
});

// ═══════════════════════════════════════════════════════════════════
// ACTIVITY LOG (staff)
// ═══════════════════════════════════════════════════════════════════

router.get('/activity-log', requireRole(DEMO_READ_ROLES), async (req, res, next) => {
  const page = Math.max(1, parseInt(req.query?.page || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query?.limit || '30', 10) || 30));
  const offset = (page - 1) * limit;

  try {
    const where = [];
    const params = [];
    if (req.query?.user_id) {
      params.push(String(req.query.user_id).trim());
      where.push(`user_id = $${params.length}`);
    }
    if (req.query?.action_type) {
      // Filter kelompok harus sama dengan `actionGroup()` di ActivityLog.tsx:
      // "update" juga mencakup set_/publish_/link_/apply_/review_/reopen_/restore_,
      // "delete" mencakup delete_ dan unlink_ — aksi konten ditulis ber-sufiks.
      const group = String(req.query.action_type).trim();
      const prefixMap = {
        create: ['create_', 'batch_create_'],
        update: ['update_', 'set_', 'publish_', 'link_', 'apply_', 'review_', 'reopen_', 'restore_'],
        delete: ['delete_', 'unlink_'],
      };
      const prefixes = prefixMap[group];
      if (prefixes) {
        const clauses = prefixes.map((prefix) => {
          params.push(`${prefix}%`);
          return `action LIKE $${params.length}`;
        });
        // CRUD pengguna memakai aksi tanpa sufiks: create/update/delete.
        params.push(group);
        clauses.push(`action = $${params.length}`);
        where.push(`(${clauses.join(' OR ')})`);
      } else {
        params.push(group);
        where.push(`action = $${params.length}`);
      }
    }
    if (req.query?.resource_type) {
      params.push(String(req.query.resource_type).trim());
      where.push(`resource_type = $${params.length}`);
    }
    if (req.query?.from) {
      params.push(String(req.query.from).trim());
      where.push(`created_at >= $${params.length}`);
    }
    if (req.query?.to) {
      params.push(String(req.query.to).trim());
      where.push(`created_at <= $${params.length}`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [{ rows: countRows }, { rows }] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS total FROM activity_logs ${whereSql}`, params),
      db.query(
        `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      ),
    ]);

    // Demo = akun peragaan dengan akses baca penuh, jadi log mentah tidak boleh
    // keluar apa adanya: `user_email` adalah PII, `details` (JSONB) memuat blok
    // PIC/kontak bersarang, `ip_address` tidak perlu, dan `resource_id` pada
    // `generated_letter` (ID surat publik GET /letters/:id tanpa masking) serta
    // `r2` (object key bucket) tidak boleh terbuka ke akun demo.
    const SENSITIVE_DEMO_RESOURCE_TYPES = new Set(['generated_letter', 'r2']);
    const logs = req.auth?.user?.role === DEMO_ROLE
      ? rows.map((row) => ({
        ...row,
        user_email: maskEmail(row.user_email),
        resource_id: SENSITIVE_DEMO_RESOURCE_TYPES.has(row.resource_type) ? null : row.resource_id,
        details: maskPiiDeep(row.details),
        ip_address: '',
      }))
      : rows;

    return res.json({
      success: true,
      data: { logs, total: countRows[0]?.total || 0, page, limit },
    });
  } catch (err) {
    return next(err);
  }
});

// ═══════════════════════════════════════════════════════════════════
// INSTAGRAM (public cache + staff sync)
// ═══════════════════════════════════════════════════════════════════

// ─── GET /instagram — publik: cache site_settings ──────────────────
router.get('/instagram', (req, res, next) => {
  // Publik tanpa auth — batasi agar cache DB tidak jadi target dump berulang.
  if (!enforceRateLimit(req, res, 'instagram-read', 60, 60_000)) return;
  next();
}, async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      "SELECT value FROM site_settings WHERE key = 'instagram_cache' LIMIT 1",
    );
    const value = rows[0]?.value;
    return res.status(200).json({ success: true, data: { posts: Array.isArray(value) ? value : [] } });
  } catch (err) {
    return next(err);
  }
});

const IG_ALLOWED_IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const IG_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

// ─── POST /instagram-sync — staff: scrape Apify + simpan cache ─────
// R2 client/bucket dipakai bersama dari ../r2.js (satu sumber kredensial;
// sebelumnya S3Client dideklarasikan ulang di sini).
router.post('/instagram-sync', requireRole(['superadmin', 'admin']), (req, res, next) => {
  // Ketat: setiap hit memicu run-sync Apify berbayar. Sesi admin mengurangi
  // risiko, tapi akun yang kompromi tidak boleh bisa membakar kuota Apify
  // tanpa henti — 10 sync per 15 menit cukup untuk pembaruan rutin.
  if (!enforceRateLimit(req, res, 'instagram-sync', 10, 15 * 60 * 1000)) return;
  next();
}, async (req, res, next) => {
  const { urls } = req.body || {};
  if (!urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ success: false, error: 'Daftar tautan Instagram belum diisi. Masukkan minimal satu tautan lalu sinkronkan.' });
  }
  const APIFY_TOKEN = process.env.APIFY_API_TOKEN;
  if (!APIFY_TOKEN) {
    return res.status(500).json({ success: false, error: 'Layanan sinkronisasi Instagram belum terhubung. Lengkapi kunci Apify di pengaturan server.' });
  }

  try {
    // 1. Scrape via Apify (run-sync) — token di header Authorization, bukan query URL.
    const validUrls = urls.map((u) => String(u).trim()).filter(Boolean);
    const apifyInput = {
      directUrls: validUrls,
      resultsType: 'posts',
      resultsLimit: validUrls.length,
    };
    const runResponse = await fetch(
      'https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${APIFY_TOKEN}`,
        },
        body: JSON.stringify(apifyInput),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!runResponse.ok) {
      await runResponse.text().catch(() => '');
      return res.status(502).json({ success: false, error: `Layanan Apify gagal memproses permintaan (status ${runResponse.status}). Coba lagi beberapa saat.` });
    }
    const posts = await runResponse.json();
    if (!Array.isArray(posts) || posts.length === 0) {
      return res.json({ success: true, data: { synced: 0, posts: [], message: 'Tidak ada postingan yang berhasil diambil dari Apify. Cek tautannya lalu coba lagi.' } });
    }

    // 2. Proses tiap post: cache gambar ke R2 (opsional, gagal-lanjut).
    const cachedPosts = [];
    for (const post of posts) {
      try {
        const imageUrl = post.displayUrl || (Array.isArray(post.images) && post.images[0]) || '';
        let cachedImageUrl = '';
        if (imageUrl && r2Ready) {
          // URL berasal dari respons Apify; batasi ke HTTPS + timeout + tipe/ukuran gambar.
          let imageTarget;
          try {
            imageTarget = new URL(String(imageUrl));
          } catch {
            imageTarget = null;
          }
          if (!imageTarget || imageTarget.protocol !== 'https:') throw new Error('URL gambar bukan HTTPS');
          const imgResponse = await fetch(imageTarget.toString(), { signal: AbortSignal.timeout(15_000) });
          if (imgResponse.ok) {
            const declaredLength = Number(imgResponse.headers?.get?.('content-length') || 0);
            const rawCt = String(imgResponse.headers?.get?.('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
            const ext = IG_ALLOWED_IMAGE_TYPES.get(rawCt);
            if (ext && (!declaredLength || declaredLength <= IG_MAX_IMAGE_BYTES)) {
              const imgBuffer = Buffer.from(await imgResponse.arrayBuffer());
              if (imgBuffer.length > 0 && imgBuffer.length <= IG_MAX_IMAGE_BYTES) {
                const safeCode = String(post.shortCode || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
                const fileName = `instagram/${safeCode}.${ext}`;
                await r2.r2Client.send(new PutObjectCommand({
                  Bucket: r2.R2_BUCKET,
                  Key: fileName,
                  Body: imgBuffer,
                  ContentType: rawCt,
                }));
                cachedImageUrl = `${R2_PUBLIC_URL}/${fileName}`;
              }
            }
          }
        }
        cachedPosts.push({
          postUrl: post.url || '',
          shortCode: post.shortCode || '',
          imageUrl,
          cachedImageUrl,
          caption: String(post.caption || '').slice(0, 500),
          likesCount: post.likesCount || 0,
          commentsCount: post.commentsCount || 0,
          ownerUsername: post.ownerUsername || '',
          postTimestamp: post.timestamp || null,
          syncedAt: new Date().toISOString(),
        });
      } catch (postErr) {
        console.error('[instagram-sync] post processing error:', postErr.message);
      }
    }

    if (posts.length > 0 && cachedPosts.length === 0) {
      return res.status(502).json({
        success: false,
        error: 'Semua postingan dari Apify gagal diproses. Cache Instagram sebelumnya dipertahankan.',
      });
    }

    // 3. Simpan cache ke site_settings.
    await db.query(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ('instagram_cache', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(cachedPosts)],
    );

    logActivity(req.auth?.user || null, 'instagram_sync', 'instagram', null, { count: cachedPosts.length }, req);

    return res.json({ success: true, data: { synced: cachedPosts.length, posts: cachedPosts } });
  } catch (err) {
    return next(err);
  }
});

// ═══════════════════════════════════════════════════════════════════
// EVENT OG (GET /event-og?id=) — inject meta OG ke <head> (fail-open)
// ═══════════════════════════════════════════════════════════════════

const SITE_NAME = 'Metropolitan Mall Bekasi';
const DEFAULT_OG_IMAGE_PATH = '/og-image.jpg';
const OG_MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const OG_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function formatTanggalIndo(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ''));
  if (!m) return String(isoDate || '');
  const [, y, mo, dd] = m;
  const dayIdx = (Math.floor(Date.UTC(+y, +mo - 1, +dd) / 86400000) + 4) % 7;
  return `${OG_DAYS[dayIdx]}, ${+dd} ${OG_MONTHS[+mo - 1]} ${y}`;
}

function buildDateLabel(event) {
  if (!event.date_str) return '';
  if (event.date_end) return `${formatTanggalIndo(event.date_str)} s.d. ${formatTanggalIndo(event.date_end)}`;
  return formatTanggalIndo(event.date_str);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildMetaBlock({ title, description, pageUrl, ogImage, origin, event }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(pageUrl);
  const img = escapeHtml(ogImage);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.acara,
    startDate: event.date_str || undefined,
    endDate: event.date_end || undefined,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url: pageUrl,
    image: [ogImage],
    location: event.lokasi
      ? { '@type': 'Place', name: event.lokasi, address: { '@type': 'PostalAddress', addressLocality: 'Bekasi', addressCountry: 'ID' } }
      : undefined,
    organizer: event.eo
      ? { '@type': 'Organization', name: event.eo, url: origin }
      : undefined,
    description: description,
  };

  return [
    `    <title>${t}</title>`,
    `    <meta property="og:type" content="event" />`,
    `    <meta property="og:title" content="${t}" />`,
    `    <meta property="og:description" content="${d}" />`,
    `    <meta property="og:image" content="${img}" />`,
    `    <meta property="og:url" content="${u}" />`,
    `    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `    <meta property="og:locale" content="id_ID" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${t}" />`,
    `    <meta name="twitter:description" content="${d}" />`,
    `    <meta name="twitter:image" content="${img}" />`,
    `    <script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n');
}

/**
 * Buang meta/title bawaan shell (index.html statis) sebelum blok meta per-event
 * disuntikkan. Tanpa ini, `<title>`/`og:*`/`twitter:*` generik tetap berada
 * lebih dulu di <head> dan menang atas nilai per-event pada crawler
 * (WhatsApp/Facebook memakai tag pertama yang ditemukan).
 */
function stripDefaultMeta(html) {
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|description)"[^>]*>\s*/gi, '');
}

/**
 * Kirim HTML dengan header cache yang disengaja.
 *
 * Jendela cache shell sengaja SAMA dengan 404 (`s-maxage=60`, SWR 120): shell
 * memuat referensi aset ber-hash yang dirotasi tiap build frontend. Selama edge
 * masih menyajikan shell lama, stylesheet/js lama bisa sudah dipangkas Vercel →
 * halaman detail tampil tanpa CSS sampai cache kedaluwarsa (bug produksi
 * 2026-10-25: `index-DSxJX16i.css` 404). 60 detik cukup menahan trafik crawler
 * tanpa memperpanjang jendela basi itu; respons per-event tetap dihasilkan dari
 * shell live (getShellHtml) sehingga aset yang dirujuk selalu dari build aktif
 * pada saat respons dibuat.
 */
function sendHtml(res, html, { noIndex = false, notFound = false, noStore = false } = {}) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (noStore) {
    res.setHeader('Cache-Control', 'private, no-store');
  } else {
    // Shell valid & 404 memakai jendela yang sama (lihat komentar di atas).
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  }
  if (noIndex) res.setHeader('X-Robots-Tag', 'noindex');
  return res.status(notFound ? 404 : 200).send(html);
}

/**
 * Shell SPA — index.html hasil build Vite (dist/index.html) di repo root.
 * WAJIB: nginx me-rewrite `/events/:id` ke route ini, jadi respons harus
 * memuat `<script type="module" src="/assets/index-*.js">` agar React
 * benar-benar boot. Shell minimal hardcoded (tanpa script) membuat halaman
 * detail kosong total — bug ini pernah terkirim ke produksi.
 *
 * path relatif terhadap `process.cwd()` (container api: /srv/app).
 */
const localShellCache = { cwd: '', html: '', at: 0 };

function readShellHtml() {
  const now = Date.now();
  const cwd = process.cwd();
  if (localShellCache.html && localShellCache.cwd === cwd && now - localShellCache.at < SHELL_CACHE_TTL_MS) {
    return localShellCache.html;
  }
  try {
    const html = readFileSync('./dist/index.html', 'utf8');
    localShellCache.cwd = cwd;
    localShellCache.html = html;
    localShellCache.at = now;
    return html;
  } catch (err) {
    console.error('[event-og] dist/index.html tidak terbaca:', err?.message);
    return '<!doctype html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Metropolitan Mall Bekasi: Jadwal event</title></head><body><div id="root"></div></body></html>';
  }
}

/**
 * Shell SPA yang sedang LIVE (hasil build Vercel), bukan `dist/index.html` lokal.
 *
 * Masalah nyata: shell di `/opt/metmal/dist` hanya disegarkan saat ada deploy API,
 * sedangkan aset ber-hash dirotasi oleh build frontend. Begitu build baru naik,
 * shell lama menunjuk `/assets/index-<hash>.css` yang sudah dipangkas → halaman
 * `/events/:id` tampil tanpa CSS (404 pada stylesheet).
 *
 * Sumber kebenaran shell adalah situs SPA itu sendiri. Ambil dari sana (cache
 * 60 detik agar tidak memanggil Vercel tiap request crawler), lalu verifikasi
 * bentuknya sebelum dipakai; kegagalan apa pun jatuh ke `dist/index.html` lokal
 * (fail-open — halaman tetap 200, tidak pernah kosong).
 */
const SPA_SHELL_URL = process.env.SPA_SHELL_URL || 'https://www.metmalcommunityspace.web.id/';
/**
 * Origin kanonik SPA (dari SPA_SHELL_URL). Dipakai untuk `og:url`/`og:image`
 * relatif karena `req.headers.host` BUKAN host publik: rewrite Vercel
 * `www/events/:id → api/events/:id` mengganti Host menjadi host API, sehingga
 * URL request-derived menunjuk origin API — bukan halaman yang dibagikan.
 * Kosong bila SPA_SHELL_URL tidak valid → pemanggil memakai fallback request.
 */
const SPA_ORIGIN = (() => {
  try {
    return new URL(SPA_SHELL_URL).origin;
  } catch {
    return '';
  }
})();
const SHELL_CACHE_TTL_MS = 60_000;
const shellCache = { html: '', at: 0 };

function isUsableShell(html) {
  return typeof html === 'string' && html.includes('id="root"') && html.includes('</head>');
}

/**
 * Absolutkan referensi aset root-relative di shell (`/assets/...`) ke origin
 * kanonik SPA.
 *
 * Kenapa: shell hasil build memakai path root (`/assets/index-<hash>.js`).
 * Bila HTML yang sama disajikan dari origin API (rewrite `/events/:id`), browser
 * meminta `/assets/...` ke origin API — yang hanya punya dist VPS dan bisa
 * tertinggal dari build frontend. URL absolut ke origin SPA selalu menunjuk
 * build aktif, jadi deploy frontend tidak lagi menuntut sinkronisasi dist VPS
 * untuk halaman event. Aset www mengirim `Access-Control-Allow-Origin: *`,
 * cukup untuk `<script type="module">` (fetch CORS tanpa kredensial).
 *
 * Hanya `/assets/…` yang disentuh (`src`/`href`); link lain (favicon, manifest,
 * canonical) dibiarkan apa adanya. Tanpa origin → HTML tidak diubah.
 */
function absolutizeAssetUrls(html, origin) {
  if (!origin || typeof html !== 'string') return html;
  return html.replace(/(\b(?:src|href)=")\/(assets\/[^"]+)"/g, `$1${origin}/$2"`);
}

/** @returns {Promise<string>} shell live bila valid, selain itu shell lokal. */
export async function getShellHtml() {
  const now = Date.now();
  if (shellCache.html && now - shellCache.at < SHELL_CACHE_TTL_MS) return shellCache.html;

  try {
    const resp = await fetch(SPA_SHELL_URL, {
      headers: { Accept: 'text/html' },
      signal: AbortSignal.timeout(3000),
    });
    if (resp.ok) {
      const raw = await resp.text();
      // Validasi pada HTML mentah (sebelum rewrite) — bentuk shell tidak berubah.
      if (isUsableShell(raw)) {
        const html = absolutizeAssetUrls(raw, SPA_ORIGIN);
        shellCache.html = html;
        shellCache.at = now;
        return html;
      }
      console.error('[event-og] shell live tidak valid (tanpa id="root"/</head>) — pakai dist lokal');
    } else {
      console.error('[event-og] shell live HTTP', resp.status, '— pakai dist lokal');
    }
  } catch (err) {
    // Jaringan/timeout → fail-open ke dist lokal; jangan cache kegagalan.
    console.error('[event-og] shell live gagal:', err?.message);
  }

  return absolutizeAssetUrls(readShellHtml(), SPA_ORIGIN);
}

/** Reset cache antar-tes (bukan dipakai di runtime). */
export function resetShellCacheForTests() {
  shellCache.html = '';
  shellCache.at = 0;
  localShellCache.cwd = '';
  localShellCache.html = '';
  localShellCache.at = 0;
}

router.get('/event-og', async (req, res) => {
  const id = String(req.query?.id || '').trim();
  // Tanpa id → shell polos (fail-open).
  if (!id) return sendHtml(res, readShellHtml());

  let event = null;
  let fetchFailed = false;
  try {
    const { rows } = await db.query(
      `SELECT id, acara, date_str, date_end, jam, lokasi, eo, poster_url
         FROM events WHERE id = $1 AND status <> 'draft' LIMIT 1`,
      [id],
    );
    event = rows[0] || null;
  } catch (err) {
    // DB down / transient → fail-open: shell 200 TANPA noindex agar crawler
    // tidak menghapus halaman valid saat layanan pulih.
    console.error('[event-og] db fetch failed:', err?.message);
    fetchFailed = true;
  }

  if (fetchFailed) {
    return sendHtml(res, readShellHtml(), { noIndex: false, noStore: true });
  }
  if (!event) {
    return sendHtml(res, readShellHtml(), { noIndex: true, notFound: true });
  }

  const proto = String(req.headers['x-forwarded-proto'] || 'https');
  const host = req.headers.host || '';
  // Fallback request-derived (perilaku lama). Origin kanonik diutamakan:
  // request lewat rewrite www→api membawa Host API, padahal halaman yang
  // dibagikan/diindeks adalah URL www.
  const origin = SPA_ORIGIN || `${proto}://${host}`;
  const pageUrl = `${origin}/events/${event.id}`;

  const dateLabel = buildDateLabel(event);
  const descParts = [dateLabel, event.jam, event.lokasi].filter(Boolean);
  const description = descParts.length > 0
    ? `${event.acara} — ${descParts.join(' · ')} di ${SITE_NAME}.`
    : `${event.acara} di ${SITE_NAME}.`;
  const title = `${event.acara}: Jadwal event ${SITE_NAME}`;
  const ogImage = event.poster_url
    ? (String(event.poster_url).startsWith('http') ? event.poster_url : `${origin}${event.poster_url}`)
    : `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  // Shell diambil dari SPA live (Vercel) dan asetnya sudah diabsolutkan ke
  // origin kanonik oleh getShellHtml(): `/assets/...` → `https://<spa-origin>/assets/...`
  // supaya browser tidak meminta aset ber-hash ke origin API (dist VPS bisa
  // tertinggal dari build frontend). Bila pengambilan gagal, getShellHtml()
  // mengembalikan dist lokal (juga sudah diabsolutkan).
  const html = stripDefaultMeta(await getShellHtml());
  const injected = buildMetaBlock({ title, description, pageUrl, ogImage, origin, event });
  // Callback wajib agar `$&` / `$'` di judul/lokasi event tidak diekspansi
  // oleh String.prototype.replace menjadi duplikasi `</head>` / `<body>`.
  const finalHtml = html.replace('</head>', () => `${injected}\n</head>`);

  return sendHtml(res, finalHtml, { noIndex: false });
});

export default router;
