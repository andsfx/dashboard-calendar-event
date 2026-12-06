# Pengajuan area dan kebutuhan dukungan acara

## Tujuan

Pengunjung dari section area atau dukungan promosi dapat melanjutkan ke pendaftaran organisasi dengan preferensi yang tercatat. Tim Marcomm melihat kebutuhan tersebut saat review dan dapat memakai area pilihannya saat membuka form Draft.

## Kontrak

- `community_registrations.preferred_area_id`: FK opsional ke `event_areas`, `ON DELETE SET NULL`. Ini preferensi, bukan pemesanan atau jaminan slot. Pengajuan baru hanya menerima area aktif.
- `community_registrations.support_needs`: `TEXT[] NOT NULL DEFAULT '{}'`, nilai yang diperbolehkan `promotion`, `tenant_collaboration`, `sponsor_connection`. Kosong berarti belum meminta dukungan tambahan.
- Boundary klien: `preferredAreaId`, `preferredAreaName` (nama hasil join untuk detail admin), `supportNeeds`.
- `POST /registrations` menerima `preferred_area_id` dan `support_needs`; server memvalidasi bentuk, enum, dan area aktif sebelum menyimpan.
- Kartu area menuju `/daftar?area=<id>`; CTA kebutuhan sponsor penyelenggara menuju `/daftar?dukungan=sponsor_connection`.
- Form memakai data area publik yang aktif, mengizinkan perubahan pilihan, dan menjelaskan bahwa ketersediaan mengikuti review. Pilihan URL yang tidak valid tidak boleh terkirim diam-diam.
- Detail admin menampilkan preferensi area dan kebutuhan dukungan. Aksi manual “Buat Draft” meneruskan `areaId` dan nama lokasi; kebutuhan dukungan ikut pada catatan internal.
- `/sponsor` tetap menjadi kanal perusahaan/brand yang ingin mendukung event. Tidak mengubahnya menjadi form permintaan dukungan penyelenggara.
- Approve tetap keputusan review saja; tidak otomatis membuat Draft/Event (ADR 003).

## Verifikasi dan peluncuran

Jalankan build, tes form/API/mapping/tindak lanjut admin yang terkait, dan smoke browser serta penyimpanan API di database lokal. Uji area aktif/nonaktif/tidak dikenal, payload tanpa preferensi, enum dukungan yang tidak valid, pilihan URL, dan kelanjutan manual ke Draft. Jangan mengubah tes existing agar lolos. Migrasi SQL harus dijalankan sebelum API dan SPA baru di-deploy. Tidak ada penulisan produksi atau push pada pekerjaan ini.
