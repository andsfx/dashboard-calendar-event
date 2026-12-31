/**
 * Server-side action payload validation (zod) — port persis api/_lib/schemas.js.
 * Mirrors critical schemas dari src/lib/schemas.ts. Tetap sinkron saat
 * menambah aksi admin baru.
 */
import { z } from 'zod';
import { EXHIBITION_ACTION_SCHEMAS } from './exhibitionSchemas.js';
import { TENANT_PROPOSAL_ACTION_SCHEMAS } from './tenantProposalSchemas.js';
import { TENANT_PARTICIPATION_ACTION_SCHEMAS, TENANT_PARTICIPATION_OPTION_ACTION_SCHEMAS } from './tenantParticipationSchemas.js';

/**
 * Tanggal kalender ISO `YYYY-MM-DD` yang benar-benar ada (A-007).
 * `date_str` di Postgres bertipe TEXT, jadi tanpa guard nilai seperti
 * '12 Juli 2026' atau '2026-02-31' lolos zod dan rusak saat di-parse
 * klien/date picker. String kosong/whitespace sengaja dibiarkan lolos
 * agar field opsional yang dikosongkan tetap bisa disimpan.
 */
const isoDateString = z.string().superRefine((value, ctx) => {
  const v = value.trim();
  if (v === '') return;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) {
    ctx.addIssue({ code: 'custom', message: 'Isi tanggal dengan format YYYY-MM-DD, mis. 2026-07-12.' });
    return;
  }
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    ctx.addIssue({ code: 'custom', message: 'Tanggal ini tidak ada di kalender. Periksa bulan dan hari-nya.' });
  }
});
const themeDateString = z.string().trim().pipe(isoDateString)
  .refine((value) => value !== '', 'Tanggal tema belum diisi.');

const prioritySchema = z.enum(['high', 'medium', 'low']);

/**
 * Snapshot PDF surat (base64) untuk `createLetter`/`updateLetter`.
 * Cap 2 MB per dokumen: PDF SKE/SIK normal ± 30 KB, jadi batas ini hanya
 * menolak payload raksasa yang membengkakkan `generated_letters` dan
 * respons API. Pesan sengaja berbahasa Indonesia karena tampil ke user.
 */
export const LETTER_PDF_BASE64_MAX = 2 * 1024 * 1024;
const letterPdfBase64Schema = z
  .string()
  .max(LETTER_PDF_BASE64_MAX, 'PDF surat terlalu besar. Maksimal 2 MB per dokumen.')
  .nullish();
const eventModelSchema = z.enum(['', 'free', 'bayar', 'support']);
const eventTypeSchema = z.enum(['single', 'multi_day', 'recurring']);
const dayTimeSlotSchema = z.object({ date: z.string(), jam: z.string() });

/** Metadata ruang opsional — null berarti admin belum memastikannya. */
const eventAreaCapacitySchema = z.number()
  .int('Kapasitas harus bilangan bulat.')
  .positive('Kapasitas minimal 1 orang.')
  .max(2147483647, 'Kapasitas melebihi batas data.')
  .nullable()
  .optional();
/** Enum sengaja tanpa coerce: "Indoor"/"indoor " harus ditolak, bukan ditebak. */
const eventAreaSpaceTypeSchema = z.enum(['indoor', 'outdoor'], {
  message: 'Tipe ruang harus indoor atau outdoor.',
}).nullable().optional();

