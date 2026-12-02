/**
 * Parameter SOP Marcomm yang dipakai teks publik.
 *
 * Naskah landing mencantumkan patokan `[H-14]`; angka itu hidup di sini supaya
 * tim bisa mengubah kebijakan sekali tanpa menyisir banyak komponen.
 */
export const MIN_RECOMMENDED_DAYS = 14;

/** Batas minimal pengajuan mendesak yang masih boleh dikirim (H+7). */
export const MIN_APPLICATION_DAYS = 7;

/** Nomor WhatsApp PIC Marcomm untuk tautan bantuan/prefilled lintas kanal. */
export const MARCOMM_WHATSAPP = {
  andy: 'https://wa.me/6281318534823',
  uca: 'https://wa.me/6281908142555',
} as const;

/** Telepon kantor yang tampil di bagian kontak landing. */
export const OFFICE_PHONE = '021-8855555 ext. 214';
