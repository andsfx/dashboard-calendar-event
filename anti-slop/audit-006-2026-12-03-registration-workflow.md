# Audit AFTER: pengajuan area dan kebutuhan dukungan

Mode: AFTER, dipilih untuk sesi ini. Dua temuan visual awal sudah diperbaiki. Empat kegagalan tes workflow ditutup pada pemeriksaan akhir: 46 modul dan 353 tes lulus, build lulus, serta smoke browser lokal lulus. Rincian dan batas pembuktian ada pada bagian penutupan.

## Lingkup dan bukti

Permukaan yang diperiksa: kartu area dan dukungan pada `/`, preferensi pada `/daftar`, detail pengajuan di dashboard, serta modal pembuatan Draft manual. Pemeriksaan dilakukan pada lebar 375, 768, dan 1280 px, masing-masing dalam tema terang dan gelap.

Kontrak fitur: `docs/prd/features/update-fitur-pengajuan-area-dukungan.md`. Area merupakan preferensi untuk review, bukan pemesanan. Kebutuhan dukungan yang didukung: promosi, kolaborasi tenant, dan koneksi sponsor. Persetujuan tidak otomatis membuat Draft.

Bukti screenshot lokal berada di `.deploy/registration-{area,sponsor,form,detail,draft}-{375,768,1280}-{light,dark}.png`.

## Temuan bernomor

### 1. LOW / P2: dua aksi kartu area tampil berdempetan

- Aturan: R-31, keputusan jarak dan hierarki harus memiliki alasan yang jelas; C-4, keterbacaan kontrol dalam setiap keadaan.
- Lokasi: `src/components/community/CommunityEventAreas.tsx:130` dan `:141`.
- Bukti: `.deploy/registration-area-1280-light.png`, kartu “Panggung Lt. Dasar”. Teks “Tanya foto & kapasitas” dan “Ajukan area ini” terlihat seperti satu rangkaian karena tombol diletakkan berdampingan tanpa jarak antarkontrol.
- Dampak: dua tujuan berbeda sulit dipindai sebagai aksi terpisah. Keduanya tetap mempunyai tujuan nyata; temuan ini bukan klaim bahwa tautannya mati.
- Saran: kelompokkan aksi dengan jarak eksplisit dan pembungkusan baris, atau susun vertikal pada ruang sempit. Pertahankan tujuan konsultasi dan pengajuan yang sekarang.
- Status: diperbaiki pada tindak lanjut kartu area. Aksi dikelompokkan dengan `flex-wrap`, jarak horizontal 24 px, dan jarak vertikal ketika turun baris. Pada enam kombinasi ukuran/tema yang diperiksa, aksi terpisah dan tidak bertumpuk.

### 2. MEDIUM / P2: kartu tanpa foto mengikuti tinggi kartu berfoto dan menyisakan ruang besar

- Aturan: R-14, keseragaman ukuran kartu perlu tujuan yang sesuai konten; C-3, komposisi harus mengikuti isi. Ruang kosong di sini berasal dari peregangan grid, bukan pemisahan kelompok informasi.
- Lokasi: `src/components/community/CommunityEventAreas.tsx:83`, `:97`, `:105`, dan `:225`.
- Bukti: `.deploy/registration-area-1280-light.png`. Kartu “Panggung Lt. Dasar” tidak mempunyai cover, tetapi tingginya mengikuti kartu “Panggung Funworld Lt. 3”; metadata dan aksi terdorong jauh ke bawah oleh `mt-auto`.
- Dampak: area tanpa foto tampak belum terisi dan memperpanjang pemindaian pilihan venue. Pada tampilan dua kolom, ruang kosong mendominasi kartunya.
- Saran: gunakan susunan kartu teks yang lebih ringkas ketika cover tidak tersedia, atau sesuaikan peregangan baris. Jangan mengganti kekosongan data dengan foto venue atau angka kapasitas rekaan.
- Status: diperbaiki pada tindak lanjut kartu area. Kartu tanpa cover memakai `self-start`; `h-full` hanya diterapkan ketika cover tersedia. Kartu teks mengikuti tinggi isinya. Struktur grid berbasis baris tetap dipertahankan.

## Hasil verifikasi kode

### Build: PASS

`npm run build` berhasil setelah API/Vite smoke dihentikan dan tab browser pengujian dilepas. Konfigurasi build tidak diubah. Build selesai dalam 17,50 detik untuk tahap Vite; penjaga `assert-lazy-entry-chunks` lulus.

