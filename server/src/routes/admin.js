/**
 * Routes admin — POST /api/v1/admin/:action
 *
 * Kontrak: body { action, ...payload } divalidasi ACTION_SCHEMAS zod server
 * (server/src/lib/schemas.js). Validasi per action, role guard staff
 * (superadmin/admin), respons FLAT { success, error?, data?/id?/results? }
 * — persis yang dibaca adminAction() frontend (src/utils/api/_shared.ts).
 *
 * Implementasi: seluruh aksi ACTION_SCHEMAS (events CRUD + recurring series +
 * themes + drafts lengkap + site settings + albums & foto + event photos +
 * event areas & foto area + registrations + news + sponsorship/proposal +
 * read-only list). Pola: pakai req.db.query, respons flat, log via logActivity.
 * Penghapusan media memakai helper R2 di server/src/r2.js (best-effort atau
 * throw — mirror api/supabase-admin.js m-1/m-2/m-3 audit).
 *
 * Role guard tambahan per action bisa diperketat (matriks
 * tenant-survey.js) bila perlu — default staff roles.
 */
import { Router } from 'express';
import { db } from '../db.js';
import { requireRole, logActivity, DEMO_ROLE, ADMIN_READ_ROLES, canPerformAdminAction, maskEmail, maskName, maskPhone, maskPiiDeep, redactPiiText } from '../auth.js';
import { validateAction } from '../lib/schemas.js';
import { isAiEnabled, generateInsightNarrative } from '../lib/ai.js';
import { mapPgInputError } from '../lib/pgErrors.js';
import { toTextArray, toJsonb } from '../lib/pgValues.js';

import { enforceRateLimit } from '../lib/rateLimit.js';
import { safeDate } from '../lib/eventWindow.js';
import { areaConflictPredicate, isIsoDateString } from '../lib/areaConflict.js';
import {
  deleteR2File,
  headR2File,
  MAX_PROPOSAL_BYTES,
  publicUrlToKey,
  verifyMimeMagicBytes,
} from '../r2.js';

const router = Router();

// ─── Gate umum: staff + role baca-saja (demo/viewer) + rate limit longgar + zod ─
router.post('/:action', requireRole(ADMIN_READ_ROLES), async (req, res, next) => {
  const action = req.params.action;

  try {
    // Role baca-saja (demo, viewer): hanya aksi baca (allowlist di auth.js). Ini
    // penegakan sesungguhnya — menyembunyikan tombol di UI saja tidak cukup karena
    // request bisa dikirim langsung ke API.
    if (!canPerformAdminAction(req.auth?.user?.role, action)) {
      return res.status(403).json({
        success: false,
        error: 'Akun kamu hanya bisa melihat data, tidak bisa mengubah. Minta admin untuk membuka akses tulis.',
      });
    }

    // 120 req / menit per IP utk seluruh aksi admin (anti-burst; longgar).
    if (!enforceRateLimit(req, res, 'admin', 120, 60 * 1000)) return;

    // Narasi AI berbiaya per-panggilan → batas jauh lebih ketat, di scope router
    // karena helper ini menulis langsung ke `res` (switchAction tidak punya res).
    if (action === 'getInsightNarrative' && !enforceRateLimit(req, res, 'insight-narrative', 10, 60 * 1000)) return;

    // Aksi dispatch berasal dari URL. Validasi WAJIB memakai aksi yang sama —
    // `validateAction(req.body)` membaca `body.action`, sehingga klien yang
    // mengirim aksi lain (atau 'unknown') dulu meloloskan payload mentah.
    const validated = validateAction({ ...req.body, action });
    if (!validated.ok) {
      return res.status(400).json({ success: false, error: validated.error });
    }
    req.body = validated.data;

    const result = await switchAction(action, req);
    if (result === undefined) return; // handler sudah kirim respons
    // Handler boleh menandai kode HTTP eksplisit (mis. validasi 400 atau 404). Tanpa
    // penanda ini respons tetap 200 + { success: false } seperti biasa.
    if (typeof result?.status === 'number' && result.status >= 400) {
      return res.status(result.status).json({ success: false, error: result.error });
    }
    res.json(result);
  } catch (err) {
    if (err?.code === 'DB_UNAVAILABLE') return next(err);
    // 23505 = unique violation; terjemahkan ramah pengguna (pola legacy).
    if (String(err?.code) === '23505') {
      return res.status(409).json({ success: false, error: 'Data dengan isi yang sama sudah ada. Gunakan data yang sudah ada atau ubah isian yang dobel.' });
    }
    // 23514 = check violation. PESAN MENTAH POSTGRES TIDAK PERNAH DITERUSKAN:
    // constraint CHECK bukan hanya trigger pameran — status pendaftaran,
    // priority, event_model, kind partisipasi, voucher_* semuanya punya CHECK
    // sendiri (schema.sql). Pesan khusus pameran hanya bila constraint-nya
    // memang trigger periode aktivasi; selain itu pesan generik Indonesia.
    if (String(err?.code) === '23514') {
      // Trigger periode pameran memakai RAISE EXCEPTION ... ERRCODE=23514 tanpa
      // nama constraint (err.constraint null), jadi deteksinya lewat pesannya
      // yang memang ditulis Indonesia di schema.sql:727/:752. Constraint CHECK
      // lain tidak pernah lolos teks ini ke klien.
      const exhibitionPeriod = /di luar (periode )?pameran/i.test(String(err?.message || ''));
      return res.status(409).json({
        success: false,
        error: exhibitionPeriod
          ? String(err?.message)
          : 'Perubahan ditolak karena ada isian yang tidak sesuai ketentuan data. Periksa kolom yang ditandai lalu coba lagi.',
      });
    }
    // SQLSTATE dari INPUT pengguna → 400 dengan pesan yang bisa ditindaklanjuti.
    // Peta bersama dengan routes/tenant.js — lihat lib/pgErrors.js.
    const inputError = mapPgInputError(err);
    if (inputError) {
      return res.status(inputError.status).json({ success: false, error: inputError.error });
    }
    console.error(`[admin/${action}]`, err?.code ? `${err.code}: ${err.message}` : (err?.message || String(err)));
    // Pesan internal (termasuk teks Postgres) tidak dikirim ke klien.
    res.status(500).json({ success: false, error: 'Server sedang bermasalah saat memproses permintaan. Coba lagi, atau hubungi admin bila berlanjut.' });
  }
});

// ─── Kolom yang boleh di-insert/update via payload passthrough (hindari
// overwrite PK/timestamp; mirror whitelist updateEvent/updateTheme). ───────
// Flag lifecycle (`published`/`published_at`/`deleted`/`deleted_at`) SENGAJA
// tidak ada di sini: hanya `publishDraft`/`deleteDraft`/`restoreDraft` yang
// boleh menulisnya. Kalau ikut whitelist, payload passthrough bisa menerbitkan
// draft tanpa INSERT event — draft berstatus terbit tapi tak pernah tampil di
// halaman publik (baris yatim; dipulihkan migrasi 2026-10-31).
const DRAFT_COLUMNS = new Set([
  'date_str', 'date_end', 'day', 'tanggal', 'jam', 'acara', 'lokasi', 'area_id', 'eo',
  'pic', 'phone', 'keterangan', 'internal_note', 'month', 'category', 'categories',
  'priority', 'event_model', 'event_nominal', 'event_model_notes', 'progress',
  'is_multi_day',
  'day_time_slots', 'event_type', 'recurrence_group_id', 'is_recurring',
  // Tautan ke Community Registration asal (migrasi 2026-11-21). Nilai ''
  // dinormalkan ke NULL di loop create/update supaya FK tidak menolak string kosong.
  'organization_id',
]);

/** Kolom lifecycle draft — ditolak eksplisit, bukan diabaikan diam-diam. */
const DRAFT_LIFECYCLE_COLUMNS = ['published', 'published_at', 'deleted', 'deleted_at'];

/** Nilai default kolom lifecycle — dipakai untuk membandingkan `createDraft`. */
const DRAFT_LIFECYCLE_DEFAULTS = {
  published: false,
  published_at: null,
  deleted: false,
  deleted_at: null,
};

/**
 * Kontrak "tolak hanya bila berubah".
 *
 * SPA yang masih ter-deploy mengirim KEEMPAT kolom lifecycle di setiap
 * `updateDraft` dengan nilai dari state lokal (termasuk saat hanya mengubah
 * `progress`). Menolak begitu saja membuat setiap edit draft gagal 400 di
 * produksi selama API dan SPA tidak dirilis bersamaan. Jadi payload hanya
 * ditolak kalau nilainya BERBEDA dari baris saat ini; nilai yang sama adalah
 * no-op dan tidak masuk SET.
 *
 * @param {string} column
 * @param {unknown} incoming nilai dari payload
 * @param {unknown} current  nilai kolom saat ini (atau default saat create)
 * @returns {boolean} true = perubahan nyata (harus ditolak)
 */
function lifecycleValueChanged(column, incoming, current) {
  if (column === 'published' || column === 'deleted') {
    let wanted;
    if (typeof incoming === 'boolean') wanted = incoming;
    else if (incoming === 'true') wanted = true;
    else if (incoming === 'false') wanted = false;
    else return true; // tipe tak bisa dibandingkan → anggap perubahan
    return wanted !== Boolean(current);
  }
  const toMs = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
    return Number.isFinite(ms) ? ms : NaN;
  };
  const wanted = toMs(incoming);
  if (Number.isNaN(wanted)) return true;
  return wanted !== toMs(current);
}

const AREA_COLUMNS = new Set(['name', 'description', 'cover_photo_url', 'sort_order', 'is_active', 'capacity', 'space_type']);

const NEWS_COLUMNS = new Set(['title', 'slug', 'excerpt', 'content', 'cover_image_url', 'author', 'status']);

/** Alamat publik program: huruf kecil, angka, tanda hubung. */
function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100) || 'program';
}

/**
 * DB `exhibitions.default_organization_type` hanya menerima enam nilai kanonik.
 * Alias lama (`brand`/`eo`) dipetakan sebelum INSERT/UPDATE — zod transform
 * saja tidak cukup karena handler membaca `body.data` mentah.
 */
const ORGANIZATION_TYPE_DB = { brand: 'umkm_brand', eo: 'event_organizer' };
function organizationTypeForDb(value) {
  return ORGANIZATION_TYPE_DB[value] || value;
}