const createEventDataSchema = z.object({
  date_str: isoDateString.refine((v) => v.trim() !== '', 'Tanggal event belum diisi. Isi dulu ya.'),
  date_end: isoDateString.nullable().optional(),
  day: z.string().optional().default(''),
  tanggal: z.string().optional().default(''),
  jam: z.string().optional().default(''),
  lokasi: z.string().optional().default(''),
  area_id: z.string().nullable().optional(),
  acara: z.string().min(1, 'Nama acara belum diisi. Isi dulu ya.'),
  eo: z.string().optional().default(''),
  pic: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  keterangan: z.string().optional().default(''),
  month: z.string().optional().default(''),
  category: z.string().optional().default(''),
  categories: z.array(z.string()).optional().default([]),
  priority: prioritySchema.optional().default('medium'),
  event_model: eventModelSchema.optional().default(''),
  event_nominal: z.string().optional().default(''),
  event_model_notes: z.string().optional().default(''),
  status: z.string().optional(),
  source_draft_id: z.string().optional(),
  is_multi_day: z.boolean().optional(),
  day_time_slots: z.array(dayTimeSlotSchema).nullable().optional(),
  event_type: eventTypeSchema.optional(),
  recurrence_group_id: z.string().optional(),
  is_recurring: z.boolean().optional(),
  poster_url: z.string().nullable().optional(),
}).passthrough();

/**
 * Patch tipe skalar untuk schema passthrough (`updateEvent`/`updateDraft`/
 * `createDraft`). Tanpa ini, salah tipe (mis. `priority: 3` atau
 * `categories: "x"`) lolos zod dan baru tertangkap Postgres sebagai SQLSTATE
 * generik. Field tak dikenal tetap lewat (passthrough) — whitelist kolom di
 * routes/admin.js tetap penjaga terakhir.
 */
const scalarPatch = {
  date_str: isoDateString.optional(),
  date_end: isoDateString.nullable().optional(),
  day: z.string().optional(),
  tanggal: z.string().optional(),
  jam: z.string().optional(),
  lokasi: z.string().optional(),
  area_id: z.string().nullable().optional(),
  acara: z.string().optional(),
  eo: z.string().optional(),
  pic: z.string().optional(),
  phone: z.string().optional(),
  keterangan: z.string().optional(),
  month: z.string().optional(),
  category: z.string().optional(),
  categories: z.array(z.string()).optional(),
  priority: prioritySchema.optional(),
  event_model: eventModelSchema.optional(),
  event_nominal: z.string().optional(),
  event_model_notes: z.string().optional(),
  is_multi_day: z.boolean().optional(),
  day_time_slots: z.array(dayTimeSlotSchema).nullable().optional(),
  event_type: eventTypeSchema.optional(),
  recurrence_group_id: z.string().optional(),
  is_recurring: z.boolean().optional(),
  poster_url: z.string().nullable().optional(),
};

const eventPatchSchema = z.object(scalarPatch).passthrough();
const draftPatchSchema = z.object({
  ...scalarPatch,
  organization_id: z.string().nullable().optional(),
}).passthrough();

