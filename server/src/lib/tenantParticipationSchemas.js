/**
 * Zod partisipasi tenant (open booth & voucher per event) — dipakai route
 * publik (submit + cek status) dan ACTION_SCHEMAS admin.
 *
 * Catatan keamanan: schema ini memvalidasi BENTUK payload, bukan kolom DB.
 * Kolom yang ditulis admin ditetapkan lewat SET tetap di routes/admin.js
 * (whitelist manual) — zod `.passthrough()` bukan pertahanan kolom.
 *
 * Aturan silang (kind ↔ field): `kind` menentukan kelompok field mana yang
 * WAJIB ada. `booth` = booth saja; `voucher` = voucher saja; `both` = keduanya.
 * Field kelompok yang tidak dipilih tetap dikirim '' / null oleh klien, dan
 * server mengabaikannya saat INSERT (bukan menyimpan sampah).
 *
 * Opsi dinamis: `booth_scheme`, `booth_size`, `voucher_type`, `voucher_format`
 * tetap divalidasi BENTUKNYA di sini (slug enum), tetapi KEAKTIFANNYA
 * diverifikasi route submit terhadap tenant_participation_options — opsi yang
 * dimatikan admin tidak bisa dikirim lagi, sementara pengajuan lama tetap
 * terbaca. Skema CRUD opsi ada di TENANT_PARTICIPATION_OPTION_ACTION_SCHEMAS.
 */
import { z } from 'zod';

const PHONE_REGEX = /^(\+62|62|0)8[0-9]{8,12}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tanggal kalender yang benar-benar ada. Regex saja meloloskan `2026-02-31`,
 * yang baru ditolak Postgres saat di-bind ke kolom DATE (22008) — pengguna
 * anonim menerima 500, bukan pesan validasi.
 */
export function isRealDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

const isoDate = z.string().trim().regex(ISO_DATE, 'Isi tanggal dengan format YYYY-MM-DD, mis. 2026-07-12')
  .refine(isRealDate, 'Tanggal ini tidak ada di kalender. Periksa bulan dan hari-nya.');

const isoDateOptional = isoDate.or(z.literal('')).optional().default('');

export const TENANT_PARTICIPATION_KINDS = ['booth', 'voucher', 'both'];
export const TENANT_PARTICIPATION_STATUSES = ['pending', 'contacted', 'approved', 'rejected'];
export const TENANT_PARTICIPATION_SCHEMES = ['solo', 'joint', 'mall_support'];
export const TENANT_PARTICIPATION_VOUCHER_TYPES = [
  'discount_percent', 'discount_amount', 'buy1get1', 'free_item', 'min_spend', 'other',
];
export const TENANT_PARTICIPATION_VOUCHER_FORMATS = ['digital', 'fisik', 'both'];

// ─── Opsi form dikelola admin (tenant_participation_options) ────────
// Opsi = baris di tabel opsi: pasangan (group, value) dengan label tampil,
// urutan, dan saklar aktif. Value = slug yang tersimpan di
// tenant_participations sehingga data lama tetap terbaca saat label berubah.

export const TENANT_PARTICIPATION_OPTION_GROUPS = [
  'booth_scheme', 'booth_size', 'voucher_type', 'voucher_format',
];

/** Value = slug: huruf kecil/angka/tanda hubung/garis bawah, 1..50 karakter. */
const OPTION_VALUE = z.string().trim().toLowerCase()
  .min(1, 'Value opsi wajib diisi')
  .max(50, 'Value opsi maksimal 50 karakter')
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Value hanya huruf kecil, angka, tanda hubung, atau garis bawah');

const OPTION_LABEL = z.string().trim()
  .min(1, 'Label opsi wajib diisi')
  .max(100, 'Label opsi maksimal 100 karakter');

const OPTION_SORT = z.number().int('Urutan harus bilangan bulat').min(0, 'Urutan tidak boleh negatif').max(9999, 'Urutan maksimal 9999');

/**
 * Grup yang domain nilainya TERTUTUP. `booth_size` sengaja tidak ada di sini:
 * kolomnya TEXT tanpa constraint dan memang tempat ukuran custom.
 *
 * Tanpa batas ini admin bisa membuat opsi yang form-nya tampil tetapi selalu
 * ditolak saat submit, karena jalur tulis memakai z.enum + CHECK di tabel
 * tenant_participations.
 */
const OPTION_VALUE_DOMAIN = {
  booth_scheme: TENANT_PARTICIPATION_SCHEMES,
  voucher_type: TENANT_PARTICIPATION_VOUCHER_TYPES,
  voucher_format: TENANT_PARTICIPATION_VOUCHER_FORMATS,
};