Log: `.deploy/registration-workflow-build.log`.

Percobaan sebelumnya gagal dengan `Committing semi space failed` / `JavaScript heap out of memory` saat minifikasi. Percobaan ulang berhasil setelah runtime smoke dilepas. Ini bukti pemulihan build pada sesi ini, bukan pembuktian akar semua masalah memori. Peringatan ukuran chunk di atas 500 kB tetap muncul.

### Hasil sebelumnya: empat kegagalan pada dua berkas

Perintah memakai `NODE_ENV=test node node_modules/vitest/vitest.mjs run --maxWorkers=2` terhadap seluruh 38 modul tes terdampak yang sudah dipetakan.

Hasil: 36 modul lulus, 2 gagal; 276 tes lulus, 4 gagal; 2 unhandled rejection. Log: `.deploy/registration-final-tests.log`.

| Berkas | Kegagalan dan bukti | Batas kesimpulan |
| --- | --- | --- |
| `server/src/routes/__tests__/adminRegistrationPreferences.test.js:25` | Mock `res` tidak menyediakan `setHeader`; muncul dua `TypeError: res.setHeader is not a function` dan dua timeout 5 detik pada pembacaan preferensi staff/demo. | Dua tes tidak menyelesaikan pembuktian kontraknya. Smoke browser staff dan tes masking lain tidak boleh diklaim sebagai kelulusan kedua tes ini. |
| `src/components/modals/__tests__/DraftCrudModal.registrationArea.test.tsx:44` dan `:74` | Query label persis “Nama event” dan “Lokasi” gagal karena label aktual menyertakan penanda wajib. Kegagalan terjadi sebelum assertion penyimpanan. | Smoke nyata membuktikan perilaku area aktif/usang secara terpisah; kedua tes ini tetap gagal. |

Hasil di atas merupakan run sebelum perbaikan harness tes. Pada tahap itu kedua berkas yang gagal belum diubah; tindak lanjut kartu hanya mengubah layout `CommunityEventAreas.tsx`. Pemeriksaan akhir di bagian penutupan menggantikan status empat kegagalan tersebut.

## Smoke lokal: PASS untuk jalur yang dijalankan

- Migrasi `server/migrations/2026-12-03-registration-area-support.sql` diterapkan dua kali pada database lokal tanpa error.
- Pengajuan dengan area aktif dan dua kebutuhan dukungan mendapat HTTP 200; nilai tersimpan diperiksa di PostgreSQL lokal.
- Area nonaktif, area tidak dikenal, bentuk ID area salah, enum dukungan tidak dikenal, dan dukungan bukan array mendapat HTTP 400. Request invalid tidak menambah record.
- Payload lama tanpa preferensi dan payload preferensi kosong diterima; FK area menjadi NULL dan kebutuhan dukungan kosong.
- Pengajuan melalui browser menyimpan tepat satu record setelah record sintetis dari pengiriman sebelumnya dibersihkan. Preferensi area serta promosi dan koneksi sponsor sesuai pilihan.
- Detail admin memperlihatkan preferensi. Aksi Setujui mengubah status menjadi approved tanpa membuat Draft.
- Penyimpanan Draft secara manual membawa FK area aktif, nama lokasi, relasi organisasi, serta kedua catatan dukungan.
- Area yang kemudian dinonaktifkan dilepas dari FK Draft; lokasi, organisasi, dan catatan dukungan tetap tersimpan.
- Ketika fetch verifikasi area diintersepsi menjadi HTTP 503, form dengan field wajib lengkap menampilkan pesan verifikasi gagal dan tidak mengirim request `createDraft`. Intersepsi jaringan kemudian dilepas.
- Checkbox dukungan dapat diubah dengan Space, fokus berpindah dengan Tab, dan indikator fokus terlihat.
- Lima permukaan yang disebut pada lingkup diperiksa dalam enam kombinasi ukuran/tema. Tidak ditemukan overflow horizontal pada kombinasi tersebut. Error JavaScript browser yang tercatat pada akhir smoke kosong.

CTA area menuju `/daftar?area=<id>`. CTA permintaan dukungan penyelenggara menuju `/daftar?dukungan=sponsor_connection`. Kanal perusahaan pemberi sponsor tetap `/sponsor`.

Data sintetis lokal dibersihkan menggunakan mode cleanup harness; API/Vite smoke dihentikan dan tab pengujian dilepas. Skrip smoke sekali pakai dihapus sesudah cleanup; screenshot dan log tetap disimpan sebagai bukti lokal.

