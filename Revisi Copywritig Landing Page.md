> **Arsip naskah v2.** Dokumen ini dipertahankan sebagai riwayat. Naskah landing v4 diterapkan melalui commit `c353fc6` pada 2 Desember 2026 dan menjadi acuan yang lebih baru. Keputusan aktif ada di `DESIGN.md` bagian Conversion Flow dan Public copy source: CTA pengajuan memakai `PUBLIC_CTA` (`Ajukan event` → `/daftar`), heading mengikuti v4, dan klaim tanpa biaya sewa harus menyebut syarat review tim serta ketersediaan jadwal. Jangan menerapkan ulang string v2 di bawah sebagai naskah produksi.

Naskah final versi 2 ini sudah diselaraskan dengan struktur DOM HTML produksi saat penyusunannya, dikelompokkan per file komponen, dibatasi maksimal 14 kata per kalimat di area publik, serta menyeragamkan register percakapan baku di seluruh halaman.

## **1. Meta tag dan pratinjau tautan (index.html \& pageMeta)**

Bagian ini memperbaiki teks pratinjau WhatsApp dan pencarian Google yang sebelumnya memuat kata terlarang Gabung, klaim gratis tanpa syarat, serta CTA non-baku.

* **<title>:** Community Space - Metropolitan Mall Bekasi
* **meta name="description":** Ajukan Proposal Event komunitas, kampus, perusahaan, atau instansi di Metropolitan Mall Bekasi. Venue dan peralatan tanpa biaya sewa sesuai review tim.
* **og:title \& twitter:title:** Ruang Event - Metropolitan Mall Bekasi
* **og:description \& twitter:description:** Venue, sound system, dan lighting tanpa biaya sewa sesuai review tim dan Jadwal Event di Metmal Bekasi. Cek jadwal dan Daftar event di sini.

## **2. Navigasi dan skip link (PublicSiteHeader)**

* **Skip link (sr-only):** Langsung ke formulir pendaftaran (mengganti form di HTML live)
* **Tautan navigasi:** Jadwal Event (sebelumnya Jadwal event), Galeri, Berita, Pameran, Tenant, Jelajahi (samakan kelas tipografi ke text-\[13px] font-medium agar sejajar dengan menu lain)
* **CTA kanan:** Daftar event (tautan tetap /daftar)
* **ARIA label logo \& tombol:** Beranda Metropolitan Mall Bekasi, Mode gelap, Buka menu

## **3. Hero, kartu jadwal, strip keunggulan, dan metrik (CommunityLandingPage)**

**Hero kiri:**