function restrictOptionValue(schema) {
  return schema.superRefine((value, ctx) => {
    const allowed = OPTION_VALUE_DOMAIN[value.group];
    if (!allowed || allowed.includes(value.value)) return;
    ctx.addIssue({
      code: 'custom',
      path: ['value'],
      message: `Value untuk grup ini harus salah satu dari: ${allowed.join(', ')}.`,
    });
  });
}

/** Aksi admin pengelolaan opsi. */
export const TENANT_PARTICIPATION_OPTION_ACTION_SCHEMAS = {
  listTenantParticipationOptions: z.object({ action: z.literal('listTenantParticipationOptions') }),
  createTenantParticipationOption: restrictOptionValue(z.object({
    action: z.literal('createTenantParticipationOption'),
    group: z.enum(TENANT_PARTICIPATION_OPTION_GROUPS),
    value: OPTION_VALUE,
    label: OPTION_LABEL,
    sortOrder: OPTION_SORT.optional().default(0),
  })),
  updateTenantParticipationOption: z.object({
    action: z.literal('updateTenantParticipationOption'),
    id: z.string().min(1, 'ID opsi wajib diisi'),
    label: OPTION_LABEL.optional(),
    sortOrder: OPTION_SORT.optional(),
    isActive: z.boolean().optional(),
  }).refine(
    (v) => v.label !== undefined || v.sortOrder !== undefined || v.isActive !== undefined,
    { message: 'Tidak ada perubahan' },
  ),
  deleteTenantParticipationOption: z.object({
    action: z.literal('deleteTenantParticipationOption'),
    id: z.string().min(1, 'ID opsi wajib diisi'),
  }),
};


/** Kuota voucher opsional: kosong = tanpa kuota. Angka bulat 0..100000. */
const voucherQuota = z.union([
  z.number().int('Kuota harus bilangan bulat').min(0, 'Kuota tidak boleh negatif').max(100000, 'Kuota maksimal 100000'),
  z.literal('').transform(() => null),
  z.null(),
]).optional().default(null);

export const tenantParticipationSchema = z.object({
  // Identitas tenant (dari master MID atau isi manual)
  tenantId: z.string().trim().max(50, 'ID tenant terlalu panjang').optional().default(''),
  tenantName: z.string().trim().min(2, 'Nama tenant minimal 2 karakter').max(200, 'Nama tenant maksimal 200 karakter'),
  unitNumber: z.string().trim().max(50, 'Nomor unit maksimal 50 karakter').optional().default(''),
  tenantCategory: z.string().trim().max(100, 'Kategori tenant maksimal 100 karakter').optional().default(''),
  tenantLogo: z.string().trim().max(2048, 'URL logo terlalu panjang').optional().default(''),
  // PIC
  contactName: z.string().trim().min(3, 'Nama PIC minimal 3 karakter').max(100, 'Nama PIC maksimal 100 karakter'),
  phone: z.string().trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(PHONE_REGEX, 'Format nomor telepon tidak valid (08xxx / +628xxx)')),
  email: z.string().trim().max(255, 'Email maksimal 255 karakter')
    .refine((v) => v === '' || EMAIL_REGEX.test(v), 'Format email tidak valid')
    .optional().default(''),
  // Event tujuan — wajib menunjuk event yang ada dan belum mulai (cutoff H-1
  // diperiksa ulang terhadap DB di route, bukan hanya dari nilai klien).
  eventId: z.string().trim().min(1, 'Pilih event tujuan').max(200, 'ID event terlalu panjang'),
  // Jenis partisipasi
  kind: z.enum(TENANT_PARTICIPATION_KINDS, { message: 'Pilih jenis partisipasi' }),
  // Booth — wajib bila kind ∈ {booth, both}
  boothArea: z.string().trim().max(200, 'Area maksimal 200 karakter').optional().default(''),
  boothStart: isoDateOptional,
  boothEnd: isoDateOptional,
  boothSize: z.string().trim().max(100, 'Ukuran booth maksimal 100 karakter').optional().default(''),
  boothProducts: z.string().trim().max(1000, 'Produk maksimal 1000 karakter').optional().default(''),
  boothScheme: z.enum(TENANT_PARTICIPATION_SCHEMES, { message: 'Pilih skema booth' }).optional().default('solo'),
  boothNeeds: z.string().trim().max(2000, 'Kebutuhan fasilitas maksimal 2000 karakter').optional().default(''),
  // Voucher — wajib bila kind ∈ {voucher, both}
  voucherType: z.enum(TENANT_PARTICIPATION_VOUCHER_TYPES, { message: 'Pilih jenis voucher' }).optional().default('other'),
  voucherTerms: z.string().trim().max(2000, 'Ketentuan voucher maksimal 2000 karakter').optional().default(''),
  voucherQuota,
  voucherFormat: z.enum(TENANT_PARTICIPATION_VOUCHER_FORMATS, { message: 'Pilih format voucher' }).optional().default('both'),
})
  .refine((v) => v.kind === 'voucher' || (v.boothStart !== '' && v.boothArea !== '' && v.boothProducts !== ''), {
    message: 'Lengkapi data booth: area, tanggal mulai, dan produk yang dijual',
    path: ['boothArea'],
  })
  .refine((v) => v.boothEnd === '' || v.boothStart === '' || v.boothEnd >= v.boothStart, {
    message: 'Tanggal selesai booth tidak boleh sebelum tanggal mulai',
    path: ['boothEnd'],
  })
  .refine((v) => v.kind === 'booth' || v.voucherTerms !== '', {
    message: 'Ketentuan voucher wajib diisi',
    path: ['voucherTerms'],
  });