const ACTION_SCHEMAS = {
  listEvents: z.object({ action: z.literal('listEvents') }),
  createEvent: z.object({ action: z.literal('createEvent'), data: createEventDataSchema }),
  updateEvent: z.object({ action: z.literal('updateEvent'), id: z.string().min(1), data: eventPatchSchema }),
  deleteEvent: z.object({ action: z.literal('deleteEvent'), id: z.string().min(1) }),
  batchCreateEvents: z.object({ action: z.literal('batchCreateEvents'), data: z.array(createEventDataSchema).min(1).max(500) }),
  deleteRecurringSeries: z.object({ action: z.literal('deleteRecurringSeries'), groupId: z.string().min(1) }),
  createDraft: z.object({ action: z.literal('createDraft'), data: draftPatchSchema }),
  updateDraft: z.object({ action: z.literal('updateDraft'), id: z.string().min(1), data: draftPatchSchema }),
  deleteDraft: z.object({ action: z.literal('deleteDraft'), id: z.string().min(1) }),
  publishDraft: z.object({ action: z.literal('publishDraft'), id: z.string().min(1) }),
  restoreDraft: z.object({ action: z.literal('restoreDraft'), id: z.string().min(1) }),
  readDrafts: z.object({ action: z.literal('readDrafts') }),
  createTheme: z.object({
    action: z.literal('createTheme'),
    data: z.object({
      name: z.string().trim().min(1, 'Nama tema belum diisi.'),
      date_start: themeDateString,
      date_end: themeDateString,
      color: z.string().trim().min(1, 'Warna tema belum diisi.'),
    }).passthrough().refine((v) => v.date_end >= v.date_start, {
      message: 'Tanggal selesai tema tidak boleh sebelum tanggal mulai.',
      path: ['date_end'],
    }),
  }),
  updateTheme: z.object({
    action: z.literal('updateTheme'),
    id: z.string().min(1),
    data: z.object({
      name: z.string().trim().min(1, 'Nama tema belum diisi.').optional(),
      date_start: themeDateString.optional(),
      date_end: themeDateString.optional(),
      color: z.string().trim().min(1, 'Warna tema belum diisi.').optional(),
    }).passthrough().refine((v) => !v.date_start || !v.date_end || v.date_end >= v.date_start, {
      message: 'Tanggal selesai tema tidak boleh sebelum tanggal mulai.',
      path: ['date_end'],
    }),
  }),
  deleteTheme: z.object({ action: z.literal('deleteTheme'), id: z.string().min(1) }),
  updateSiteSettings: z.object({ action: z.literal('updateSiteSettings'), key: z.string().min(1), value: z.unknown() }),
  createAlbum: z.object({ action: z.literal('createAlbum'), data: z.object({ name: z.string().min(1) }).passthrough() }),
  deleteAlbum: z.object({ action: z.literal('deleteAlbum'), id: z.string().min(1) }),
  setAlbumCover: z.object({ action: z.literal('setAlbumCover'), id: z.string().min(1), coverPhotoUrl: z.string() }),
  createAlbumPhoto: z.object({
    action: z.literal('createAlbumPhoto'),
    data: z.object({ url: z.string().min(1), album_id: z.string().min(1) }).passthrough(),
  }),
  deleteAlbumPhoto: z.object({ action: z.literal('deleteAlbumPhoto'), id: z.string().min(1) }),
  linkAlbumToEvent: z.object({ action: z.literal('linkAlbumToEvent'), id: z.string().min(1), eventId: z.string().min(1) }),
  updateEventPhotoOrder: z.object({
    action: z.literal('updateEventPhotoOrder'),
    data: z.array(z.object({ id: z.string(), sortOrder: z.number() })),
  }),
  createEventPhoto: z.object({
    action: z.literal('createEventPhoto'),
    data: z.object({ url: z.string().min(1) }).passthrough(),
  }),
  deleteEventPhoto: z.object({ action: z.literal('deleteEventPhoto'), id: z.string().min(1), url: z.string().optional() }),
  readRegistrations: z.object({ action: z.literal('readRegistrations') }),
  createEventArea: z.object({
    action: z.literal('createEventArea'),
    data: z.object({
      name: z.string().min(1, 'Nama area belum diisi. Tulis namanya.'),
      capacity: eventAreaCapacitySchema,
      space_type: eventAreaSpaceTypeSchema,
    }).passthrough(),
  }),
  updateEventArea: z.object({
    action: z.literal('updateEventArea'),
    id: z.string().min(1),
    data: z.object({
      capacity: eventAreaCapacitySchema,
      space_type: eventAreaSpaceTypeSchema,
    }).passthrough(),
  }),
  deleteEventArea: z.object({ action: z.literal('deleteEventArea'), id: z.string().min(1) }),
  createAreaPhoto: z.object({
    action: z.literal('createAreaPhoto'),
    data: z.object({ url: z.string().min(1), area_id: z.string().min(1) }).passthrough(),
  }),
  deleteAreaPhoto: z.object({ action: z.literal('deleteAreaPhoto'), id: z.string().min(1) }),
  updateAreaPhotoOrder: z.object({
    action: z.literal('updateAreaPhotoOrder'),
    data: z.array(z.object({ id: z.string(), sortOrder: z.number() })),
  }),
  getLocationMapping: z.object({ action: z.literal('getLocationMapping') }),
  listEventAreas: z.object({ action: z.literal('listEventAreas') }),
  applyLocationMapping: z.object({
    action: z.literal('applyLocationMapping'),
    mappings: z.array(z.object({
      lokasi: z.string().min(1),
      areaId: z.string().min(1).optional(),
      /** Teks lokasi pengganti (opsional) — menyeragamkan ejaan. */
      targetLokasi: z.string().min(1).optional(),
    }).refine(m => Boolean(m.areaId) || Boolean(m.targetLokasi), {
      message: 'Setiap pemetaan perlu area tujuan atau teks lokasi pengganti. Isi salah satu.',
    })).min(1).max(1000),
  }),
  linkRegistrationToEvent: z.object({
    action: z.literal('linkRegistrationToEvent'),
    registrationId: z.string().min(1),
    eventId: z.string().min(1).nullable(),
    // Unlink per-event (bukan massal): target event tunggal yang dilepas dari
    // registrasi ini. `eventId: null` tanpa `unlinkEventId` tetap unlink massal
    // untuk kompatibilitas.
    unlinkEventId: z.string().min(1).nullable().optional(),
  }),
  updateRegistrationStatus: z.object({
    action: z.literal('updateRegistrationStatus'),
    id: z.string().min(1),
    // CHECK kolom di schema.sql:95 — nilai di luar enum tidak pernah sampai
    // ke Postgres, jadi tidak lagi memicu 23514 dengan pesan mentah.
    status: z.enum(['pending', 'reviewed', 'approved', 'rejected']),
    adminNote: z.string().optional(),
  }),
  listNewsArticles: z.object({ action: z.literal('listNewsArticles') }),
  createNewsArticle: z.object({ action: z.literal('createNewsArticle'), data: z.object({ title: z.string().min(1) }).passthrough() }),
  updateNewsArticle: z.object({ action: z.literal('updateNewsArticle'), id: z.string().min(1), data: z.object({}).passthrough() }),
  deleteNewsArticle: z.object({ action: z.literal('deleteNewsArticle'), id: z.string().min(1) }),
  setEventProposal: z.object({
    action: z.literal('setEventProposal'),
    eventId: z.string().min(1),
    fileUrl: z.string().min(1),
    fileName: z.string().optional(),
    mimeType: z.string().optional(),
  }),
  deleteEventProposal: z.object({ action: z.literal('deleteEventProposal'), eventId: z.string().min(1) }),
  listSponsorLeads: z.object({ action: z.literal('listSponsorLeads') }),
  updateSponsorLeadStatus: z.object({
    action: z.literal('updateSponsorLeadStatus'),
    id: z.string().min(1),
    status: z.enum(['pending', 'contacted', 'agreed', 'declined']),
    internalNotes: z.string().max(2000).optional(),
  }),
  deleteSponsorLead: z.object({ action: z.literal('deleteSponsorLead'), id: z.string().min(1) }),
  listLetters: z.object({
    action: z.literal('listLetters'),
    eventId: z.string().optional(),
    draftEventId: z.string().optional(),
    includeArchived: z.boolean().optional(),
    docType: z.enum(['ske', 'sik']).optional(),
  }),
  createLetter: z.object({
    action: z.literal('createLetter'),
    eventId: z.string().nullish(),
    draftEventId: z.string().nullish(),
    letterData: z.record(z.string(), z.unknown()),
    pdfBase64: letterPdfBase64Schema,
    pdfUrl: z.string().nullish(),
    createdBy: z.string().nullish(),
  }),
  updateLetter: z.object({
    action: z.literal('updateLetter'),
    id: z.string().min(1),
    updates: z
      .object({
        letterData: z.record(z.string(), z.unknown()).optional(),
        pdfUrl: z.string().nullish(),
        pdfBase64: letterPdfBase64Schema,
        status: z.enum(['active', 'archived', 'deleted']).optional(),
      })
      .refine((u) => Object.keys(u).length > 0, { message: 'Tidak ada isian yang dikirim untuk diubah. Isi minimal satu kolom.' }),
  }),
  deleteLetter: z.object({ action: z.literal('deleteLetter'), id: z.string().min(1) }),
  // Narasi AI: hanya fakta insight yang sudah dihitung klien (tanpa PII mentah).
  getInsightNarrative: z.object({
    action: z.literal('getInsightNarrative'),
    insights: z.array(z.object({
      severity: z.enum(['peringatan', 'saran', 'info']),
      title: z.string().min(1).max(200),
      body: z.string().max(600),
      metric: z.string().max(40).optional(),
    })).min(1).max(30),
  }),
  ...EXHIBITION_ACTION_SCHEMAS,
  ...TENANT_PROPOSAL_ACTION_SCHEMAS,
  ...TENANT_PARTICIPATION_ACTION_SCHEMAS,
  ...TENANT_PARTICIPATION_OPTION_ACTION_SCHEMAS,
};