/** Pastikan slug unik; tambah akhiran angka bila sudah dipakai program lain. */
async function resolveExhibitionSlug(rawSlug, title, excludeId) {
  const base = slugify(rawSlug || title);
  let candidate = base;
  for (let i = 2; i <= 100; i += 1) {
    const { rows } = await db.query(
      `SELECT id FROM exhibitions WHERE slug = $1 AND ($2::text IS NULL OR id <> $2) LIMIT 1`,
      [candidate, excludeId || null],
    );
    if (rows.length === 0) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

async function switchAction(action, req) {
  const { body } = req;
  const auth = req.auth;

  switch (action) {
    // ══════════ EVENTS ══════════
    // Baca SEMUA event termasuk yang disembunyikan (`status = 'draft'`).
    // Halaman publik memakai GET /events yang memfilter draft; dashboard butuh
    // daftar lengkap supaya event tersembunyi tetap bisa dipilih dan
    // ditampilkan kembali. Dua channel tetap terpisah: route ini butuh sesi
    // staff (atau demo, read-only).
    case 'listEvents': {
      const { rows } = await db.query(
        `SELECT id, date_str, date_end, day, tanggal, jam, acara, lokasi, area_id, eo,
                pic, phone, keterangan, month, status, category, categories, priority,
                event_model, event_nominal, event_model_notes, source_draft_id, is_multi_day,
                day_time_slots, event_type, recurrence_group_id, is_recurring,
                poster_url, organization_id
         FROM events
         ORDER BY date_str ASC, jam ASC`,
      );
      // Demo = read-only, tapi PII tetap disamarkan (pola readRegistrations).
      const isDemo = auth.user?.role === DEMO_ROLE;
      const data = isDemo
        ? rows.map(r => ({ ...r, pic: maskName(r.pic), phone: maskPhone(r.phone) }))
        : rows;
      return { success: true, data };
    }

    case 'createEvent': {
      const data = body.data || {};
      const overrideConflicts = data.override_conflicts === true;
      if (!overrideConflicts) {
        const conflict = areaConflictPredicate(data.area_id ?? null, data.date_str, data.date_end ?? null, null);
        if (conflict) {
          const { rows: conflictRows } = await db.query(
            `SELECT COUNT(*)::int AS total,
                    COALESCE((SELECT name FROM event_areas WHERE id = $1), $1) AS area_name
             FROM events e
             WHERE ${conflict.where}`,
            conflict.params,
          );
          if (conflictRows[0]?.total > 0) {
            return {
              success: false,
              status: 400,
              error: `Bentrok jadwal: area ${conflictRows[0].area_name} sudah dipakai event lain pada rentang tanggal ini. Pindah tanggal, pindah area, atau periksa jadwal area.`,
            };
          }
        }
      }
      const { rows } = await db.query(
        // `status` di-INSERT sebagai 'published', bukan nilai dari client: event
        // yang dibuat lewat form admin sudah live, dan status temporal dihitung
        // dari tanggal (ADR 002). Flag 'draft' (disembunyikan dari halaman
        // publik) ditangani lewat updateEvent.
        `INSERT INTO events (date_str, date_end, day, tanggal, jam, lokasi, area_id, acara, eo, pic, phone,
                             keterangan, month, status, category, categories, priority, event_model, event_nominal,
                             event_model_notes, source_draft_id, is_multi_day, day_time_slots, event_type,
                             recurrence_group_id, is_recurring, poster_url, organization_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'published',$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
         RETURNING id`,
        [
          data.date_str, data.date_end ?? null, data.day ?? '', data.tanggal ?? '', data.jam ?? '',
          data.lokasi ?? '', data.area_id ?? null, data.acara, data.eo ?? '', data.pic ?? '',
          data.phone ?? '', data.keterangan ?? '', data.month ?? '',
          data.category ?? 'Umum', toTextArray(data.categories ?? []), data.priority ?? 'medium',
          data.event_model ?? '', data.event_nominal ?? '', data.event_model_notes ?? '',
          data.source_draft_id ?? '', data.is_multi_day ?? false,
          toJsonb(data.day_time_slots),
          data.event_type ?? 'single', data.recurrence_group_id ?? '', data.is_recurring ?? false,
          data.poster_url ?? null, data.organization_id ?? null,
        ],
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_event', 'event', id, {
        acara: data.acara,
        ...(overrideConflicts ? { overrideConflicts: true, areaId: data.area_id ?? null } : {}),
      }, req);
      return { success: true, id };
    }

    case 'updateEvent': {
      if (!body.id) return { success: false, error: 'Event belum terpilih. Pilih dulu eventnya lalu ulangi aksinya.' };
      const data = body.data || {};
      const keys = Object.keys(data);
      if (keys.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };

      const overrideConflicts = data.override_conflicts === true;
      const changesDateOrArea = keys.includes('date_str') || keys.includes('date_end') || keys.includes('area_id');
      if (changesDateOrArea && !overrideConflicts) {
        const { rows: currentRows } = await db.query(
          'SELECT date_str, date_end, area_id FROM events WHERE id = $1',
          [body.id],
        );
        const current = currentRows[0];
        // Baris hilang TIDAK boleh melewati guard diam-diam: tanpa ini cek konflik
        // di-skip lalu UPDATE 0 baris tetap dibalas sukses (QR/dua tab).
        if (!current) {
          return { success: false, error: 'Event ini tidak ada atau sudah dihapus. Muat ulang daftar event.' };
        }
        const effectiveDateStr = 'date_str' in data ? data.date_str : current.date_str;
        const effectiveDateEnd = 'date_end' in data ? (data.date_end || null) : current.date_end;
        const effectiveAreaId = 'area_id' in data ? (data.area_id ?? null) : current.area_id;
        const conflict = areaConflictPredicate(effectiveAreaId, effectiveDateStr, effectiveDateEnd, body.id);
        if (conflict) {
          const { rows: conflictRows } = await db.query(
            `SELECT COUNT(*)::int AS total,
                    COALESCE((SELECT name FROM event_areas WHERE id = $1), $1) AS area_name
             FROM events e
             WHERE ${conflict.where}`,
            conflict.params,
          );
          if (conflictRows[0]?.total > 0) {
            return {
              success: false,
              status: 400,
              error: `Bentrok jadwal: area ${conflictRows[0].area_name} sudah dipakai event lain pada rentang tanggal ini. Pindah tanggal, pindah area, atau periksa jadwal area.`,
            };
          }
        }
      }

      // Whitelist kolom yang boleh di-update (hindari overwrite PK/timestamp).
      // `status` SENGAJA TIDAK ada di sini: nilai temporal (upcoming/ongoing/past)
      // berasal dari tanggal (ADR 002), bukan dari client. Yang boleh ditulis
      // hanya flag lifecycle 'draft' — dilayani lewat `setDraftFlag` di bawah.
      const ALLOWED = new Set([
        'date_str', 'date_end', 'day', 'tanggal', 'jam', 'lokasi', 'area_id', 'acara', 'eo',
        'pic', 'phone', 'keterangan', 'month', 'category', 'categories', 'priority',
        'event_model', 'event_nominal', 'event_model_notes', 'source_draft_id', 'is_multi_day',
        'day_time_slots', 'event_type', 'recurrence_group_id', 'is_recurring', 'poster_url',
        'organization_id',
      ]);
      // Flag lifecycle event tetap bisa lewat updateEvent, tapi HANYA dua nilai
      // literal: 'draft' dan 'published'. Nilai temporal dari client
      // ('upcoming'/'ongoing'/'past') diabaikan — bukan dipetakan ke
      // 'published', karena menulis status temporal kembali menghidupkan
      // akar bug ini: filter SQL sempat salah membaca nilai basi tersebut.
      // Sumber kebenaran waktu tetap tanggal (ADR 002); status temporal di DB
      // dinormalisasi ke 'published' oleh migrasi.
      //
      // Dibandingkan `=== true` (bukan truthy) supaya key bawaan Object
      // ('constructor', 'toString') tidak pernah lolos sebagai nilai sah.
      const LIFECYCLE_STATES = { draft: true, published: true };
      const sets = [];
      const values = [];
      for (const key of keys) {
        if (key === 'status') {
          if (LIFECYCLE_STATES[data.status] !== true) continue;
          values.push(data.status);
          sets.push(`status = $${values.length}`);
          continue;
        }
        if (!ALLOWED.has(key)) continue;
        const value = (key === 'categories')
          ? toTextArray(data[key])
          : key === 'day_time_slots'
            ? toJsonb(data[key])
            : (data[key] ?? null);
        values.push(value);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      values.push(body.id);

      const { rowCount } = await db.query(`UPDATE events SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
      // Tanpa cek ini, event yang sudah hilang (QR/dua tab) dibalas sukses dan
      // admin mengira perubahannya tersimpan. Pola sama dengan deleteLetter.
      if (!rowCount) return { success: false, error: 'Event ini tidak ada atau sudah dihapus. Muat ulang daftar event.' };
      logActivity(auth.user, 'update_event', 'event', body.id, {
        fields: keys,
        ...(overrideConflicts ? { overrideConflicts: true } : {}),
      }, req);
      return { success: true };
    }

    case 'deleteEvent': {
      if (!body.id) return { success: false, error: 'Event belum terpilih. Pilih dulu eventnya lalu ulangi aksinya.' };
      // Baris DB dulu, objek R2 sesudah sukses: kalau DELETE gagal, file tidak
      // boleh sudah hilang dari storage. event_photos.event_id tidak ber-FK,
      // jadi baris foto milik event ini harus dihapus eksplisit agar tidak yatim.
      // Satu baris bisa milik event DAN album (createEventPhoto menerima
      // album_id): foto ber-album hanya dilepas dari event, tidak dihapus,
      // karena masih tampil di GET /albums/:slug.
      const outcome = await db.withTransaction(async (client) => {
        await client.query(
          `UPDATE event_photos SET event_id = ''
            WHERE event_id = $1 AND album_id IS NOT NULL AND album_id <> ''`,
          [body.id],
        );
        const { rows: photos } = await client.query(
          'DELETE FROM event_photos WHERE event_id = $1 RETURNING url',
          [body.id],
        );
        const deleted = await client.query('DELETE FROM events WHERE id = $1', [body.id]);
        return { photos, deleted: deleted?.rowCount };
      });
      if (!outcome.deleted) return { success: false, error: 'Event ini tidak ada atau sudah dihapus. Muat ulang daftar event.' };
      if (outcome.photos.length > 0) {
        await Promise.all(outcome.photos.map((p) => deleteR2File(p.url)));
      }
      logActivity(auth.user, 'delete_event', 'event', body.id, null, req);
      return { success: true };
    }

    case 'batchCreateEvents': {
      const rows = body.data;
      if (!Array.isArray(rows) || rows.length === 0) return { success: false, error: 'Daftar event yang dikirim kosong. Isi minimal satu event lalu simpan ulang.' };

      // Satu transaksi untuk SELURUH batch: kegagalan di baris ke-n tidak
      // boleh menyisakan separuh event terbit. Guard bentrok area per baris
      // berjalan DI DALAM transaksi, dan konflik melempar error supaya
      // withTransaction ROLLBACK total — bukan sekadar menyimpan separuh batch.
      let ids;
      try {
        ids = await db.withTransaction(async (client) => {
          const createdIds = [];
          for (let i = 0; i < rows.length; i++) {
            const data = rows[i];
            const overrideConflicts = data.override_conflicts === true;
            if (!overrideConflicts) {
              const conflict = areaConflictPredicate(data.area_id ?? null, data.date_str, data.date_end ?? null, null);
              if (conflict) {
                const { rows: conflictRows } = await client.query(
                  `SELECT COUNT(*)::int AS total,
                          COALESCE((SELECT name FROM event_areas WHERE id = $1), $1) AS area_name
                   FROM events e
                   WHERE ${conflict.where}`,
                  conflict.params,
                );
                if (conflictRows[0]?.total > 0) {
                  const err = new Error(
                    `Bentrok jadwal pada baris ke-${i + 1} ("${data.acara || ''}"): area ${conflictRows[0].area_name} sudah dipakai event lain pada rentang tanggal ini. Pindah tanggal, pindah area, atau kirim ulang dengan izin bentrok.`,
                  );
                  err.conflictGuard = true;
                  throw err;
                }
              }
            }
            const { rows: [created] } = await client.query(
              `INSERT INTO events (date_str, date_end, day, tanggal, jam, lokasi, area_id, acara, eo, pic, phone,
                                   keterangan, month, status, category, categories, priority, event_model, event_nominal,
                                   event_model_notes, source_draft_id, is_multi_day, day_time_slots, event_type,
                                   recurrence_group_id, is_recurring, poster_url, organization_id)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'published',$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
               RETURNING id`,
              [
                data.date_str, data.date_end ?? null, data.day ?? '', data.tanggal ?? '', data.jam ?? '',
                data.lokasi ?? '', data.area_id ?? null, data.acara, data.eo ?? '', data.pic ?? '',
                data.phone ?? '', data.keterangan ?? '', data.month ?? '',
                data.category ?? 'Umum', toTextArray(data.categories ?? []), data.priority ?? 'medium',
                data.event_model ?? '', data.event_nominal ?? '', data.event_model_notes ?? '',
                data.source_draft_id ?? '', data.is_multi_day ?? false,
                toJsonb(data.day_time_slots),
                data.event_type ?? 'single', data.recurrence_group_id ?? '', data.is_recurring ?? false,
                data.poster_url ?? null, data.organization_id ?? null,
              ],
            );
            if (created) createdIds.push(created.id);
          }
          return createdIds;
        });
      } catch (err) {
        if (err?.conflictGuard) {
          return { success: false, status: 400, error: err.message };
        }
        throw err;
      }

      logActivity(auth.user, 'batch_create_events', 'event', null, { count: ids.length }, req);
      return { success: true, results: ids.map((id) => ({ id })), count: ids.length };
    }

    case 'deleteRecurringSeries': {
      const groupId = body.groupId;
      if (!groupId) return { success: false, error: 'Seri event berulang belum terpilih. Muat ulang halaman lalu ulangi penghapusannya.' };
      const { rowCount } = await db.query('DELETE FROM events WHERE recurrence_group_id = $1', [groupId]);
      logActivity(auth.user, 'delete_recurring_series', 'event', groupId, { deletedCount: rowCount || 0 }, req);
      return { success: true, deletedCount: rowCount || 0 };
    }

    // ══════════ ANNUAL THEMES ══════════
    case 'createTheme': {
      const data = body.data || {};
      const { rows } = await db.query(
        `INSERT INTO annual_themes (name, date_start, date_end, color) VALUES ($1, $2, $3, $4) RETURNING id`,
        [data.name, data.date_start, data.date_end, data.color || '#6366f1'],
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_theme', 'theme', id, { name: data.name }, req);
      return { success: true, id };
    }

    case 'updateTheme': {
      if (!body.id) return { success: false, error: 'Tema belum terpilih. Pilih dulu temanya lalu ulangi aksinya.' };
      const data = body.data || {};
      const keys = Object.keys(data);
      if (keys.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      // Partial update: rentang gabungan dengan baris tersimpan harus valid
      // (mis. hanya date_end dikirim dan jatuh sebelum date_start lama).
      if ('date_start' in data || 'date_end' in data) {
        const { rows: curRows } = await db.query('SELECT date_start, date_end FROM annual_themes WHERE id = $1', [body.id]);
        const cur = curRows[0];
        if (!cur) return { status: 404, error: 'Tema ini tidak ada atau sudah dihapus. Muat ulang daftar tema.' };
        const nextStart = 'date_start' in data ? String(data.date_start ?? '') : String(cur.date_start ?? '');
        const nextEnd = 'date_end' in data ? String(data.date_end ?? '') : String(cur.date_end ?? '');
        if (nextStart && nextEnd && nextEnd < nextStart) {
          return { status: 400, error: 'Tanggal selesai tema tidak boleh sebelum tanggal mulai.' };
        }
      }
      const sets = [];
      const values = [];
      for (const key of keys) {
        if (!['name', 'date_start', 'date_end', 'color'].includes(key)) continue;
        values.push(data[key] ?? null);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      values.push(body.id);
      const updRes = await db.query(`UPDATE annual_themes SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
      if (updRes?.rowCount === 0) return { status: 404, error: 'Tema ini tidak ada atau sudah dihapus. Muat ulang daftar tema.' };
      logActivity(auth.user, 'update_theme', 'theme', body.id, null, req);
      return { success: true };
    }

    case 'deleteTheme': {
      if (!body.id) return { success: false, error: 'Tema belum terpilih. Pilih dulu temanya lalu ulangi aksinya.' };
      const delRes = await db.query('DELETE FROM annual_themes WHERE id = $1', [body.id]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Tema ini tidak ada atau sudah dihapus. Muat ulang daftar tema.' };
      logActivity(auth.user, 'delete_theme', 'theme', body.id, null, req);
      return { success: true };
    }

    // ══════════ DRAFT EVENTS (baca + alur terbit/hapus) ══════════
    case 'readDrafts': {
      // Riwayat memuat draft TERHAPUS juga: UI memilahnya ke draftHistory
      // dengan tombol restore. Tanpa ini restore mati setelah reload karena
      // baris terhapus tidak pernah kembali dari server.
      const { rows } = await db.query(
        `SELECT * FROM draft_events ORDER BY date_str ASC`,
      );
      // Demo = read-only: struktur draft boleh dilihat, identitas PIC tidak.
      if (req.auth?.user?.role === DEMO_ROLE) {
        return {
          success: true,
          data: rows.map(r => ({ ...r, pic: maskName(r.pic), phone: maskPhone(r.phone) })),
        };
      }
      return { success: true, data: rows };
    }

    case 'publishDraft': {
      const draftId = body.id;
      if (!draftId) return { success: false, error: 'Draft belum terpilih. Pilih dulu draftnya lalu ulangi aksinya.' };
      const { rows } = await db.query('SELECT * FROM draft_events WHERE id = $1 LIMIT 1', [draftId]);
      const draft = rows[0];
      if (!draft) return { success: false, error: 'Draft ini tidak ada atau sudah dihapus. Muat ulang daftar draft.' };
      // Hard forbid re-publish (T-002 / ADR 001).
      if (draft.published) return { success: false, error: 'Draft ini sudah diterbitkan sebelumnya dan tidak bisa diterbitkan lagi.' };
      if (draft.deleted) return { success: false, error: 'Draft ini sudah dihapus. Pulihkan dulu lewat aksi pulihkan draft.' };
      if (draft.progress !== 'confirm') return { success: false, error: 'Draft masih berstatus selain Konfirmasi. Ubah statusnya ke Konfirmasi dulu, lalu terbitkan.' };

      // INSERT event + tandai draft terbit HARUS satu transaksi. Sebelumnya dua
      // `db.query` terpisah: kalau UPDATE gagal setelah INSERT sukses, event
      // live sudah tampil sementara draft masih "belum terbit" → klik terbit
      // kedua membuat event duplikat.
      const didPublish = await db.withTransaction(async (client) => {
        // Kunci baris draft dan baca kolom terbaru di dalam transaksi agar
        // edit paralel sebelum FOR UPDATE tidak hilang dari event terbit.
        const { rows: locked } = await client.query(
          'SELECT * FROM draft_events WHERE id = $1 FOR UPDATE',
          [draftId],
        );
        const current = locked[0];
        if (!current || current.published || current.deleted || current.progress !== 'confirm') {
          return false;
        }
        const liveDraft = { ...draft, ...current };

        // Idempotency: event mungkin sudah ada dari percobaan sebelumnya.
        const { rows: existing } = await client.query('SELECT id FROM events WHERE source_draft_id = $1 LIMIT 1', [draftId]);
        if (existing[0]) {
          // Percobaan sebelumnya (atau API lama) bisa membuat event tanpa
          // tautan organisasi. Isi hanya bila masih kosong — jangan menimpa
          // tautan yang sengaja dipindahkan admin.
          if (liveDraft.organization_id) {
            await client.query(
              'UPDATE events SET organization_id = COALESCE(organization_id, $1) WHERE id = $2',
              [liveDraft.organization_id, existing[0].id],
            );
          }
        } else {
          await client.query(
            `INSERT INTO events (date_str, date_end, day, tanggal, jam, lokasi, area_id, acara, eo, pic, phone,
                                 keterangan, month, status, category, categories, priority, event_model, event_nominal,
                                 event_model_notes, source_draft_id, organization_id, is_multi_day, day_time_slots, event_type,
                                 recurrence_group_id, is_recurring)
             -- 'published' eksplisit: event hasil terbit adalah live (bukan draft).
             -- Kolom status sebelumnya diisi DEFAULT 'upcoming', yang karena tidak
             -- pernah diperbarui membuat semua 258 event produksi terkunci di sana.
             -- organization_id ikut disalin: Draft yang dibuat dari pendaftaran
             -- komunitas langsung menautkan event hasil terbit ke registrasi asal
             -- (tanpa langkah "Tautkan ke event" manual).
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'published',$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)`,
            [
              liveDraft.date_str, liveDraft.date_end, liveDraft.day, liveDraft.tanggal, liveDraft.jam, liveDraft.lokasi,
              liveDraft.area_id, liveDraft.acara, liveDraft.eo, liveDraft.pic, liveDraft.phone, liveDraft.keterangan,
              liveDraft.month, liveDraft.category, toTextArray(liveDraft.categories || []), liveDraft.priority,
              liveDraft.event_model, liveDraft.event_nominal, liveDraft.event_model_notes, draftId,
              liveDraft.organization_id || null,
              liveDraft.is_multi_day, toJsonb(liveDraft.day_time_slots),
              liveDraft.event_type, liveDraft.recurrence_group_id, liveDraft.is_recurring,
            ],
          );
        }

        await client.query('UPDATE draft_events SET published = true, published_at = NOW(), progress = $1 WHERE id = $2', ['confirm', draftId]);
        return true;
      });

      if (!didPublish) {
        return { success: false, error: 'Draft sudah diterbitkan atau statusnya berubah. Muat ulang daftar draft.' };
      }
      logActivity(auth.user, 'publish_draft', 'draft', draftId, { acara: draft.acara }, req);
      return { success: true };
    }

    case 'deleteDraft': {
      if (!body.id) return { success: false, error: 'Draft belum terpilih. Pilih dulu draftnya lalu ulangi aksinya.' };
      // ATOMIK: guard ada di WHERE, bukan SELECT-then-UPDATE — tanpa itu
      // publishDraft yang menang balapan di antara keduanya bisa membuat
      // draft yang baru terbit tetap terhapus (review tiket #38). rowCount 0
      // berarti salah satu: id tak ada, sudah dihapus, ATAU baru terbit;
      // SELECT diagnostik hanya dijalankan pada kegagalan untuk pesan jujur.
      const { rowCount } = await db.query(
        `UPDATE draft_events SET progress = 'cancel', deleted = true, deleted_at = NOW()
          WHERE id = $1 AND published IS NOT TRUE AND deleted IS NOT TRUE`,
        [body.id],
      );
      if (!rowCount) {
        const { rows: current } = await db.query(
          'SELECT published FROM draft_events WHERE id = $1 LIMIT 1',
          [body.id],
        );
        if (current[0]?.published) return { status: 400, error: 'Draft ini sudah diterbitkan — event-nya masih tayang. Draft terbit disimpan sebagai riwayat dan tidak bisa dihapus.' };
        return { status: 400, error: 'Draft ini tidak ada atau sudah dihapus. Muat ulang daftar draft.' };
      }
      logActivity(auth.user, 'delete_draft', 'draft', body.id, null, req);
      return { success: true };
    }

    case 'restoreDraft': {
      if (!body.id) return { success: false, error: 'Draft belum terpilih. Pilih dulu draftnya lalu ulangi aksinya.' };
      // Guard di WHERE: draft yang sudah terbit tidak boleh dipulihkan menjadi
      // draft biasa — riwayat terbit harus tetap utuh. `IS NOT TRUE` tahan NULL
      // (flag legacy nullable), sama seperti deleteDraft.
      const { rowCount } = await db.query(
        `UPDATE draft_events SET progress = 'draft', deleted = false, deleted_at = NULL WHERE id = $1 AND published IS NOT TRUE`,
        [body.id],
      );
      if (!rowCount) {
        const { rows: current } = await db.query(
          'SELECT published FROM draft_events WHERE id = $1 LIMIT 1',
          [body.id],
        );
        if (current[0]?.published) return { status: 400, error: 'Draft ini sudah diterbitkan — riwayat terbit tidak bisa dipulihkan menjadi draft biasa.' };
        return { status: 400, error: 'Draft ini tidak ada atau sudah dihapus. Muat ulang daftar draft.' };
      }
      logActivity(auth.user, 'restore_draft', 'draft', body.id, null, req);
      return { success: true };
    }

    // ══════════ DRAFT EVENTS (tulis) ══════════
    case 'createDraft': {
      const data = body.data || {};
      // `createDraft` adalah INSERT baru: nilai lifecycle yang sama dengan
      // DEFAULT kolom hanyalah sisa mapper klien (no-op), bukan percobaan
      // menulis flag. Yang berbeda (mis. `published: true`) tetap ditolak.
      const lifecycle = DRAFT_LIFECYCLE_COLUMNS.filter(
        (key) => key in data && lifecycleValueChanged(key, data[key], DRAFT_LIFECYCLE_DEFAULTS[key]),
      );
      if (lifecycle.length > 0) {
        return {
          success: false,
          status: 400,
          error: `Kolom ${lifecycle.join(', ')} hanya boleh diubah lewat aksi terbit/hapus/pulihkan draft.`,
        };
      }
      const columns = [];
      const values = [];
      for (const key of Object.keys(data)) {
        if (!DRAFT_COLUMNS.has(key)) continue;
        let value = data[key];
        if (key === 'categories') value = toTextArray(value);
        else if (key === 'day_time_slots') value = toJsonb(value);
        else if (key === 'organization_id') value = value || null;
        else if (value === undefined) value = null;
        values.push(value);
        columns.push(key);
      }
      if (columns.length === 0) return { success: false, error: 'Isian draft yang dikirim kosong. Isi minimal satu kolom lalu simpan ulang.' };
      const { rows } = await db.query(
        `INSERT INTO draft_events (${columns.join(', ')})
         VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
         RETURNING id`,
        values,
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_draft', 'draft', id, { acara: data.acara }, req);
      return { success: true, id };
    }

    case 'updateDraft': {
      if (!body.id) return { success: false, error: 'Draft belum terpilih. Pilih dulu draftnya lalu ulangi aksinya.' };
      const data = body.data || {};
      // Kontrak "tolak hanya bila berubah" — lihat lifecycleValueChanged.
      // Nilai lifecycle yang sama dengan baris saat ini diabaikan (bukan masuk
      // SET); yang berbeda ditolak 400 supaya draft tidak pernah "terbit" tanpa
      // baris `events`. Satu SELECT tambahan hanya terjadi bila payload memang
      // membawa kolom lifecycle (kasus SPA lama).
      const lifecycleKeys = DRAFT_LIFECYCLE_COLUMNS.filter((key) => key in data);
      if (lifecycleKeys.length > 0) {
        const { rows } = await db.query(
          'SELECT published, published_at, deleted, deleted_at FROM draft_events WHERE id = $1 LIMIT 1',
          [body.id],
        );
        const current = rows[0];
        if (!current) return { success: false, error: 'Draft ini tidak ada atau sudah dihapus. Muat ulang daftar draft.' };
        const changed = lifecycleKeys.filter(
          (key) => lifecycleValueChanged(key, data[key], current[key]),
        );
        if (changed.length > 0) {
          return {
            success: false,
            status: 400,
            error: `Kolom ${changed.join(', ')} hanya boleh diubah lewat aksi terbit/hapus/pulihkan draft.`,
          };
        }
      }
      const sets = [];
      const values = [];
      for (const key of Object.keys(data)) {
        if (!DRAFT_COLUMNS.has(key)) continue;
        let value = data[key];
        if (key === 'categories') value = toTextArray(value);
        else if (key === 'day_time_slots') value = toJsonb(value);
        else if (key === 'organization_id') value = value || null;
        else if (value === undefined) value = null;
        values.push(value);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      values.push(body.id);
      // Guard ATOMIK yang sama dengan deleteDraft: draft yang sudah terbit
      // adalah riwayat — datanya tidak boleh berubah, termasuk balapan dengan
      // publishDraft yang menang di antara SELECT lifecycle dan UPDATE ini.
      const { rowCount } = await db.query(
        `UPDATE draft_events SET ${sets.join(', ')} WHERE id = $${values.length} AND published IS NOT TRUE`,
        values,
      );
      if (!rowCount) {
        const { rows: current } = await db.query(
          'SELECT published FROM draft_events WHERE id = $1 LIMIT 1',
          [body.id],
        );
        if (current[0]?.published) return { status: 400, error: 'Draft ini sudah diterbitkan — riwayat terbit tidak bisa diubah lagi.' };
        return { status: 400, error: 'Draft ini tidak ada atau sudah dihapus. Muat ulang daftar draft.' };
      }
      // Hanya kolom yang benar-benar masuk SET — flag lifecycle no-op dari SPA
      // lama tidak ikut tercatat sebagai "perubahan".
      logActivity(auth.user, 'update_draft', 'draft', body.id, {
        fields: sets.map((set) => set.split(' = ')[0]),
      }, req);
      return { success: true };
    }

    // ══════════ SITE SETTINGS ══════════
    case 'updateSiteSettings': {
      if (!body.key) return { success: false, error: 'Pengaturan yang akan disimpan belum punya nama (key). Muat ulang halaman lalu coba lagi.' };
      await db.query(
        `INSERT INTO site_settings (key, value, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [body.key, toJsonb(body.value)],
      );
      logActivity(auth.user, 'update_site_settings', 'settings', body.key, null, req);
      return { success: true };
    }

    // ══════════ PHOTO ALBUMS ══════════
    case 'createAlbum': {
      const data = body.data || {};
      const ALBUM_COLUMNS = ['name', 'slug', 'description', 'event_date', 'cover_photo_url', 'sort_order', 'event_id', 'lokasi', 'theme_id'];
      const columns = [];
      const values = [];
      for (const key of ALBUM_COLUMNS) {
        if (data[key] === undefined) continue;
        values.push(data[key] === null ? null : data[key]);
        columns.push(key);
      }
      if (columns.length === 0) return { success: false, error: 'Isian album yang dikirim kosong. Isi minimal satu kolom lalu simpan ulang.' };
      const { rows } = await db.query(
        `INSERT INTO photo_albums (${columns.join(', ')})
         VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
         RETURNING id`,
        values,
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_album', 'album', id, { name: data.name }, req);
      return { success: true, id };
    }

    case 'deleteAlbum': {
      if (!body.id) return { success: false, error: 'Album belum terpilih. Pilih dulu albumnya lalu ulangi aksinya.' };
      // Baris DB dulu, SATU transaksi: foto + album. File R2 baru dihapus
      // setelah commit sukses (pola deleteNewsArticle). Urutan sebaliknya
      // meninggalkan file yatim setiap kali DELETE gagal, dan di sini
      // sebelumnya R2 dihapus di antara dua DELETE — album yang gagal dihapus
      // jadi rusak permanen (fotonya hilang dari storage, barisnya tetap ada).
      const outcome = await db.withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT url FROM event_photos WHERE album_id = $1',
          [body.id],
        );
        await client.query('DELETE FROM event_photos WHERE album_id = $1', [body.id]);
        const delAlbum = await client.query('DELETE FROM photo_albums WHERE id = $1', [body.id]);
        return { photos: rows, deleted: delAlbum?.rowCount };
      });
      if (outcome.deleted === 0) return { status: 404, error: 'Album ini tidak ada atau sudah dihapus. Muat ulang daftar album.' };
      if (outcome.photos.length > 0) {
        await Promise.all(outcome.photos.map((p) => deleteR2File(p.url)));
      }
      logActivity(auth.user, 'delete_album', 'album', body.id, null, req);
      return { success: true };
    }

    case 'setAlbumCover': {
      if (!body.id) return { success: false, error: 'Album belum terpilih. Pilih dulu albumnya lalu ulangi aksinya.' };
      // A-005: baca cover lama sebelum ditimpa, hapus dari R2 setelah DB sukses.
      const { rows: oldCoverRows } = await db.query(
        'SELECT cover_photo_url FROM photo_albums WHERE id = $1',
        [body.id],
      );
      const oldCover = oldCoverRows[0]?.cover_photo_url || '';
      const coverRes = await db.query(
        'UPDATE photo_albums SET cover_photo_url = $1 WHERE id = $2',
        [body.coverPhotoUrl || '', body.id],
      );
      if (coverRes?.rowCount === 0) return { status: 404, error: 'Album ini tidak ada atau sudah dihapus. Muat ulang daftar album.' };
      if (oldCover && oldCover !== body.coverPhotoUrl) {
        try { await deleteR2File(oldCover); } catch (e) { console.error('[setAlbumCover] R2 delete gagal:', oldCover, e.message); }
      }
      logActivity(auth.user, 'set_album_cover', 'album', body.id, { coverPhotoUrl: body.coverPhotoUrl }, req);
      return { success: true };
    }

    case 'createAlbumPhoto': {
      const data = body.data || {};
      if (!data.album_id) return { success: false, error: 'Album belum terpilih. Pilih dulu albumnya lalu ulangi aksinya.' };
      // sort_order = max album + 1 (mirror legacy: (max ?? -1) + 1 → foto pertama 0).
      const { rows: maxRows } = await db.query(
        'SELECT COALESCE(MAX(sort_order), -1) AS m FROM event_photos WHERE album_id = $1',
        [data.album_id],
      );
      const nextOrder = Number(maxRows[0]?.m ?? -1) + 1;
      const url = data.url;
      if (!url) return { success: false, error: 'Foto belum punya alamat (URL). Unggah ulang fotonya lalu simpan.' };
      const { rows } = await db.query(
        `INSERT INTO event_photos (url, caption, event_date, album_id, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, sort_order`,
        [
          url,
          data.caption !== undefined && data.caption !== null ? String(data.caption) : '',
          data.event_date ?? '',
          data.album_id,
          nextOrder,
        ],
      );
      const created = rows[0];
      logActivity(auth.user, 'create_album_photo', 'photo', created?.id || '', { album_id: data.album_id }, req);
      return { success: true, id: created?.id || '', sortOrder: created?.sort_order ?? nextOrder };
    }

    case 'deleteAlbumPhoto': {
      if (!body.id) return { success: false, error: 'Foto belum terpilih. Pilih dulu fotonya lalu ulangi aksinya.' };
      const { rows } = await db.query('SELECT url FROM event_photos WHERE id = $1', [body.id]);
      const delRes = await db.query('DELETE FROM event_photos WHERE id = $1', [body.id]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Foto ini tidak ada atau sudah dihapus. Muat ulang galeri foto.' };
      const deletedUrl = rows[0]?.url || '';
      if (deletedUrl) {
        await db.query("UPDATE photo_albums SET cover_photo_url = '' WHERE cover_photo_url = $1", [deletedUrl]);
      }
      if (deletedUrl) await deleteR2File(deletedUrl);
      logActivity(auth.user, 'delete_album_photo', 'photo', body.id, null, req);
      return { success: true };
    }

    case 'linkAlbumToEvent': {
      const albumId = body.id;
      const eventId = body.eventId;
      if (!albumId || !eventId) return { success: false, error: 'Album atau event belum terpilih. Pilih keduanya lalu ulangi penautannya.' };
      const linkRes = await db.query('UPDATE photo_albums SET event_id = $1 WHERE id = $2', [eventId, albumId]);
      if (linkRes?.rowCount === 0) return { status: 404, error: 'Album ini tidak ada atau sudah dihapus. Muat ulang daftar album.' };
      logActivity(auth.user, 'link_album_event', 'album', albumId, { event_id: eventId }, req);
      return { success: true };
    }

    // ══════════ EVENT PHOTOS ══════════
    case 'createEventPhoto': {
      const data = body.data || {};
      // sort_order = max global + 1 (mirror legacy: foto pertama 0).
      const { rows: maxRows } = await db.query(
        'SELECT COALESCE(MAX(sort_order), -1) AS m FROM event_photos',
      );
      const nextOrder = Number(maxRows[0]?.m ?? -1) + 1;
      const url = data.url;
      if (!url) return { success: false, error: 'Foto belum punya alamat (URL). Unggah ulang fotonya lalu simpan.' };
      const { rows } = await db.query(
        `INSERT INTO event_photos (url, caption, event_date, album_id, event_id, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, sort_order`,
        [
          url,
          data.caption !== undefined && data.caption !== null ? String(data.caption) : '',
          data.event_date ?? '',
          data.album_id ?? null,
          data.event_id ?? '',
          nextOrder,
        ],
      );
      const created = rows[0];
      logActivity(auth.user, 'create_event_photo', 'photo', created?.id || '', null, req);
      return { success: true, id: created?.id || '', sortOrder: created?.sort_order ?? nextOrder };
    }

    case 'deleteEventPhoto': {
      if (!body.id) return { success: false, error: 'Foto belum terpilih. Pilih dulu fotonya lalu ulangi aksinya.' };
      // Hapus baris DB dulu dengan RETURNING agar tidak pernah menghapus objek
      // R2 dari `body.url` arbitrer saat baris tidak ada atau ID palsu.
      const { rows } = await db.query('DELETE FROM event_photos WHERE id = $1 RETURNING url', [body.id]);
      if (!rows[0]) return { success: false, error: 'Foto ini tidak ada atau sudah dihapus. Muat ulang galeri foto.' };
      if (rows[0].url) {
        await db.query("UPDATE photo_albums SET cover_photo_url = '' WHERE cover_photo_url = $1", [rows[0].url]);
        await deleteR2File(rows[0].url);
      }
      logActivity(auth.user, 'delete_event_photo', 'photo', body.id, null, req);
      return { success: true };
    }

    case 'updateEventPhotoOrder': {
      const updates = body.data;
      if (!Array.isArray(updates)) return { success: false, error: 'Daftar foto yang dikirim tidak bisa dibaca server. Muat ulang halaman lalu coba lagi.' };
      // Satu transaksi: urutan antar-foto saling bergantung, separuh tersimpan
      // berarti urutan tampilan rusak/duplikat sampai ada simpan berikutnya.
      await db.withTransaction(async (client) => {
        for (const item of updates) {
          await client.query(
            'UPDATE event_photos SET sort_order = $1 WHERE id = $2',
            [item.sortOrder, item.id],
          );
        }
      });
      logActivity(auth.user, 'update_event_photo_order', 'photo', null, { count: updates.length }, req);
      return { success: true };
    }

    // ══════════ EVENT AREAS + FOTO AREA ══════════
    // Daftar area untuk admin: TANPA filter is_active. `GET /areas` publik
    // hanya mengirim area aktif (memang seharusnya), tapi modal admin memakai
    // endpoint itu juga — sehingga area yang disembunyikan lenyap dari daftar
    // pengelolanya sendiri dan tidak bisa diaktifkan kembali dari UI.
    case 'listEventAreas': {
      const [areas, photos] = await Promise.all([
        db.query('SELECT * FROM event_areas ORDER BY sort_order ASC, name ASC'),
        db.query('SELECT * FROM area_photos ORDER BY sort_order ASC'),
      ]);
      return { success: true, areas: areas.rows, photos: photos.rows };
    }

    case 'createEventArea': {
      const data = body.data || {};
      const columns = [];
      const values = [];
      for (const key of AREA_COLUMNS) {
        if (data[key] === undefined) continue;
        values.push(data[key] === null ? null : data[key]);
        columns.push(key);
      }
      if (columns.length === 0) return { success: false, error: 'Isian area yang dikirim kosong. Isi minimal satu kolom lalu simpan ulang.' };
      const { rows } = await db.query(
        `INSERT INTO event_areas (${columns.join(', ')})
         VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
         RETURNING id`,
        values,
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_event_area', 'event_area', id, { name: data.name }, req);
      return { success: true, id };
    }

    case 'updateEventArea': {
      if (!body.id) return { success: false, error: 'Area belum terpilih. Pilih dulu areanya lalu ulangi aksinya.' };
      const data = body.data || {};
      // A-005: cover lama dibaca sebelum update; file R2-nya dihapus best-effort
      // setelah commit bila cover diganti.
      let oldAreaCover = '';
      if ('cover_photo_url' in data) {
        const { rows: oldAreaRows } = await db.query(
          'SELECT cover_photo_url FROM event_areas WHERE id = $1',
          [body.id],
        );
        oldAreaCover = oldAreaRows[0]?.cover_photo_url || '';
      }
      const sets = [];
      const values = [];
      for (const key of Object.keys(data)) {
        if (!AREA_COLUMNS.has(key)) continue;
        values.push(data[key] === null || data[key] === undefined ? null : data[key]);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      values.push(body.id);
      await db.query(`UPDATE event_areas SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
      if (oldAreaCover && oldAreaCover !== data.cover_photo_url) {
        try { await deleteR2File(oldAreaCover); } catch (e) { console.error('[updateEventArea] R2 delete gagal:', oldAreaCover, e.message); }
      }
      logActivity(auth.user, 'update_event_area', 'event_area', body.id, { fields: Object.keys(data) }, req);
      return { success: true };
    }

    case 'deleteEventArea': {
      if (!body.id) return { success: false, error: 'Area belum terpilih. Pilih dulu areanya lalu ulangi aksinya.' };
      // Sama seperti deleteAlbum: hapus baris (foto + area) dalam satu
      // transaksi, file R2 hanya setelah commit. area_photos punya FK CASCADE,
      // tapi URL-nya harus dibaca SEBELUM barisnya hilang.
      const outcome = await db.withTransaction(async (client) => {
        const { rows } = await client.query(
          'SELECT url FROM area_photos WHERE area_id = $1',
          [body.id],
        );
        await client.query('DELETE FROM area_photos WHERE area_id = $1', [body.id]);
        const delArea = await client.query('DELETE FROM event_areas WHERE id = $1', [body.id]);
        return { photos: rows, deleted: delArea?.rowCount };
      });
      if (outcome.deleted === 0) return { status: 404, error: 'Area ini tidak ada atau sudah dihapus. Muat ulang daftar area.' };
      if (outcome.photos.length > 0) {
        await Promise.all(outcome.photos.map((p) => deleteR2File(p.url)));
      }
      logActivity(auth.user, 'delete_event_area', 'event_area', body.id, null, req);
      return { success: true };
    }

    case 'createAreaPhoto': {
      const data = body.data || {};
      if (!data.area_id) return { success: false, error: 'Area belum terpilih. Pilih dulu areanya lalu ulangi aksinya.' };
      const { rows: maxRows } = await db.query(
        'SELECT COALESCE(MAX(sort_order), -1) AS m FROM area_photos WHERE area_id = $1',
        [data.area_id],
      );
      const nextOrder = Number(maxRows[0]?.m ?? -1) + 1;
      const url = data.url;
      if (!url) return { success: false, error: 'Foto belum punya alamat (URL). Unggah ulang fotonya lalu simpan.' };
      const { rows } = await db.query(
        `INSERT INTO area_photos (area_id, url, caption, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id, sort_order`,
        [data.area_id, url, data.caption ?? '', nextOrder],
      );
      const created = rows[0];
      logActivity(auth.user, 'create_area_photo', 'photo', created?.id || '', { area_id: data.area_id }, req);
      return { success: true, id: created?.id || '', sortOrder: created?.sort_order ?? nextOrder };
    }

    case 'deleteAreaPhoto': {
      if (!body.id) return { success: false, error: 'Foto belum terpilih. Pilih dulu fotonya lalu ulangi aksinya.' };
      const { rows } = await db.query('SELECT url FROM area_photos WHERE id = $1', [body.id]);
      const delRes = await db.query('DELETE FROM area_photos WHERE id = $1', [body.id]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Foto area ini tidak ada atau sudah dihapus. Muat ulang foto area.' };
      const deletedUrl = rows[0]?.url || '';
      if (deletedUrl) {
        await db.query("UPDATE event_areas SET cover_photo_url = '' WHERE cover_photo_url = $1", [deletedUrl]);
      }
      if (deletedUrl) await deleteR2File(deletedUrl);
      logActivity(auth.user, 'delete_area_photo', 'photo', body.id, null, req);
      return { success: true };
    }

    case 'updateAreaPhotoOrder': {
      const updates = body.data;
      if (!Array.isArray(updates)) return { success: false, error: 'Daftar foto yang dikirim tidak bisa dibaca server. Muat ulang halaman lalu coba lagi.' };
      await db.withTransaction(async (client) => {
        for (const item of updates) {
          await client.query(
            'UPDATE area_photos SET sort_order = $1 WHERE id = $2',
            [item.sortOrder, item.id],
          );
        }
      });
      logActivity(auth.user, 'update_area_photo_order', 'photo', null, { count: updates.length }, req);
      return { success: true };
    }

    // ══════════ PEMETAAN LOKASI ══════════
    case 'getLocationMapping': {
      // Daftar distinct lokasi event yang belum dipetakan + yang sudah
      const { rows: eventRows } = await db.query(
        `SELECT lokasi, COUNT(*)::int AS event_count,
                COUNT(area_id)::int AS mapped_count,
                MIN(area_id) AS area_id
         FROM events WHERE trim(lokasi) <> '' GROUP BY lokasi
         ORDER BY COUNT(*) DESC`,
      );
      const { rows: draftRows } = await db.query(
        `SELECT lokasi, COUNT(*)::int AS draft_count,
                COUNT(area_id)::int AS mapped_count,
                MIN(area_id) AS area_id
         FROM draft_events WHERE trim(lokasi) <> '' GROUP BY lokasi
         ORDER BY COUNT(*) DESC`,
      );
      const draftMap = new Map(draftRows.map(r => [r.lokasi, { draftCount: r.draft_count, areaId: r.area_id || null }]));
      const list = eventRows.map(r => ({
        lokasi: r.lokasi,
        eventCount: r.event_count,
        draftCount: draftMap.get(r.lokasi)?.draftCount ?? 0,
        currentAreaId: r.area_id || draftMap.get(r.lokasi)?.areaId || null,
      }));
      // also include draft-only lokasi values
      for (const d of draftRows) {
        if (list.some(r => r.lokasi === d.lokasi)) continue;
        list.push({ lokasi: d.lokasi, eventCount: 0, draftCount: d.draft_count, currentAreaId: d.area_id || null });
      }
      return { success: true, data: list };
    }

    case 'applyLocationMapping': {
      const mappings = body.mappings;
      if (!Array.isArray(mappings) || mappings.length === 0) return { success: false, error: 'Daftar pemetaan yang dikirim kosong. Pilih minimal satu lokasi lalu terapkan.' };
      let updated = 0;
      let renamed = 0;

      // Satu transaksi untuk SEMUA mapping: panel ini menyimpan satu klik
      // pengguna yang bisa menyentuh puluhan baris events + draft_events. Bila
      // baris ke-n gagal, pemetaan sebelumnya tidak boleh tertinggal setengah
      // jadi (area event berubah tapi teks lokasi belum seragam).
      await db.withTransaction(async (client) => {
        for (const m of mappings) {
          if (!m.lokasi) continue;
          // 1) Set area_id untuk SEMUA baris berteks lokasi itu.
          //    Panel Pemetaan adalah tempat mengedit lokasi→area: baris yang sudah
          //    dipetakan pun ikut ditulis, agar memilih area lain benar-benar
          //    memindahkannya. Sebelumnya ada guard `area_id IS NULL` sehingga
          //    memilih area lain mengembalikan updated:0 (diam-diam tidak tersimpan) —
          //    persis keluhan "edit lokasi tidak bisa disave". Memindahkan satu event
          //    saja tetap lewat form edit event.
          if (m.areaId) {
            const { rowCount: eCount } = await client.query(
              'UPDATE events SET area_id = $1, updated_at = NOW() WHERE trim(lokasi) = $2',
              [m.areaId, m.lokasi],
            );
            const { rowCount: dCount } = await client.query(
              'UPDATE draft_events SET area_id = $1 WHERE trim(lokasi) = $2',
              [m.areaId, m.lokasi],
            );
            updated += (eCount || 0) + (dCount || 0);
          }
          // 2) Seragamkan teks lokasi (opsional). Menerapkan ke SEMUA baris dengan teks itu,
          //    termasuk yang sudah punya area_id — tujuannya memang menyeragamkan tampilan.
          const target = typeof m.targetLokasi === 'string' ? m.targetLokasi.trim() : '';
          if (target && target !== m.lokasi.trim()) {
            const { rowCount: eRename } = await client.query(
              'UPDATE events SET lokasi = $1, updated_at = NOW() WHERE trim(lokasi) = $2',
              [target, m.lokasi],
            );
            const { rowCount: dRename } = await client.query(
              'UPDATE draft_events SET lokasi = $1 WHERE trim(lokasi) = $2',
              [target, m.lokasi],
            );
            renamed += (eRename || 0) + (dRename || 0);
          }
        }
      });

      // Log setelah COMMIT — jangan mencatat perubahan yang di-rollback.
      logActivity(auth.user, 'apply_location_mapping', 'event', null, { updated, renamed, mappings: mappings.map(m => ({ l: m.lokasi, a: m.areaId, t: m.targetLokasi })) }, req);
      return { success: true, updated, renamed };
    }

    // ══════════ COMMUNITY REGISTRATIONS ══════════
    case 'linkRegistrationToEvent': {
      const registrationId = body.registrationId ?? '';
      const eventId = body.eventId ?? null;
      const unlinkEventId = body.unlinkEventId ?? null;

      if (eventId && unlinkEventId) {
        return { success: false, status: 400, error: 'Kirim salah satu: eventId atau unlinkEventId.' };
      }

      // eventId null TANPA unlinkEventId = lepas tautan massal (sah), bukan kesalahan.
      const { rows: regRows } = await db.query(
        'SELECT id, status FROM community_registrations WHERE id = $1',
        [registrationId],
      );
      if (!regRows[0]) {
        return {
          success: false,
          status: 400,
          error: 'Pendaftaran tidak ditemukan. Muat ulang daftar pendaftaran.',
        };
      }
      // Hanya organisasi yang sudah disetujui boleh menjadi pemilik event; UI
      // menyembunyikan panel taut untuk status lain, tapi request langsung tetap
      // harus ditolak di server.
      if (regRows[0].status !== 'approved') {
        return {
          success: false,
          status: 400,
          error: 'Registrasi ini belum disetujui. Setujui dulu sebelum menautkan ke event.',
        };
      }

      if (unlinkEventId) {
        // Unlink PER-EVENT: target satu event yang tertaut ke registrasi ini.
        // Verifikasi event ada dulu supaya id ngawur tidak dibalas sukses.
        const { rows: evRows } = await db.query('SELECT id FROM events WHERE id = $1', [unlinkEventId]);
        if (!evRows[0]) {
          return {
            success: false,
            status: 400,
            error: 'Event tidak ditemukan. Muat ulang daftar event.',
          };
        }
        const { rows: unlinked, rowCount } = await db.query(
          'UPDATE events SET organization_id = NULL WHERE id = $1 AND organization_id = $2 RETURNING id',
          [unlinkEventId, registrationId],
        );
        if (!rowCount) {
          return {
            success: false,
            status: 400,
            error: 'Event ini tidak tertaut ke registrasi ini. Muat ulang daftar.',
          };
        }
        logActivity(auth.user, 'link_registration_event', 'event', unlinkEventId, {
          registrationId,
          unlinkedEventIds: unlinked.map((row) => row.id),
        }, req);
        return { success: true };
      }

      if (eventId) {
        const { rows: evRows } = await db.query('SELECT id FROM events WHERE id = $1', [eventId]);
        if (!evRows[0]) {
          return {
            success: false,
            status: 400,
            error: 'Event tidak ditemukan. Muat ulang daftar event.',
          };
        }
        await db.query('UPDATE events SET organization_id = $1 WHERE id = $2', [registrationId, eventId]);
        logActivity(auth.user, 'link_registration_event', 'event', eventId, {
          registrationId,
          eventId,
        }, req);
      } else {
        // Unlink MASSAL (kompatibilitas lama): lepas semua tautan registrasi ini.
        // RETURNING id dipakai agar jejak audit menyebut event mana yang
        // benar-benar terlepas, bukan resource_id null.
        const { rows: unlinked, rowCount } = await db.query(
          'UPDATE events SET organization_id = NULL WHERE organization_id = $1 RETURNING id',
          [registrationId],
        );
        logActivity(auth.user, 'link_registration_event', 'event', null, {
          registrationId,
          unlinkedCount: rowCount || unlinked.length,
          unlinkedEventIds: unlinked.map((row) => row.id).slice(0, 20),
        }, req);
      }
      return { success: true };
    }

    // ══════════ COMMUNITY REGISTRATIONS ══════════
    case 'updateRegistrationStatus': {
      if (!body.id) return { success: false, error: 'Pendaftaran belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' };
      const updates = ['status'];
      const values = [body.status];
      if (body.adminNote !== undefined) {
        updates.push('admin_note');
        values.push(body.adminNote === null ? '' : body.adminNote);
      }
      values.push(body.id);
      const { rowCount } = await db.query(
        `UPDATE community_registrations SET ${updates.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${values.length}`,
        values,
      );
      // Pola sama dengan updateEvent/deleteEvent: baris yang sudah hilang
      // (QR/dua tab) tidak boleh dibalas sukses dan meninggalkan jejak log.
      if (!rowCount) return { success: false, error: 'Pendaftaran tidak ditemukan. Muat ulang daftar pendaftaran.' };
      logActivity(auth.user, 'update_registration_status', 'registration', body.id, { status: body.status }, req);
      return { success: true };
    }

    // ══════════ NEWS / BLOG ══════════
    case 'createNewsArticle': {
      const data = body.data || {};
      const columns = [];
      const values = [];
      for (const key of NEWS_COLUMNS) {
        if (data[key] === undefined) continue;
        values.push(data[key] === null ? null : data[key]);
        columns.push(key);
      }
      if (columns.length === 0) return { success: false, error: 'Isian berita yang dikirim kosong. Isi minimal satu kolom lalu simpan ulang.' };
      const { rows } = await db.query(
        `INSERT INTO news_articles (${columns.join(', ')})
         VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
         RETURNING id`,
        values,
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_news', 'news', id, { title: data.title }, req);
      return { success: true, id };
    }

    case 'updateNewsArticle': {
      if (!body.id) return { success: false, error: 'Artikel belum terpilih. Pilih dulu artikelnya lalu ulangi aksinya.' };
      const data = body.data || {};
      // A-005: cover lama dibaca sebelum update; file R2-nya dihapus best-effort
      // setelah commit bila cover diganti.
      let oldNewsCover = '';
      if ('cover_image_url' in data) {
        const { rows: oldNewsRows } = await db.query(
          'SELECT cover_image_url FROM news_articles WHERE id = $1',
          [body.id],
        );
        oldNewsCover = oldNewsRows[0]?.cover_image_url || '';
      }
      const sets = [];
      const values = [];
      for (const key of Object.keys(data)) {
        if (!NEWS_COLUMNS.has(key)) continue;
        let value = data[key] === null || data[key] === undefined ? null : data[key];
        if (key === 'status' && data.status === 'published') {
          // Terbitkan: set published_at (sekaligus hindari duplikat set kolom).
          value = data.status;
          sets.push(`${key} = $${values.length + 1}`);
          values.push(value);
          sets.push(`published_at = $${values.length + 1}`);
          values.push(new Date().toISOString());
          continue;
        }
        values.push(value);
        sets.push(`${key} = $${values.length}`);
      }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      values.push(body.id);
      const updRes = await db.query(`UPDATE news_articles SET ${sets.join(', ')} WHERE id = $${values.length}`, values);
      if (updRes?.rowCount === 0) return { status: 404, error: 'Artikel ini tidak ada atau sudah dihapus. Muat ulang daftar berita.' };
      if (oldNewsCover && oldNewsCover !== data.cover_image_url) {
        try { await deleteR2File(oldNewsCover); } catch (e) { console.error('[updateNewsArticle] R2 delete gagal:', oldNewsCover, e.message); }
      }
      logActivity(auth.user, 'update_news', 'news', body.id, { fields: Object.keys(data) }, req);
      return { success: true };
    }

    case 'deleteNewsArticle': {
      if (!body.id) return { success: false, error: 'Artikel belum terpilih. Pilih dulu artikelnya lalu ulangi aksinya.' };
      const { rows } = await db.query(
        'SELECT cover_image_url FROM news_articles WHERE id = $1',
        [body.id],
      );
      const delRes = await db.query('DELETE FROM news_articles WHERE id = $1', [body.id]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Artikel ini tidak ada atau sudah dihapus. Muat ulang daftar berita.' };
      if (rows[0]?.cover_image_url) await deleteR2File(rows[0].cover_image_url);
      logActivity(auth.user, 'delete_news', 'news', body.id, null, req);
      return { success: true };
    }

    // ══════════ SPONSORSHIP / PROPOSAL EVENT ══════════
    case 'setEventProposal': {
      const { eventId, fileUrl, fileName, mimeType } = body;
      if (!eventId || !fileUrl) return { success: false, error: 'Event atau berkas proposal belum terpilih. Pilih event dan unggah berkasnya dulu.' };
      // Hanya objek yang benar-benar berada di `${R2_PUBLIC_URL}/proposals/`
      // yang boleh diverifikasi/dibersihkan di sini — mencegah penyalahgunaan
      // delete-on-mismatch terhadap kunci bucket atau folder lain.
      const proposalKey = publicUrlToKey(fileUrl);
      if (!proposalKey || !proposalKey.startsWith('proposals/')) {
        return { status: 400, error: 'Berkas proposal harus diunggah ke folder proposals/.' };
      }
      // m-1 (audit): baca file lama sebelum upsert agar bisa dihapus dari R2.
      const { rows: existingRows } = await db.query(
        'SELECT file_url FROM event_proposals WHERE event_id = $1 LIMIT 1',
        [eventId],
      );
      const existingProp = existingRows[0] || null;

      // M-3: cap 20MB — HEAD object R2 SEBELUM upsert (ContentLength tidak
      // ditandatangani saat presign → verifikasi post-upload via HEAD).
      const head = await headR2File(fileUrl);
      if (!head.ok) {
        if (head.notFound) return { success: false, error: head.error };
        return { success: false, error: head.error };
      }
      if (head.contentLength <= 0) {
        await deleteR2File(fileUrl);
        return { success: false, error: 'Berkas proposal kosong. Unggah ulang berkas yang valid.' };
      }
      if (head.contentLength > MAX_PROPOSAL_BYTES) {
        // Bersihkan object yang terlalu besar, tolak referensinya.
        await deleteR2File(fileUrl);
        return { success: false, error: 'Ukuran berkas melebihi 20MB. Kompres atau kurangi isinya lalu unggah ulang.' };
      }

      // m-3 (audit): verifikasi magic bytes — isi harus cocok dengan tipe yang diklaim.
      try {
        const magic = await verifyMimeMagicBytes(fileUrl, mimeType);
        if (!magic.ok) {
          await deleteR2File(fileUrl);
          return { success: false, error: magic.error };
        }
      } catch (magicErr) {
        console.error('[setEventProposal] magic-bytes check failed:', fileUrl, magicErr.message);
        throw magicErr;
      }

      await db.query(
        `INSERT INTO event_proposals (event_id, file_url, file_name, mime_type, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (event_id) DO UPDATE SET
           file_url = EXCLUDED.file_url,
           file_name = EXCLUDED.file_name,
           mime_type = EXCLUDED.mime_type,
           updated_at = NOW()`,
        [eventId, fileUrl, fileName ?? '', mimeType ?? ''],
      );
      logActivity(auth.user, 'set_event_proposal', 'event', eventId, { file_name: fileName }, req);

      // m-1 (audit): hapus file lama dari R2 setelah ganti berhasil (best-effort).
      if (existingProp?.file_url && existingProp.file_url !== fileUrl) {
        await deleteR2File(existingProp.file_url);
      }
      return { success: true };
    }

    case 'deleteEventProposal': {
      if (!body.eventId) return { success: false, error: 'Event belum terpilih. Pilih dulu eventnya lalu ulangi aksinya.' };
      const { rows } = await db.query(
        'SELECT file_url FROM event_proposals WHERE event_id = $1 LIMIT 1',
        [body.eventId],
      );
      const existing = rows[0] || null;
      // m-2/F-24 (audit): hapus baris DB DULU; kegagalan DB tidak boleh
      // menghilangkan file R2 lebih awal. File hanya dihapus best-effort
      // setelah baris benar-benar hilang (pola deleteAlbumPhoto).
      const delRes = await db.query('DELETE FROM event_proposals WHERE event_id = $1', [body.eventId]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Proposal untuk event ini tidak ada atau sudah dihapus.' };
      if (existing?.file_url) {
        try {
          await deleteR2File(existing.file_url);
        } catch (delErr) {
          console.error('[deleteEventProposal] R2 delete failed:', existing.file_url, delErr.message);
        }
      }
      logActivity(auth.user, 'delete_event_proposal', 'event', body.eventId, null, req);
      return { success: true };
    }

    case 'updateSponsorLeadStatus': {
      if (!body.id) return { success: false, error: 'Data lead belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' };
      let updRes;
      if (body.internalNotes !== undefined) {
        updRes = await db.query(
          'UPDATE sponsor_leads SET status = $1, internal_notes = $2 WHERE id = $3',
          [body.status, body.internalNotes === null ? '' : String(body.internalNotes).slice(0, 2000), body.id],
        );
      } else {
        updRes = await db.query('UPDATE sponsor_leads SET status = $1 WHERE id = $2', [body.status, body.id]);
      }
      if (updRes?.rowCount === 0) return { status: 404, error: 'Data lead sponsor ini tidak ada atau sudah dihapus. Muat ulang daftar sponsor.' };
      logActivity(auth.user, 'update_sponsor_lead', 'sponsor_lead', body.id, { status: body.status }, req);
      return { success: true };
    }

    case 'deleteSponsorLead': {
      if (!body.id) return { success: false, error: 'Data lead belum terpilih. Pilih dulu datanya lalu ulangi aksinya.' };
      const delRes = await db.query('DELETE FROM sponsor_leads WHERE id = $1', [body.id]);
      if (delRes?.rowCount === 0) return { status: 404, error: 'Data lead sponsor ini tidak ada atau sudah dihapus. Muat ulang daftar sponsor.' };
      logActivity(auth.user, 'delete_sponsor_lead', 'sponsor_lead', body.id, null, req);
      return { success: true };
    }

    // ══════════ READ-ONLY (FrontendRest: dashboard butuh ini) ══════════
    case 'listNewsArticles': {
      const { rows } = await db.query(
        `SELECT id, title, slug, excerpt, content, cover_image_url, author, status, published_at, created_at, updated_at
         FROM news_articles ORDER BY created_at DESC`,
      );
      return { success: true, data: rows };
    }

    case 'listSponsorLeads': {
      const { rows } = await db.query(
        `SELECT sl.*, e.acara, e.date_str
         FROM sponsor_leads sl
         LEFT JOIN events e ON e.id = sl.event_id
         ORDER BY sl.created_at DESC`,
      );
      // Role demo hanya boleh melihat struktur, bukan identitas. Tanpa ini,
      // `sl.*` mengirim contact_name/phone/email mentah ke akun demo —
      // bandingkan extra.js:518 yang sudah menyamarkan email untuk /users.
      const isDemo = req.auth?.user?.role === DEMO_ROLE;
      const data = isDemo
        ? rows.map(r => ({
          ...r,
          contact_name: maskName(r.contact_name),
          phone: maskPhone(r.phone),
          email: maskEmail(r.email),
          // Teks bebas bisa memuat nama/telepon/email — samarkan pola PII di dalamnya.
          message: redactPiiText(r.message),
          internal_notes: redactPiiText(r.internal_notes),
        }))
        : rows;
      return { success: true, data };
    }

    case 'readRegistrations': {
      const { rows } = await db.query(
        `SELECT cr.*, ea.name AS preferred_area_name
         FROM community_registrations cr
         LEFT JOIN event_areas ea ON ea.id = cr.preferred_area_id
         ORDER BY cr.created_at DESC`,
      );
      // Sama seperti listSponsorLeads: demo = read-only, tapi PII tetap
      // disamarkan (pic/phone/email) alih-alih dikirim mentah. Payload
      // `type_specific_data` (JSONB) memuat blok kontak bersarang per jenis
      // pendaftar → disamarkan rekursif, bukan hanya kolom datar.
      const isDemo = req.auth?.user?.role === DEMO_ROLE;
      const data = isDemo
        ? rows.map(r => ({
          ...r,
          pic: maskName(r.pic),
          phone: maskPhone(r.phone),
          email: maskEmail(r.email),
          instagram: maskName(r.instagram),
          // URL lampiran proposal memuat dokumen berisi kontak pendaftar —
          // demo cukup tahu ada lampiran, bukan tautan mentahnya.
          proposal_file_url: r.proposal_file_url ? '***' : r.proposal_file_url,
          type_specific_data: maskPiiDeep(r.type_specific_data),
        }))
        : rows;
      return { success: true, data };
    }

    // ══════════ GENERATED LETTERS ══════════
    case 'listLetters': {
      const conds = body.includeArchived
        ? [`status IN ('active','archived')`]
        : [`status = 'active'`];
      const params = [];
      if (body.eventId) { params.push(body.eventId); conds.push(`event_id = $${params.length}`); }
      if (body.draftEventId) { params.push(body.draftEventId); conds.push(`draft_event_id = $${params.length}`); }
      // `docType` hidup di JSONB, bukan kolom: filter memakai ->>. Baris lama
      // tanpa kunci itu dianggap 'ske' lewat COALESCE (back-compat tanpa DDL).
      if (body.docType) {
        params.push(body.docType);
        conds.push(`COALESCE(letter_data->>'docType', 'ske') = $${params.length}`);
      }
      const { rows } = await db.query(
        `SELECT id, event_id, draft_event_id, letter_data, pdf_url, created_at, created_by, status
         FROM generated_letters WHERE ${conds.join(' AND ')} ORDER BY created_at DESC`,
        params,
      );
      // Demo: PDF mentah tidak dikirim (isinya identik dengan letter_data tapi
      // tidak bisa disamarkan), dan PII di dalam letter_data — termasuk blok
      // bersarang — disamarkan rekursif. `id`/`pdf_url` juga tidak dikirim:
      // keduanya bisa dipakai membuka GET /letters/:id yang publik dan
      // mengembalikan letter_data tanpa masking.
      if (req.auth?.user?.role === DEMO_ROLE) {
        return {
          success: true,
          data: rows.map(r => ({
            event_id: r.event_id,
            draft_event_id: r.draft_event_id,
            letter_data: maskPiiDeep(r.letter_data),
            created_at: r.created_at,
            created_by: r.created_by,
            status: r.status,
            pdf_base64: null,
          })),
        };
      }
      return { success: true, data: rows };
    }

    case 'createLetter': {
      // Atribusi TIDAK boleh datang dari body: klien yang mengirim createdBy
      // milik user lain akan memalsukan jejak audit. Sumber tunggal = sesi.
      const createdBy = auth.user?.id || null;
      // Nomor surat dihasilkan klien (`suggestNumber` dari daftar yang ada),
      // jadi dua admin yang menyimpan hampir bersamaan bisa mendapat nomor
      // sama. Kunci advisory per (tipe, nomor) di dalam transaksi menyerialkan
      // pengecekan + INSERT; nomor yang masih aktif ditolak 409, nomor dari
      // surat yang sudah dihapus (soft delete) boleh dipakai ulang.
      const nomorSurat = String(body.letterData?.nomorSurat || '').trim();
      const docType = String(body.letterData?.docType || '').trim();
      const outcome = await db.withTransaction(async (client) => {
        if (nomorSurat) {
          await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`generated-letter:${docType}:${nomorSurat}`]);
          const { rows: dup } = await client.query(
            `SELECT id FROM generated_letters
              WHERE status <> 'deleted'
                AND letter_data->>'nomorSurat' = $1
                AND COALESCE(letter_data->>'docType', '') = $2
              LIMIT 1`,
            [nomorSurat, docType],
          );
          if (dup.length > 0) return { conflict: true };
        }
        const { rows } = await client.query(
          `INSERT INTO generated_letters (event_id, draft_event_id, letter_data, pdf_base64, pdf_url, created_by)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
          [
            body.eventId || null,
            body.draftEventId || null,
            JSON.stringify(body.letterData),
            body.pdfBase64 || null,
            body.pdfUrl || null,
            createdBy,
          ],
        );
        return { row: rows[0] };
      });
      if (outcome.conflict) {
        return { status: 409, error: 'Nomor surat ini sudah dipakai surat lain yang masih aktif. Pilih nomor berikutnya lalu simpan ulang.' };
      }
      const row = outcome.row;
      logActivity(auth.user, 'create_letter', 'generated_letter', row?.id || null, { eventId: body.eventId }, req);
      return { success: true, data: row };
    }

    case 'updateLetter': {
      const sets = [];
      const params = [];
      const u = body.updates || {};
      if ('letterData' in u) { params.push(JSON.stringify(u.letterData)); sets.push(`letter_data = $${params.length}`); }
      if ('pdfUrl' in u) { params.push(u.pdfUrl || null); sets.push(`pdf_url = $${params.length}`); }
      if ('pdfBase64' in u) { params.push(u.pdfBase64 || null); sets.push(`pdf_base64 = $${params.length}`); }
      if ('status' in u) { params.push(u.status); sets.push(`status = $${params.length}`); }
      params.push(body.id);
      const { rows } = await db.query(
        `UPDATE generated_letters SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
        params,
      );
      if (!rows[0]) return { success: false, error: 'Surat ini tidak ada atau sudah dihapus. Muat ulang daftar surat.' };
      logActivity(auth.user, 'update_letter', 'generated_letter', body.id, { fields: Object.keys(u) }, req);
      return { success: true, data: rows[0] };
    }

    case 'deleteLetter': {
      // Soft delete — mirror legacy supabase update({status:'deleted'}).
      const { rowCount } = await db.query(
        `UPDATE generated_letters SET status = 'deleted' WHERE id = $1`,
        [body.id],
      );
      if (!rowCount) return { success: false, error: 'Surat ini tidak ada atau sudah dihapus. Muat ulang daftar surat.' };
      logActivity(auth.user, 'delete_letter', 'generated_letter', body.id, null, req);
      return { success: true };
    }

    // ══════════ PAMERAN (Casual Leasing) ══════════
    case 'listExhibitions': {
      const { rows } = await db.query(
        `SELECT e.*, COALESCE(a.total, 0)::int AS activation_count
         FROM exhibitions e
         LEFT JOIN (
           SELECT exhibition_id, COUNT(*) AS total
           FROM exhibition_activations GROUP BY exhibition_id
         ) a ON a.exhibition_id = e.id
         ORDER BY e.date_start DESC`,
      );
      // Demo: nama PIC leasing/marcomm disamarkan (bukan dihapus — struktur
      // tetap terbaca, identitas tidak).
      if (req.auth?.user?.role === DEMO_ROLE) {
        return {
          success: true,
          data: rows.map(r => ({ ...r, leasing_pic: maskName(r.leasing_pic), marcomm_pic: maskName(r.marcomm_pic) })),
        };
      }
      return { success: true, data: rows };
    }

    case 'listExhibitionActivations': {
      const { rows } = await db.query(
        `SELECT ea.event_id, ea.exhibition_id, e.acara, e.date_str, e.date_end, e.jam, e.lokasi, e.eo
         FROM exhibition_activations ea
         JOIN events e ON e.id = ea.event_id
         ORDER BY e.date_str ASC`,
      );
      return { success: true, data: rows };
    }

    case 'createExhibition': {
      const d = body.data;
      const slug = await resolveExhibitionSlug(d.slug, d.title, null);
      const status = d.publication === 'published' && d.status === 'draft' ? 'open' : d.status;
      const { rows } = await db.query(
        `INSERT INTO exhibitions (title, slug, subtitle, program_type, theme, description, location,
                                  date_start, date_end, schedule_note, target_audience,
                                  looking_for_summary, looking_for_tags, benefits, cover_image_url,
                                  collaboration_brief, leasing_pic, marcomm_pic, publication, status,
                                  is_featured, accepting_applications, default_organization_type, form_config)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
         RETURNING id`,
        [
          d.title, slug, d.subtitle, d.programType, d.theme, d.description, d.location,
          d.dateStart, d.dateEnd, d.scheduleNote, d.targetAudience,
          d.lookingForSummary, toTextArray(d.lookingForTags), toJsonb(d.benefits), d.coverImageUrl,
          d.collaborationBrief, d.leasingPic, d.marcommPic, d.publication, status,
          d.isFeatured, d.acceptingApplications, organizationTypeForDb(d.defaultOrganizationType), toJsonb(d.formConfig),
        ],
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_exhibition', 'exhibition', id, { title: d.title }, req);
      return { success: true, id };
    }

    case 'updateExhibition': {
      const d = body.data;
      // Cek cepat API (pesan ramah) — trigger trg_exhibitions_period_guard
      // tetap jadi penjamin bila balapan dengan update tanggal event.
      const { rows: outside } = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM exhibition_activations ea
         JOIN events e ON e.id = ea.event_id
         WHERE ea.exhibition_id = $1
           AND (${safeDate('e.date_str')} < $2::date OR COALESCE(${safeDate('e.date_end::text')}, ${safeDate('e.date_str')}) > $3::date)`,
        [body.id, d.dateStart, d.dateEnd],
      );
      if ((outside[0]?.total || 0) > 0) {
        return { success: false, error: 'Periode baru membuat event aktivasi berada di luar pameran. Lepas atau ubah jadwal aktivasi terlebih dahulu.' };
      }
      const slug = await resolveExhibitionSlug(d.slug, d.title, body.id);
      const status = d.publication === 'published' && d.status === 'draft' ? 'open' : d.status;
      const { rowCount } = await db.query(
        `UPDATE exhibitions SET title = $1, slug = $2, subtitle = $3, program_type = $4,
                                theme = $5, description = $6, location = $7,
                                date_start = $8, date_end = $9, schedule_note = $10,
                                target_audience = $11, looking_for_summary = $12,
                                looking_for_tags = $13, benefits = $14, cover_image_url = $15,
                                collaboration_brief = $16, leasing_pic = $17, marcomm_pic = $18,
                                publication = $19, status = $20, is_featured = $21,
                                accepting_applications = $22, default_organization_type = $23,
                                form_config = $24
         WHERE id = $25`,
        [
          d.title, slug, d.subtitle, d.programType, d.theme, d.description, d.location,
          d.dateStart, d.dateEnd, d.scheduleNote, d.targetAudience, d.lookingForSummary,
          toTextArray(d.lookingForTags), toJsonb(d.benefits), d.coverImageUrl, d.collaborationBrief,
          d.leasingPic, d.marcommPic, d.publication, status, d.isFeatured,
          d.acceptingApplications, organizationTypeForDb(d.defaultOrganizationType), toJsonb(d.formConfig), body.id,
        ],
      );
      if (!rowCount) return { success: false, error: 'Pameran ini tidak ada atau sudah dihapus. Muat ulang daftar pameran.' };
      logActivity(auth.user, 'update_exhibition', 'exhibition', body.id, { title: d.title }, req);
      return { success: true };
    }

    case 'deleteExhibition': {
      const { rows: linked } = await db.query(
        `SELECT COUNT(*)::int AS total FROM exhibition_activations WHERE exhibition_id = $1`,
        [body.id],
      );
      if ((linked[0]?.total || 0) > 0) {
        return { success: false, error: 'Pameran ini masih menautkan event aktivasi. Lepas tautannya dulu, baru hapus pameran.' };
      }
      // Simpan cover dulu untuk dibersihkan dari R2 setelah baris terhapus.
      const { rows: coverRows } = await db.query(
        'SELECT cover_image_url FROM exhibitions WHERE id = $1',
        [body.id],
      );
      const { rowCount } = await db.query('DELETE FROM exhibitions WHERE id = $1', [body.id]);
      if (!rowCount) return { success: false, error: 'Pameran ini tidak ada atau sudah dihapus. Muat ulang daftar pameran.' };
      const coverUrl = coverRows[0]?.cover_image_url;
      if (coverUrl) await deleteR2File(coverUrl);
      logActivity(auth.user, 'delete_exhibition', 'exhibition', body.id, null, req);
      return { success: true };
    }

    case 'setExhibitionPublication': {
      const { rows: current } = await db.query(
        `SELECT status, (date_end >= (now() AT TIME ZONE 'Asia/Jakarta')::date) AS date_active
         FROM exhibitions WHERE id = $1`,
        [body.id],
      );
      const program = current[0];
      if (!program) return { success: false, error: 'Program ini tidak ada atau sudah dihapus. Muat ulang daftar program.' };
      if (body.published && ['completed', 'archived'].includes(program.status)) {
        return { success: false, status: 400, error: 'Program yang sudah selesai atau diarsipkan tidak bisa ditayangkan lagi.' };
      }
      if (body.published && !program.date_active) {
        return { success: false, status: 400, error: 'Tanggal program sudah lewat. Perpanjang tanggal selesai dulu, lalu tayangkan kembali.' };
      }
      const nextStatus = body.published && program.status === 'draft' ? 'open' : program.status;
      const nextPublication = body.published ? 'published' : 'draft';
      await db.query(
        'UPDATE exhibitions SET publication = $1, status = $2, updated_at = now() WHERE id = $3',
        [nextPublication, nextStatus, body.id],
      );
      logActivity(auth.user, 'set_exhibition_publication', 'exhibition', body.id, { publication: nextPublication }, req);
      return { success: true };
    }

    case 'listExhibitionLeads': {
      const params = [];
      let where = '';
      if (body.exhibitionId) { params.push(body.exhibitionId); where = `WHERE exhibition_id = $1`; }
      const { rows } = await db.query(
        `SELECT * FROM exhibition_leads ${where} ORDER BY created_at DESC`,
        params,
      );
      // Demo: kontak pemohon disamarkan (pola readRegistrations/listSponsorLeads).
      if (req.auth?.user?.role === DEMO_ROLE) {
        return {
          success: true,
          data: rows.map(r => ({
            ...r,
            contact_name: maskName(r.contact_name),
            phone: maskPhone(r.phone),
            email: maskEmail(r.email),
            social_media_handle: r.social_media_handle ? '•••' : '',
          })),
        };
      }
      return { success: true, data: rows };
    }

    case 'updateExhibitionLead': {
      const { rowCount } = await db.query(
        `UPDATE exhibition_leads SET
           status = COALESCE($1, status),
           internal_notes = COALESCE($2, internal_notes),
           public_activity_title = COALESCE($3, public_activity_title),
           public_activity_summary = COALESCE($4, public_activity_summary),
           is_public_agenda = COALESCE($5, is_public_agenda),
           reviewed_by = CASE WHEN $1 IS NULL OR $1 = 'submitted' THEN reviewed_by ELSE $6 END,
           reviewed_at = CASE WHEN $1 IS NULL OR $1 = 'submitted' THEN reviewed_at ELSE NOW() END
         WHERE id = $7`,
        [
          body.status ?? null,
          body.internalNotes ?? null,
          body.publicActivityTitle ?? null,
          body.publicActivitySummary ?? null,
          typeof body.isPublicAgenda === 'boolean' ? body.isPublicAgenda : null,
          auth.user?.id ?? null,
          body.id,
        ],
      );
      if (!rowCount) return { success: false, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
      // Catatan: approve TIDAK membuat event (ADR 003) — penjadwalan tetap eksplisit.
      logActivity(auth.user, 'update_exhibition_lead', 'exhibition_lead', body.id, { status: body.status ?? null }, req);
      return { success: true };
    }

    case 'linkExhibitionActivation': {
      const { rows } = await db.query(
        `SELECT x.date_start, x.date_end, e.id AS event_id, e.acara,
                ${safeDate('e.date_str')} AS event_start,
                COALESCE(${safeDate('e.date_end::text')}, ${safeDate('e.date_str')}) AS event_end
         FROM exhibitions x, events e
         WHERE x.id = $1 AND e.id = $2`,
        [body.exhibitionId, body.eventId],
      );
      const pair = rows[0];
      if (!pair) return { success: false, error: 'Pameran atau event yang dipilih tidak ada. Muat ulang halaman lalu pilih ulang datanya.' };
      // Tanggal event tak bisa di-cast (bukan YYYY-MM-DD) → tolak eksplisit,
      // bukan membandingkan null (yang dulu berarti lolos dari guard).
      if (pair.event_start == null) return { success: false, status: 400, error: 'Tanggal event tidak bisa dibaca (bukan format YYYY-MM-DD). Perbaiki tanggal event dulu, lalu tautkan.' };
      if (String(pair.event_start) < String(pair.date_start) || String(pair.event_end) > String(pair.date_end)) {
        return { success: false, error: 'Tanggal event di luar rentang tanggal pameran. Geser tanggal event atau rentang pameran.' };
      }
      const { rows: existing } = await db.query(
        'SELECT exhibition_id FROM exhibition_activations WHERE event_id = $1 LIMIT 1',
        [body.eventId],
      );
      if (existing[0] && existing[0].exhibition_id !== body.exhibitionId) {
        return { success: false, error: 'Event ini sudah ditautkan ke pameran lain. Lepas tautannya di sana dulu.' };
      }
      await db.query(
        `INSERT INTO exhibition_activations (event_id, exhibition_id) VALUES ($1, $2)
         ON CONFLICT (event_id) DO NOTHING`,
        [body.eventId, body.exhibitionId],
      );
      logActivity(auth.user, 'link_exhibition_activation', 'exhibition', body.exhibitionId, { eventId: body.eventId }, req);
      return { success: true };
    }

    case 'unlinkExhibitionActivation': {
      const { rowCount } = await db.query(
        'DELETE FROM exhibition_activations WHERE event_id = $1',
        [body.eventId],
      );
      if (!rowCount) return { success: false, error: 'Tautan aktivasi ini tidak ada atau sudah dilepas. Muat ulang daftar pameran.' };
      logActivity(auth.user, 'unlink_exhibition_activation', 'event', body.eventId, null, req);
      return { success: true };
    }

    // ── Slot tanggal agenda aktivasi ─────────────────────────────────
    case 'listExhibitionSlots': {
      const params = [];
      let where = '';
      if (body.exhibitionId) { params.push(body.exhibitionId); where = 'WHERE exhibition_id = $1'; }
      const { rows } = await db.query(
        `SELECT * FROM exhibition_slots ${where}
         ORDER BY slot_date ASC, start_time ASC`,
        params,
      );
      return { success: true, data: rows };
    }

    case 'createExhibitionSlot': {
      const d = body.data;
      const { rows } = await db.query(
        `INSERT INTO exhibition_slots
           (exhibition_id, slot_date, start_time, end_time, zone_name, capacity, slot_status, public_note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING id`,
        [body.exhibitionId, d.slotDate, d.startTime, d.endTime, d.zoneName, d.capacity, d.slotStatus, d.publicNote],
      );
      const id = rows[0]?.id || '';
      logActivity(auth.user, 'create_exhibition_slot', 'exhibition', body.exhibitionId, { slotDate: d.slotDate }, req);
      return { success: true, id };
    }

    case 'updateExhibitionSlot': {
      const d = body.data;
      const { rowCount } = await db.query(
        `UPDATE exhibition_slots
         SET slot_date = $1, start_time = $2, end_time = $3, zone_name = $4,
             capacity = $5, slot_status = $6, public_note = $7
         WHERE id = $8`,
        [d.slotDate, d.startTime, d.endTime, d.zoneName, d.capacity, d.slotStatus, d.publicNote, body.id],
      );
      if (!rowCount) return { success: false, error: 'Slot tanggal ini tidak ada atau sudah dihapus. Muat ulang daftar slot.' };
      logActivity(auth.user, 'update_exhibition_slot', 'exhibition_slot', body.id, { slotDate: d.slotDate }, req);
      return { success: true };
    }

    case 'deleteExhibitionSlot': {
      const { rows: used } = await db.query(
        'SELECT COUNT(*)::int AS total FROM exhibition_leads WHERE slot_id = $1',
        [body.id],
      );
      if ((used[0]?.total || 0) > 0) {
        return { success: false, error: 'Slot ini sudah dipakai pengajuan. Tutup slotnya (status Ditutup) alih-alih menghapus.' };
      }
      const { rowCount } = await db.query('DELETE FROM exhibition_slots WHERE id = $1', [body.id]);
      if (!rowCount) return { success: false, error: 'Slot tanggal ini tidak ada atau sudah dihapus. Muat ulang daftar slot.' };
      logActivity(auth.user, 'delete_exhibition_slot', 'exhibition_slot', body.id, null, req);
      return { success: true };
    }

    case 'generateExhibitionSlots': {
      const d = body.data;
      const { rows: programRows } = await db.query(
        'SELECT date_start, date_end FROM exhibitions WHERE id = $1',
        [body.exhibitionId],
      );
      const program = programRows[0];
      if (!program) return { success: false, error: 'Program tidak ditemukan. Muat ulang halaman lalu coba lagi.' };
      const { rows } = await db.query(
        `INSERT INTO exhibition_slots
           (exhibition_id, slot_date, start_time, end_time, zone_name, capacity, slot_status)
         SELECT $1, d::date, $2::time, $3::time, $4, $5, 'open'
         FROM generate_series($6::date, $7::date, INTERVAL '1 day') AS d
         WHERE EXTRACT(DOW FROM d) = 0
         ON CONFLICT (exhibition_id, slot_date, start_time) DO NOTHING
         RETURNING id`,
        [body.exhibitionId, d.startTime, d.endTime, d.zoneName, d.capacity, program.date_start, program.date_end],
      );
      logActivity(auth.user, 'generate_exhibition_slots', 'exhibition', body.exhibitionId, { created: rows.length }, req);
      return { success: true, created: rows.length };
    }

    case 'publishCollaborationToEvent': {
      // Atomik + terserialkan: baca lead (FOR UPDATE) → INSERT event →
      // UPDATE lead → INSERT aktivasi dalam satu transaksi. Dua klik paralel
      // tidak boleh membuat dua event, dan kegagalan di tengah tidak boleh
      // meninggalkan event yatim.
      const outcome = await db.withTransaction(async (client) => {
        const { rows } = await client.query(
          `SELECT l.id, l.exhibition_id, l.organization_name, l.contact_name, l.phone,
                  l.public_activity_title, l.public_activity_summary, l.proposal,
                  l.synced_event_id, l.status,
                  x.title AS program_title, x.location AS program_location, x.date_start,
                  s.slot_date, s.start_time, s.end_time, s.zone_name
           FROM exhibition_leads l
           JOIN exhibitions x ON x.id = l.exhibition_id
           LEFT JOIN exhibition_slots s ON s.id = l.slot_id
           WHERE l.id = $1
           FOR UPDATE OF l`,
          [body.id],
        );
        const lead = rows[0];
        if (!lead) return { success: false, error: 'Pengajuan tidak ditemukan. Muat ulang daftar pengajuan.' };
        if (lead.synced_event_id) return { success: true, id: lead.synced_event_id, alreadyPublished: true };
        if (!['approved', 'scheduled'].includes(lead.status)) {
          return {
            status: 400,
            error: 'Hanya pengajuan berstatus Disetujui atau Terjadwal yang dapat diterbitkan ke jadwal event.',
          };
        }

        const dateStr = String(lead.slot_date || lead.date_start);
        const [dy, dm, dd] = dateStr.split('-').map(Number);
        const dtUtc = (dy && dm && dd) ? new Date(Date.UTC(dy, dm - 1, dd)) : null;
        const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const derivedDay = dtUtc ? (HARI_ID[dtUtc.getUTCDay()] ?? '') : '';
        const derivedMonth = dtUtc ? (BULAN_ID[dtUtc.getUTCMonth()] ?? '') : '';
        const derivedTanggal = dtUtc ? `${dtUtc.getUTCDate()} ${derivedMonth} ${dtUtc.getUTCFullYear()}` : dateStr;
        const title = lead.public_activity_title || `${lead.organization_name} di ${lead.program_title}`;
        const timeLabel = lead.start_time
          ? `${String(lead.start_time).slice(0, 5)} - ${String(lead.end_time || '').slice(0, 5)} WIB`
          : '';
        const { rows: created } = await client.query(
          `INSERT INTO events (date_str, date_end, jam, lokasi, acara, eo, keterangan,
                               status, category, poster_url, day, tanggal, month)
           VALUES ($1,$1,$2,$3,$4,$5,$6,'published','Kolaborasi',NULL,$7,$8,$9)
           RETURNING id`,
          [
            dateStr,
            timeLabel,
            lead.zone_name ? `${lead.zone_name} - ${lead.program_location}` : lead.program_location,
            title,
            lead.organization_name,
            lead.public_activity_summary || lead.proposal || '',
            derivedDay,
            derivedTanggal,
            derivedMonth,
          ],
        );
        const eventId = created[0]?.id || '';
        await client.query(
          `UPDATE exhibition_leads SET synced_event_id = $1, is_public_agenda = true,
                  status = CASE WHEN status IN ('approved', 'scheduled') THEN 'scheduled' ELSE status END
           WHERE id = $2`,
          [eventId, body.id],
        );
        await client.query(
          `INSERT INTO exhibition_activations (event_id, exhibition_id) VALUES ($1, $2)
           ON CONFLICT (event_id) DO NOTHING`,
          [eventId, lead.exhibition_id],
        );
        return { success: true, id: eventId };
      });

      if (!outcome.success) return outcome;
      if (!outcome.alreadyPublished) {
        logActivity(auth.user, 'publish_collaboration_event', 'exhibition_lead', body.id, { eventId: outcome.id }, req);
      }
      return outcome.alreadyPublished
        ? { success: true, id: outcome.id, alreadyPublished: true }
        : { success: true, id: outcome.id };
    }

    // ══════════ KOLABORASI TENANT ══════════
    case 'listTenantEventProposals': {
      const { rows } = await db.query(
        `SELECT * FROM tenant_event_proposals ORDER BY created_at DESC`,
      );
      // Demo = read-only, tapi PII tetap disamarkan (pola readRegistrations /
      // listSponsorLeads): struktur boleh dilihat, identitas PIC tidak.
      const isDemo = req.auth?.user?.role === DEMO_ROLE;
      const data = isDemo
        ? rows.map(r => ({
          ...r,
          contact_name: maskName(r.contact_name),
          phone: maskPhone(r.phone),
          email: maskEmail(r.email),
          // Dokumen proposal berisi kontak tenant — jangan bocorkan URL-nya
          // ke akun demo, cukup penanda bahwa lampiran ada.
          proposal_file_url: r.proposal_file_url ? '***' : r.proposal_file_url,
        }))
        : rows;
      return { success: true, data };
    }

    case 'updateTenantEventProposal': {
      // Kolom ditulis lewat SET tetap (whitelist manual) — bukan spread body,
      // supaya key asing tidak pernah bisa jadi nama kolom.
      const sets = [];
      const values = [];
      if (body.status !== undefined) { values.push(body.status); sets.push(`status = $${values.length}`); }
      if (body.internalNotes !== undefined) { values.push(body.internalNotes); sets.push(`internal_notes = $${values.length}`); }
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      sets.push('updated_at = NOW()');
      values.push(body.id);

      const { rowCount } = await db.query(
        `UPDATE tenant_event_proposals SET ${sets.join(', ')} WHERE id = $${values.length}`,
        values,
      );
      if (!rowCount) return { success: false, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
      logActivity(auth.user, 'update_tenant_event_proposal', 'tenant_event_proposal', body.id, { status: body.status }, req);
      return { success: true };
    }

    case 'deleteTenantEventProposal': {
      const { rows } = await db.query(
        'SELECT proposal_file_url FROM tenant_event_proposals WHERE id = $1 LIMIT 1',
        [body.id],
      );
      const { rowCount } = await db.query('DELETE FROM tenant_event_proposals WHERE id = $1', [body.id]);
      if (!rowCount) return { success: false, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
      if (rows[0]?.proposal_file_url) await deleteR2File(rows[0].proposal_file_url);
      logActivity(auth.user, 'delete_tenant_event_proposal', 'tenant_event_proposal', body.id, null, req);
      return { success: true };
    }

    // ══════════ PARTISIPASI TENANT (open booth & voucher) ══════════
    case 'listTenantParticipations': {
      const { rows } = await db.query(
        `SELECT * FROM tenant_participations ORDER BY created_at DESC`,
      );
      // Demo = read-only, tapi PII tetap disamarkan (pola listTenantEventProposals).
      // Sengaja HANYA demo: `viewer` adalah staf mall yang memantau antrean
      // (AGENTS.md), jadi kontak tenant justru dibutuhkan untuk ditindaklanjuti.
      // Demo adalah akun pameran, bukan staf.
      const isDemo = req.auth?.user?.role === DEMO_ROLE;
      const data = isDemo
        ? rows.map(r => ({ ...r, contact_name: maskName(r.contact_name), phone: maskPhone(r.phone), email: maskEmail(r.email) }))
        : rows;
      return { success: true, data };
    }

    case 'updateTenantParticipation': {
      // Kolom ditulis lewat SET tetap (whitelist manual) — bukan spread body,
      // supaya key asing tidak pernah bisa jadi nama kolom. Koreksi isian (K10)
      // memakai field yang sama dengan form publik.
      if (body.boothStart !== undefined || body.boothEnd !== undefined) {
        const { rows } = await db.query(
          'SELECT booth_start, booth_end FROM tenant_participations WHERE id = $1', [body.id],
        );
        const current = rows[0];
        if (!current) return { status: 404, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
        const start = body.boothStart !== undefined ? body.boothStart : current.booth_start;
        const end = body.boothEnd !== undefined ? body.boothEnd : current.booth_end;
        if (start && end && end < start) {
          return { status: 400, error: 'Tanggal selesai booth tidak boleh sebelum tanggal mulai' };
        }
      }
      const sets = [];
      const values = [];
      const push = (column, value) => { values.push(value); sets.push(`${column} = $${values.length}`); };
      if (body.status !== undefined) push('status', body.status);
      if (body.internalNotes !== undefined) push('internal_notes', body.internalNotes);
      if (body.boothArea !== undefined) push('booth_area', body.boothArea);
      if (body.boothStart !== undefined) push('booth_start', body.boothStart === '' ? null : body.boothStart);
      if (body.boothEnd !== undefined) push('booth_end', body.boothEnd === '' ? null : body.boothEnd);
      if (body.boothSize !== undefined) push('booth_size', body.boothSize);
      if (body.boothProducts !== undefined) push('booth_products', body.boothProducts);
      if (body.boothScheme !== undefined) push('booth_scheme', body.boothScheme);
      if (body.boothNeeds !== undefined) push('booth_needs', body.boothNeeds);
      if (body.voucherType !== undefined) push('voucher_type', body.voucherType);
      if (body.voucherTerms !== undefined) push('voucher_terms', body.voucherTerms);
      if (body.voucherQuota !== undefined) push('voucher_quota', body.voucherQuota);
      if (body.voucherFormat !== undefined) push('voucher_format', body.voucherFormat);
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      sets.push('updated_at = NOW()');
      values.push(body.id);

      const { rowCount } = await db.query(
        `UPDATE tenant_participations SET ${sets.join(', ')} WHERE id = $${values.length}`,
        values,
      );
      if (!rowCount) return { success: false, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
      logActivity(auth.user, 'update_tenant_participation', 'tenant_participation', body.id, { status: body.status }, req);
      return { success: true };
    }

    case 'deleteTenantParticipation': {
      const { rowCount } = await db.query('DELETE FROM tenant_participations WHERE id = $1', [body.id]);
      if (!rowCount) return { success: false, error: 'Pengajuan ini tidak ada atau sudah dihapus. Muat ulang daftar pengajuan.' };
      logActivity(auth.user, 'delete_tenant_participation', 'tenant_participation', body.id, null, req);
      return { success: true };
    }

    // ── Opsi form partisipasi (dikelola admin) ──────────────────────
    // Skema/ukuran booth, jenis/format voucher: tambah, ubah label/urutan,
    // matikan/nyalakan, hapus. Value = slug yang tersimpan di pengajuan;
    // menghapus opsi TIDAK menyentuh data pengajuan (nilai lama tetap terbaca).
    case 'listTenantParticipationOptions': {
      const { rows } = await db.query(
        `SELECT id, "group", value, label, sort_order, is_active, created_at, updated_at
         FROM tenant_participation_options
         ORDER BY "group" ASC, sort_order ASC, label ASC`,
      );
      return { success: true, data: rows };
    }

    case 'createTenantParticipationOption': {
      const { rows } = await db.query(
        `INSERT INTO tenant_participation_options ("group", value, label, sort_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id, "group", value, label, sort_order, is_active`,
        [body.group, body.value, body.label, body.sortOrder ?? 0],
      );
      logActivity(auth.user, 'create_tenant_participation_option', 'tenant_participation_option', rows[0]?.id, { group: body.group, value: body.value }, req);
      return { success: true, data: rows[0] };
    }

    case 'updateTenantParticipationOption': {
      // SET tetap (whitelist manual) — label, urutan, saklar aktif. `value`
      // dan `group` sengaja tidak bisa diubah: keduanya tertaut ke data
      // pengajuan yang sudah tersimpan.
      const sets = [];
      const values = [];
      const push = (column, value) => { values.push(value); sets.push(`${column} = $${values.length}`); };
      if (body.label !== undefined) push('label', body.label);
      if (body.sortOrder !== undefined) push('sort_order', body.sortOrder);
      if (body.isActive !== undefined) push('is_active', body.isActive);
      if (sets.length === 0) return { success: false, error: 'Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.' };
      sets.push('updated_at = NOW()');
      values.push(body.id);

      const { rowCount } = await db.query(
        `UPDATE tenant_participation_options SET ${sets.join(', ')} WHERE id = $${values.length}`,
        values,
      );
      if (!rowCount) return { success: false, error: 'Opsi ini tidak ada atau sudah dihapus. Muat ulang daftar opsi.' };
      logActivity(auth.user, 'update_tenant_participation_option', 'tenant_participation_option', body.id, { isActive: body.isActive }, req);
      return { success: true };
    }

    case 'deleteTenantParticipationOption': {
      const { rowCount } = await db.query('DELETE FROM tenant_participation_options WHERE id = $1', [body.id]);
      if (!rowCount) return { success: false, error: 'Opsi ini tidak ada atau sudah dihapus. Muat ulang daftar opsi.' };
      logActivity(auth.user, 'delete_tenant_participation_option', 'tenant_participation_option', body.id, null, req);
      return { success: true };
    }

    // ══════════ INSIGHT CERDAS — narasi AI (opsional) ══════════
    case 'getInsightNarrative': {
      if (!isAiEnabled()) {
        // Tidak dikonfigurasi = bukan error; klien menyembunyikan blok ringkasan.
        return { success: true, enabled: false, summary: null };
      }

      // Kuota harian per user: API AI berbayar per panggilan. Dihitung dari
      // activity_logs (sudah dicatat di bawah), bukan state di memori, supaya
      // tetap berlaku setelah container restart. Batas hari memakai WIB
      // (konvensi repo), bukan tengah malam UTC: created_at TIMESTAMPTZ
      // dibandingkan dengan awal hari Jakarta yang dikonversi balik ke timestamptz.
      const DAILY_AI_LIMIT = 50;
      const { rows: quotaRows } = await db.query(
        `SELECT COUNT(*)::int AS used FROM activity_logs
          WHERE user_id = $1 AND action = 'insight_narrative'
            AND created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'`,
        [auth.user?.id || null],
      );
      if ((quotaRows[0]?.used || 0) >= DAILY_AI_LIMIT) {
        return { success: false, error: `Kuota ringkasan AI hari ini sudah habis (${DAILY_AI_LIMIT} panggilan). Coba lagi besok.` };
      }

      const result = await generateInsightNarrative(body.insights);
      if (result.ok) {
        logActivity(auth.user, 'insight_narrative', 'ai', null, { count: body.insights.length }, req);
      }
      return { success: true, enabled: true, summary: result.ok ? result.summary : null };
    }

    default:
      return { success: false, error: `Aksi tidak dikenal: ${action}` };
  }
}

export default router;