/** Kuota dari klien bisa datang sebagai angka atau '' — normalisasi ke number|null. */
export const TENANT_PARTICIPATION_STATUS_SCHEMA = z.object({
  code: z.string().trim().min(4, 'Kode pengajuan wajib diisi').max(30, 'Kode pengajuan tidak valid'),
  phone: z.string().trim().min(8, 'Nomor telepon wajib diisi').max(20, 'Nomor telepon tidak valid'),
});

/**
 * Aksi admin (antrean review + koreksi isian oleh Marcomm).
 *
 * Koreksi isian memakai field yang SAMA dengan form publik supaya pesan
 * validasi dan perilakunya konsisten; yang berbeda hanya tidak ada `eventId`
 * (memindah pengajuan antar event bukan koreksi, itu pengajuan baru) dan tidak
 * ada field identitas tenant (nama/unit/kategori datang dari master MID).
 */
export const TENANT_PARTICIPATION_ACTION_SCHEMAS = {
  listTenantParticipations: z.object({ action: z.literal('listTenantParticipations') }),
  updateTenantParticipation: z.object({
    action: z.literal('updateTenantParticipation'),
    id: z.string().min(1),
    status: z.enum(TENANT_PARTICIPATION_STATUSES).optional(),
    internalNotes: z.string().max(2000, 'Catatan maksimal 2000 karakter').optional(),
    // Koreksi isian (K10)
    boothArea: z.string().trim().max(200, 'Area maksimal 200 karakter').optional(),
    boothStart: isoDate.or(z.literal('')).optional(),
    boothEnd: isoDate.or(z.literal('')).optional(),
    boothSize: z.string().trim().max(100, 'Ukuran booth maksimal 100 karakter').optional(),
    boothProducts: z.string().trim().max(1000, 'Produk maksimal 1000 karakter').optional(),
    boothScheme: z.enum(TENANT_PARTICIPATION_SCHEMES).optional(),
    boothNeeds: z.string().trim().max(2000, 'Kebutuhan fasilitas maksimal 2000 karakter').optional(),
    voucherType: z.enum(TENANT_PARTICIPATION_VOUCHER_TYPES).optional(),
    voucherTerms: z.string().trim().max(2000, 'Ketentuan voucher maksimal 2000 karakter').optional(),
    voucherQuota: z.union([
      z.number().int('Kuota harus bilangan bulat').min(0, 'Kuota tidak boleh negatif').max(100000, 'Kuota maksimal 100000'),
      z.literal('').transform(() => null),
      z.null(),
    ]).optional(),
    voucherFormat: z.enum(TENANT_PARTICIPATION_VOUCHER_FORMATS).optional(),
  }).refine((v) => v.boothEnd === undefined || v.boothStart === undefined || v.boothEnd === '' || v.boothStart === '' || v.boothEnd >= v.boothStart, {
    message: 'Tanggal selesai booth tidak boleh sebelum tanggal mulai',
    path: ['boothEnd'],
  }).refine((v) => Object.keys(v).some((key) => key !== 'action' && key !== 'id'), {
    message: 'Tidak ada perubahan yang dikirim',
    path: ['status'],
  }),
  deleteTenantParticipation: z.object({
    action: z.literal('deleteTenantParticipation'),
    id: z.string().min(1),
  }),
};
