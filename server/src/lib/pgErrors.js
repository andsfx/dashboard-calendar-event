/**
 * Peta SQLSTATE yang berasal dari input klien, bukan kegagalan server.
 *
 * Dipakai bersama routes/admin.js dan routes/tenant.js agar perilaku tidak
 * divergen. Pesan sengaja GENERIK: teks mentah Postgres bisa memuat nama
 * kolom/nilai baris lain, jadi tidak pernah diteruskan ke respons. Ubah peta
 * ini di satu tempat — kedua router mengimpornya.
 *
 *   22007 tanggal/jam tidak valid       22008 datetime field overflow
 *   22001  teks lebih panjang dari kolom
 *   22P02  literal tidak valid (enum, angka, array)
 *   23503 foreign key tidak ada / masih dipakai
 *   23514 CHECK violation (rating 1..5, lift -100..1000, kind, voucher_*)
 */
export const PG_INPUT_ERRORS = new Map([
  ['22007', 'Tanggal atau jam belum sesuai format. Isi tanggal dengan format YYYY-MM-DD.'],
  ['22008', 'Tanggal yang diisi terlalu jauh dari rentang yang didukung sistem. Gunakan tanggal kalender yang wajar (mis. 2026-07-12).'],
  ['22001', 'Ada isian yang terlalu panjang untuk disimpan. Pendekkan isian yang ditandai, lalu coba lagi.'],
  ['22P02', 'Ada isian yang tidak cocok dengan pilihan yang tersedia (mis. kategori atau status). Periksa kolom yang ditandai, lalu coba lagi dengan isian kamu.'],
  ['23503', 'Data yang dirujuk tidak ada, misal event atau tenant sudah dihapus. Muat ulang halaman lalu pilih ulang datanya.'],
  // CHECK kolom. Validasi handler seharusnya menangkapnya lebih dulu; ini
  // jaring terakhir agar pelanggaran tidak jatuh ke 500 generik.
  ['23514', 'Ada isian yang tidak sesuai ketentuan data (mis. rating di luar 1-5). Periksa kolom yang ditandai, lalu coba lagi.'],
]);

/** @returns {{status:number,error:string}|null} null = bukan error input klien */
export function mapPgInputError(err) {
  const error = PG_INPUT_ERRORS.get(String(err?.code));
  return error ? { status: 400, error } : null;
}