* **Badge atas:** 285+ Event terlaksana
* **H1:** Panggung tanpa biaya sewa untuk acara kamu di Bekasi
* **Subjudul:** Venue, sound system, lighting, dan promosi dibantu tanpa biaya sewa. Berlaku review tim, kecocokan konsep, dan ketersediaan Jadwal Event.
* **CTA utama:** Daftar event (rute /daftar)
* **CTA sekunder:** Lihat Jadwal Event (rute #upcoming-events)

**Hero kanan (<aside>):**

* **aria-label:** Ringkasan Jadwal Event (mengganti Data komunitas terkini)
* **Header kartu:** Jadwal terdekat | Badge kanan: Berlangsung (menghapus badge terlarang Live)
* Tiga kotak angka (hapus tanda + agar status harian akurat):

  * 1 - Berlangsung (sebelumnya 1+ Sedang berlangsung)
  * 20 - Mendatang (sebelumnya 20+ Akan datang)
  * 24 - Event bulan ini (sebelumnya 24+ Event bulan ini)
* **Subjudul daftar:** Berlangsung dan Mendatang (sebelumnya Sedang dan akan berlangsung)
* **Daftar item:** pertahankan data dinamis yang sudah ada (Beauty Class by Guardian \& The People's Cafe pada 21 November 2026, Sarapan di Metropolitan Mall Bekasi pada 22 November 2026, Angklung Perempuan Indonesia pada 22 November 2026).

**Strip keunggulan \& metrik:**

* **Strip (aria-label="Ringkasan fasilitas event"):**

  * Tanpa biaya sewa (sesuai review) (mengganti 100% gratis)
  * Sound system 10.000 watt (melengkapi Sound 10.000 watt)
  * Terbuka untuk komunitas \& instansi (mengganti Terbuka untuk semua)
* **Label metrik:** Dipercaya oleh penyelenggara acara di Bekasi

  * 285+ Event terlaksana
  * 133+ Penyelenggara
  * (Catatan: sembunyikan metrik ketiga 306+ Total event atau beri pembeda jelas terhadap 285+ Event terlaksana.)

## **4. Event berikutnya (#upcoming-events)**

* **Badge kartu utama:** Mendatang (tambahkan status baku di sebelah atau menggantikan Event berikutnya)
* **Judul \& meta kartu utama:** Sarapan di Metropolitan Mall Bekasi | 22 November 2026 | 06.00 - 10.00 WIB | Parkir Timur (menyeragamkan format jam dari 06:00 - 10:00)
* **Label hitung mundur:** Mulai dalam (mengganti Countdown menuju event) | Satuan tetap Hari, Jam, Menit
* **Tombol kartu utama:** Lihat detail (mengganti Lihat detail event; pastikan isi modal detail hanya memuat ringkasan publik tanpa catatan logistik internal)
* Dua kartu lanjutan (pertahankan nama lokasi asli dari HTML):

  * Badge Mendatang | 22 November 2026 | Angklung Perempuan Indonesia | 16.00 - 17.00 WIB | Lt. 3 Fun World, Metropolitan Mall Bekasi
  * Badge Mendatang | 24 November 2026 | Angklung Perempuan Indonesia | 10.00 - 12.00 WIB | Panggung Lt. 3
* **Tombol bawah:** Lihat Jadwal Event (mengganti Lihat semua event, rute tetap /events)

## **5. Benefit, fasilitas, area, dan alur 4 langkah**

**Benefit (#benefits):**

* **H2:** Keuntungan mengadakan acara di Metmal.
* **Subjudul:** Selain venue, acara kamu juga dibantu promosi agar jangkauannya makin luas.
* **Kartu 1 - Dukungan promosi:** Acara kamu dipromosikan lewat media sosial, layar informasi, dan kanal resmi Metmal Bekasi.
* **Kartu 2 - Jejaring antarpenyelenggara:** Jangkau pengunjung Metmal Bekasi dan buka peluang kolaborasi dengan penyelenggara lain.
* **Kartu 3 - Venue dan peralatan tanpa biaya sewa:** Panggung, sound system, lighting, dan kursi tersedia tanpa biaya sewa sesuai review dan jadwal.

**Sponsor (#sponsor)** — section sendiri, tepat setelah Benefit (keputusan 2026-11-29):

* **H2:** Dukungan promosi sampai Lead Sponsor.
* **Paragraf:** Kami bantu menghubungkan acara kamu dengan mitra dan tenant yang sesuai.
* **CTA:** Lihat peluang Lead Sponsor (rute /sponsor)
* **Fine print:** Bentuk dukungan dan peluang sponsor ditentukan melalui review. Sponsor tidak otomatis tersedia.

**Fasilitas (#facilities):**

* **H2:** Semua sudah disiapkan.
* **Paragraf 1:** Dari panggung sampai meja juri, fasilitas siap pakai tanpa biaya sewa.
* **Paragraf 2:** Berlaku sesuai review dan jadwal. Kamu cukup fokus menyiapkan konsep acara.
* **Enam item fasilitas:**

  1. **Panggung dan rangka latar:** Panggung siap pakai dengan rangka latar yang materinya sesuai tema acara kamu.
  2. **Sound system 10.000 watt:** Sound system 10.000 watt lengkap dengan operator berpengalaman.
  3. **Lighting:** Tata cahaya panggung yang mendukung jalannya acara kamu.
  4. **50 kursi penonton:** 50 kursi penonton yang bisa ditata ulang sesuai kebutuhan acara kamu.
  5. **Area lantai 3:** Lokasi strategis di lantai 3 Metropolitan Mall Bekasi dan mudah diakses pengunjung.
  6. **Meja juri:** Meja juri tersedia untuk kompetisi, audisi, atau ujian kenaikan kelas.

**Area (#areas):**

* **H2:** Area di Metropolitan Mall Bekasi
* **Subjudul:** Pilihan Area acara yang tersedia di Metropolitan Mall Bekasi. (jujur terhadap kondisi UI saat ini yang baru menyediakan foto dan klik galeri pada 1 dari 5 kartu)
* **Kartu 1 - Panggung Funworld Lt. 3:** Panggung utama acara komunitas dan publik di lantai 3 Metropolitan Mall Bekasi. (tombol aria-label="Lihat 3 foto Panggung Funworld Lt. 3" tetap)
* **Kartu lain:** Panggung Lt. Dasar, Lorong Bekasi Lt. 2, Parkir Timur. (Keluarkan Musholla Lt. 3 dari daftar jika hanya fasilitas ibadah umum.)

**Alur 4 langkah (#how):**

* **H2:** Cukup 4 langkah untuk mendaftar.
* **01 - Daftar dan kirim:** Pilih tipe organisasi, isi formulir pendaftaran, dan tulis rencana acara kamu.
* **02 - Review tim mall:** Tim kami meninjau pengajuan dalam 5 hari kerja. PIC dihubungi untuk diskusi jadwal.
* **03 - Konfirmasi dan persiapan:** Setelah jadwal disetujui, kami siapkan venue dan peralatan sesuai kesepakatan.
* **04 - Hari H:** Acara dimulai. Kamu fokus menjalankan kegiatan, tim kami mendukung kebutuhan teknis.

## **6. FAQ, galeri, kabar terbaru, dan banner ajakan**

**FAQ (#faq):**

* **H2:** Masih ragu? Ini jawabannya.
* \*\*Q1 - Apakah benar tanpa biaya sewa? Ada biaya tersembunyi?\*\*Venue, sound system, lighting, dan kursi disediakan tanpa biaya sewa. Syaratnya lolos review tim, konsep cocok, dan Jadwal Event tersedia.
* \*\*Q2 - Siapa saja yang bisa mendaftar?\*\*Komunitas, sekolah, kampus, perusahaan, EO, NGO, dan instansi bisa mendaftar. Konsep acara wajib jelas dan sesuai ketentuan Metropolitan Mall Bekasi.
* \*\*Q3 - Berapa lama proses review?\*\*Tim kami meninjau pengajuan dan menghubungi PIC dalam 5 hari kerja.
* \*\*Q4 - Bisa pilih tanggal tertentu?\*\*Bisa. Tulis preferensi tanggal di formulir. Tim kami mengecek ketersediaan Jadwal Event dan memberi kabar dalam 5 hari kerja.
* \*\*Q5 - Apakah bisa berkolaborasi dengan penyelenggara lain?\*\*Bisa. Kami membantu menghubungkan kamu dengan komunitas atau penyelenggara lain yang sudah bergabung.
* **Q6 - Apa syarat untuk mendaftar?** Siapkan konsep serta tujuan acara yang jelas. Kamu bisa melampirkan profil organisasi atau Proposal Event di formulir (opsional). (Selaras dengan langkah 2 formulir; ubah keduanya jadi "wajib" jika tim memang mewajibkan berkas.)

**Galeri \& Instagram (#gallery):**

* **H2:** Lihat suasana acaranya.
* **Subjudul:** Dokumentasi event dan kabar terbaru dari Metropolitan Mall Bekasi.
* **Label sub-bagian:** Dokumentasi event
* Format meta kartu (perbaiki ISO date dan spasi titik tengah):

  * KONITASI - Kompetisi Seni Tari Kreasi | 2 Mei 2026 · 10 foto | Lihat foto
  * Lomba Fashion Show Kebaya \& Pakaian Adat - Happy Play Kids | 26 April 2026 · 10 foto | Lihat foto
  * Royal Wells Primary School Got Talent | 25 April 2026 · 10 foto | Lihat foto
* **Tombol galeri:** Lihat semua galeri
* **Tombol Instagram:** Ikuti @metmalbekasi (mengganti Follow @metmalbekasi)

**Kabar terbaru (#news):**

* **H2:** Kabar terbaru dari Metmal Bekasi.
* **Subjudul:** Informasi kegiatan, promo, dan pengumuman seputar Metropolitan Mall Bekasi.
* **Kartu berita tenant:** tambahkan badge kategori Info Tenant agar sapaan Anda punya konteks jelas.

  * **Judul:** Program Voucher Tenant: Dukung Event di Metmal Bekasi, Tingkatkan Penjualan Gerai Anda
  * **Ringkasan:** Ajak lebih banyak pengunjung ke gerai Anda lewat voucher promo acara Metmal Bekasi.
  * **Meta:** 26 Agustus 2026 | Baca berita
* **Tombol bawah:** Lihat semua berita

**Banner ajakan (di atas #register):**

* **H3:** Punya ide event?
* **Subjudul:** Ajukan acara komunitas, kampus, bisnis, atau instansi kamu di Metmal Bekasi.
* **Tombol tunggal:** Daftar event (arahkan ke #register atau /daftar, menggantikan Ajukan event dan /ajukan-event)

## **7. Formulir pendaftaran, kontak, dan footer (CommunityRegistrationForm \& #contact)**

**Panel kiri formulir (#register):**

* **H2:** Daftar event di Metmal Bekasi
* **Intro:** Isi formulir di bawah untuk mengajukan acara kamu. Tim kami meninjau pengajuan dan menghubungi PIC dalam 5 hari kerja.
* **Bantuan:** Mau bertanya dulu? Tanya lewat WhatsApp (mengganti Chat via WhatsApp)
* **Panduan Cara mengisi formulir pendaftaran:**

  1. Pilih tipe organisasi di bagian atas formulir.
  2. Lengkapi data organisasi dan PIC. Lampirkan profil organisasi atau Proposal Event bila ada (opsional, PDF/Word maks. 20 MB).
  3. Kirim pendaftaran. Tim kami menghubungi PIC lewat WhatsApp dalam 5 hari kerja.
* **Tiga poin ringkas:**

  * Pengajuan ditinjau tim Metmal Bekasi dalam 5 hari kerja
  * Venue dan peralatan tanpa biaya sewa sesuai review dan Jadwal Event
  * Terbuka untuk komunitas, sekolah, kampus, perusahaan, EO, NGO, dan instansi

**Kartu formulir (<form>):**

* **Label:** Tipe organisasi \* (screen reader: (wajib diisi))
* Delapan opsi kartu radio (menghapus tumpang tindih sekolah vs organisasi kampus):



|Opsi|Subjudul kartu|
|-|-|
|Komunitas|Musik, tari, seni, gim, hobi, dan lainnya|
|Institusi pendidikan|Pihak resmi SD, SMP, SMA, dan kampus|
|Perusahaan|Korporat, UMKM, dan usaha rintisan|
|Event organizer|EO profesional dan lepas|
|Organisasi siswa / kampus|OSIS, BEM, UKM, dan himpunan|
|Instansi pemerintah|Dinas, kementerian, dan BUMN|
|NGO / yayasan|Nirlaba, sosial, dan kemanusiaan|
|Lainnya|Tipe organisasi lain|

* **Teks penuntun di bawah grid (tampil saat belum ada kartu dipilih):** Pilih salah satu tipe organisasi di atas untuk membuka kolom pengisian data.
* **Catatan privasi:** \* Wajib diisi. Data hanya digunakan untuk proses pendaftaran dan koordinasi acara.
* **Tombol kirim:** Kirim pendaftaran

**Kontak (#contact), sticky bar ponsel, dan footer:**

* **H2 kontak:** Ada pertanyaan? Hubungi kami.
* **Telepon:** Telepon kantor: **021-8855555 ext. 214** | Senin sampai Jumat, jam kerja
* **Kartu kontak:** WhatsApp Andy (0813-1853-4823), WhatsApp Uca (0819-0814-2555), Email (marketing@malmetropolitan.com)
* **Mobile sticky bar \& Footer:** pertahankan CTA Daftar event (/daftar) dan hak cipta © 2026 Metropolitan Mall Bekasi karena sudah lulus seluruh checklist.

Kalau seluruh naskah di atas sudah cocok, langkah berikutnya tinggal merapikan microcopy validasi, error, dan pesan sukses (termasuk penyebutan Kode pengajuan (TPR)) di dalam CommunityRegistrationForm dan validation. Mau saya buatkan sekalian atau ada bagian di atas yang ingin disesuaikan dulu?