## Batas audit dan peluncuran

Tidak ada pengukuran kontras numerik tersendiri. Pemeriksaan axe tambahan hanya mencakup bagian `#areas` pada desktop gelap, sebagaimana dicatat pada tindak lanjut di bawah. Laporan tidak menyatakan sertifikasi WCAG AA atau kelulusan seluruh aplikasi. Dua temuan visual dan empat kegagalan tes workflow sudah ditutup dalam lingkup pemeriksaan masing-masing. Laporan ini bukan persetujuan rilis.

Pekerjaan lanjutan workflow tetap lokal. Tidak ada push, deploy, atau migrasi produksi pada tahap ini. Sebelum peluncuran, migrasi area/dukungan harus diterapkan lebih dahulu daripada API dan SPA yang memakainya.

## Tindak lanjut: perbaikan kartu area

Perubahan berada di `src/components/community/CommunityEventAreas.tsx:83` untuk tinggi kartu tanpa cover dan `:118` untuk kelompok aksi yang dapat turun baris. Data, tujuan tautan, dan isi kartu tetap memakai alur yang sudah ada.

### Verifikasi setelah edit sumber terakhir

- `npm run build`: PASS. Tahap Vite selesai dalam 16,45 detik; penjaga `assert-lazy-entry-chunks` lulus. Peringatan chunk di atas 500 kB tetap muncul. Log: `.deploy/area-card-followup-build.log`.
- `NODE_ENV=test node node_modules/vitest/vitest.mjs run --maxWorkers=2 src/components/community/__tests__/CommunityEventAreas.test.tsx src/components/community/__tests__/CommunityEventAreasLightbox.test.tsx src/components/community/__tests__/CommunityLandingHeadings.test.tsx src/components/nav/__tests__/NavDropdown.test.tsx`: PASS, 4 modul dan 35 tes lulus. Log: `.deploy/area-card-followup-tests.log`. Hasil ini khusus area dan pemanggil terkait, tidak menggantikan hasil pemeriksaan 38 modul di atas.
- Browser pada 375, 768, dan 1280 px, masing-masing terang dan gelap: keenam screenshot diperiksa; tidak ditemukan overflow horizontal atau aksi yang bertumpuk. Foto cover berhasil dimuat. Bukti: `.deploy/area-card-fixed-{375,768,1280}-{light,dark}.png`.
- Pada 1280 px, kartu “Panggung Lt. Dasar” tanpa cover tingginya 201 px, sedangkan kartu berfoto 602 px. Pada 768 px masing-masing 217 px dan 487 px. Pengukuran membuktikan kartu teks tidak lagi diregangkan setinggi kartu berfoto; ini bukan perubahan grid menjadi masonry.
- Tab dari “Tanya foto & kapasitas” berpindah ke “Ajukan area ini”; indikator `:focus-visible` aktif dengan outline 2 px. Bukti: `.deploy/area-card-focus-1280-dark.png`.
- Enter pada tautan pengajuan membuka `/daftar?area=<id>`. Setelah tipe organisasi dipilih, “Panggung Lt. Dasar” sudah terpilih dan nilainya sesuai parameter area. Tidak ada pengajuan yang dikirim pada smoke tindak lanjut.
- axe pada `#areas`, 1280 px tema gelap, dengan tag `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, dan `wcag22aa`: 0 pelanggaran, 16 pemeriksaan lulus, 0 incomplete. Ini pemeriksaan satu bagian dan satu kombinasi tampilan.
- Error JavaScript selama interaksi keyboard dan perpindahan ke form: kosong. API area lokal merespons HTTP 200 dengan `success: true`.

Capture awal menunggu foto lazy sebelum bagian area masuk viewport sehingga timeout. Urutan smoke diperbaiki menjadi gulir ke kartu, tunggu foto selesai dimuat, lalu capture; keenam capture berikutnya berhasil. Tidak ada perubahan kode untuk mengatasi timeout harness tersebut.

Tab pengujian dilepas; service `area-card-api-final` dan `area-card-vite-final` dihentikan. Screenshot dan log dipertahankan sebagai bukti lokal. Tidak ada push, deploy, atau migrasi produksi pada tindak lanjut ini.

## Penutupan: tes workflow dan smoke ulang

### Perbaikan harness tes

- `server/src/routes/__tests__/adminRegistrationPreferences.test.js:30`: mock respons menyediakan `setHeader()` yang dipakai middleware rate limit. Rantai middleware juga meneruskan rejection async ke promise pemeriksaan. Assertion join preferensi, data staff, dan masking demo tetap dipertahankan.
- `src/components/modals/__tests__/DraftCrudModal.registrationArea.test.tsx:44`: pencarian Nama event memakai nama aksesibel yang mengizinkan teks penanda wajib. Pada `:74`, Lokasi dicari lewat label karena input dengan `datalist` berperan sebagai combobox. Assertion FK aktif/nonaktif, lokasi, dan organisasi tetap dipertahankan.
- Helper `completeRequiredFields()` memeriksa chip “Hapus kategori Umum” yang sudah terpilih dari prefill, menggantikan event `change` pada opsi yang sudah dikeluarkan dari dropdown. Pencarian pola serupa tidak menemukan salinan lain yang membutuhkan koreksi identik. Seluruh 46 modul dijalankan ulang setelah edit helper ini: 353 tes lulus, exit code 0, tanpa unhandled error. Smoke lokal yang dicatat di bawah berasal dari sebelum koreksi helper tes ini; kode produk tidak berubah.
- Kedua berkas adalah tes fitur yang ditambahkan pada pekerjaan ini. Penutupan ini mengoreksi harness-nya; tidak mengubah perilaku produk atau melemahkan assertion agar pemeriksaan lulus.

### Hasil setelah edit kode terakhir

- Tes: PASS, **46 modul / 353 tes**, exit code 0, tanpa unhandled error. Perintah `NODE_ENV=test node node_modules/vitest/vitest.mjs run --maxWorkers=2` memakai daftar eksplisit 38 modul awal ditambah 8 modul pemanggil langsung: matriks peran, metadata area publik, site settings, field dasar form event, presign upload, shared header, dropdown navigasi, dan heading landing. Log: `.deploy/registration-workflow-closure-tests.log`.
- Build: PASS, exit code 0 setelah koreksi helper kategori. Perintah `VITE_API_URL='http://localhost:5173' VITE_DEV_AUTO_LOGIN=false npm run build` menjalankan TypeScript dan Vite dengan API lokal serta login asli untuk smoke. Tahap Vite selesai dalam 10,64 detik; `assert-lazy-entry-chunks` lulus. Peringatan chunk di atas 500 kB tetap muncul. Log: `.deploy/registration-workflow-local-build.log`.
- Smoke browser pada build akhir: PASS, exit code 0, lebar 1280 px tema terang. Login melalui form asli serta `/auth/me` membalas HTTP 200 dengan role superadmin. Request nyata `readRegistrations` lokal mendapat HTTP 200, header rate limit, dan ketiga field preferensi. Isi PII tidak dimasukkan ke bukti hasil.
- Kondisi Draft diuji dengan data sintetis melalui intersepsi jaringan. Area aktif mempertahankan FK, lokasi, relasi organisasi, dan kedua catatan dukungan pada payload `createDraft`. Area nonaktif menghasilkan FK NULL sambil mempertahankan tiga konteks lainnya. HTTP 503 saat verifikasi area memblokir `createDraft`; jumlah request penyimpanan nol. Request pembuatan Draft diintersepsi dan tidak menulis record baru ke database.
- Tidak ada error JavaScript browser pada run akhir. Ketiga screenshot modal diperiksa: pilihan aktif tampil, area nonaktif dijelaskan sambil mempertahankan Lokasi, dan kegagalan verifikasi menampilkan pesan yang sesuai. Bukti: `.deploy/registration-closure-{active,inactive,error}.png`; hasil terstruktur: `.deploy/registration-closure-smoke.json`; log: `.deploy/registration-closure-smoke.log`.

Run ulang ini membuktikan koreksi harness tes dan tiga kondisi Draft. Pemeriksaan enam kombinasi ukuran/tema serta penyimpanan database dari tahap sebelumnya tetap mempunyai lingkup yang tercatat di atas; penutupan ini tidak mengklaim menjalankannya ulang.

### Cleanup dan peluncuran

Browser dan API smoke ditutup oleh harness setelah pemeriksaan. Harness sekali pakai dihapus; screenshot, JSON hasil, dan log disimpan secara lokal. Tidak ada push, deploy, atau migrasi produksi. Migrasi area/dukungan tetap harus dijalankan sebelum API dan SPA baru diluncurkan.