function translateZodIssueMessage(message) {
  const m = String(message || '').trim();
  if (/^Required$/i.test(m) || /received undefined$/i.test(m)) return 'wajib diisi';
  const expectedMatch = m.match(/(?:Invalid input:\s*)?expected\s+([^,]+),\s*received\s+(.+)$/i);
  if (expectedMatch) return `tipe data tidak sesuai (diharapkan ${expectedMatch[1]}, diterima ${expectedMatch[2]})`;
  if (/^(?:Too small:\s*expected\s+string\s+to\s+have\s+>=(\d+)|String must contain at least (\d+))/i.test(m)) {
    const n = m.match(/\d+/)?.[0] || '1';
    return `minimal ${n} karakter`;
  }
  if (/^(?:Too big:\s*expected\s+string\s+to\s+have\s+<=(\d+)|String must contain at most (\d+))/i.test(m)) {
    const n = m.match(/\d+/)?.[0] || '';
    return `maksimal ${n} karakter`;
  }
  if (/^(?:Too small:\s*expected\s+array\s+to\s+have\s+>=(\d+)|Array must contain at least (\d+))/i.test(m)) {
    const n = m.match(/\d+/)?.[0] || '1';
    return `minimal ${n} item`;
  }
  if (/^(?:Too big:\s*expected\s+array\s+to\s+have\s+<=(\d+)|Array must contain at most (\d+))/i.test(m)) {
    const n = m.match(/\d+/)?.[0] || '';
    return `maksimal ${n} item`;
  }
  if (/^Invalid (?:enum|literal|option)/i.test(m)) {
    return 'pilihan tidak tersedia di daftar yang diizinkan';
  }
  return m || 'isian tidak valid';
}

/**
 * Validate req.body against the action schema.
 * @returns {{ ok: true, data: object } | { ok: false, error: string }}
 */
export function validateAction(body) {
  const action = String(body?.action || '').trim();
  if (!action) return { ok: false, error: 'Nama aksi belum terkirim. Muat ulang halaman lalu ulangi.' };

  const schema = Object.hasOwn(ACTION_SCHEMAS, action) ? ACTION_SCHEMAS[action] : undefined;
  if (!schema) {
    // Unknown action — let switch handle with "Unknown action" error
    return { ok: true, data: body };
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    const msg = result.error.issues
      .map((i) => {
        const field = i.path.join('.');
        const detail = translateZodIssueMessage(i.message);
        return field ? `${field}: ${detail}` : detail;
      })
      .join('; ');
    return { ok: false, error: `Isian belum lengkap — ${msg}` };
  }
  return { ok: true, data: result.data };
}
