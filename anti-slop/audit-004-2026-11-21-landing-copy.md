# Audit 004 — Copy landing page vs `Revisi Copywritig Landing Page.md`

Lokasi dokumen acuan setelah pengarsipan 1 Januari 2027: [naskah landing v2](../docs/archive/revisi-copywriting-landing-v2.md).

- Tanggal: 2026-11-21
- Mode: **after** (session override). Read-only: nol edit `src/**` sampai nomor disetujui.
- Surface: rute publik `/` (`CommunityLandingPage.tsx` + 15 komponen `src/components/community/*` + `src/components/nav/*`) dan metadata statis `index.html`. Di luar cakupan: dashboard, `/daftar`, mikro-kopi validasi/error/sukses (diminta terpisah oleh brief), OG server-side.
- Sumber aturan: brief 7 bagian; core antislop + `antislop-copywriting` v3.2.29.
- Metode: pembacaan kode penuh per komponen, semua nomor baris mengacu working tree 2026-11-21 (HEAD `main`, working tree bersih selain brief).
- **Design Read (tidak berubah, untuk konteks gate):** halaman kampanye venue untuk komunitas/instansi Bekasi, bahasa visual editorial-tosca, ENERGY 2 / RHYTHM 2 / MOTION 2.

## Status ringkas


| Blok | Temuan |
|---|---|
| §1 Meta | 4 (2 HIGH, 2 MEDIUM) |
| §2 Nav & skip link | 3 (3 MEDIUM) |
| §3 Hero, strip, metrik | 15 (2 HIGH, 13 MEDIUM) |
| §4 Event berikutnya | 6 (1 HIGH, 5 MEDIUM) |
| §5 Benefit, fasilitas, area, alur, FAQ | 22 (4 HIGH, 16 MEDIUM, 2 LOW) |
| §6 Galeri, berita, banner | 12 (1 HIGH, 7 MEDIUM, 4 LOW) |
| §7 Formulir, kontak, footer | 14 (2 HIGH, 10 MEDIUM, 2 LOW) |
| **Total** | **76 (12 HIGH, 56 MEDIUM, 8 LOW)** |

Nol edit `src/**` dilakukan. Empat hal tidak bisa diselesaikan sebagai penggantian string dan butuh keputusan Anda (D-01 s.d. D-04).


---

## HIGH — Hard Gate (klaim tanpa bukti, data mentah tampil, R-02/R-17/C-5)

- **H-01** `src/components/community/CommunityHero.tsx:27` — strip `'100% gratis'`. Klaim tanpa syarat di atas bahu halaman; brief §3 menggantinya `Tanpa biaya sewa (sesuai review)`. (R-17/C-5)
- **H-02** `src/components/community/CommunityBenefits.tsx:20` — `'Panggung, sound system, lighting, kursi penonton, semuanya gratis. Kamu tinggal fokus bikin acaranya.'` Dua klaim tanpa syarat dalam satu kalimat. Brief: `Panggung, sound system, lighting, dan kursi tersedia tanpa biaya sewa sesuai review dan jadwal.`
- **H-03** `src/components/community/CommunityFAQ.tsx:8` — `'Benar 100% gratis. …'` Jawaban FAQ paling sering dibaca untuk membantah keraguan; di sini justru menguatkan klaim absolut yang tidak dimiliki tim. Brief: `Venue, sound system, lighting, dan kursi disediakan tanpa biaya sewa. Syaratnya lolos review tim, konsep cocok, dan Jadwal Event tersedia.`
- **H-04** `src/components/community/CommunityRegistrationForm.tsx:551` — `'Fasilitas 100% gratis untuk komunitas'`. Sama, dan sekaligus mempersempit audiens ke komunitas padahal formulir menerima delapan tipe. Brief: `Venue dan peralatan tanpa biaya sewa sesuai review dan Jadwal Event`.
- **H-05** `src/components/community/CommunityRegistrationForm.tsx:492` — `'* Wajib diisi. Data kamu aman dan hanya digunakan untuk proses pendaftaran.'` `aman` adalah jaminan keamanan tanpa dasar apa pun (R-36), dan cakupan pemakaian data tidak menyebut koordinasi acara. Brief: `* Wajib diisi. Data hanya digunakan untuk proses pendaftaran dan koordinasi acara.`
- **H-06** `src/components/community/CommunityBenefits.tsx:15` — `'Eksposur ke ribuan pengunjung mall setiap hari.'` Angka tanpa sumber (R-17). Tidak ada halaman, laporan, atau pengukuran yang mendukungnya; brief menurunkan klaim ini ke `Jangkau pengunjung Metmal Bekasi dan buka peluang kolaborasi dengan penyelenggara lain.`
- **H-07** `src/components/community/CommunityGallery.tsx:227` — `{album.eventDate && <span>{album.eventDate}</span>}` mencetak nilai mentah API. Bila `eventDate` = `2026-05-02`, kartu menampilkan `2026-05-02 · 10 foto`, bukan `2 Mei 2026 · 10 foto`. `PhotoAlbum.eventDate` bertipe `string` tanpa formatter (`src/types/index.ts:179`). (C-4) **Perbaikan:** bungkus dengan `formatDateRange(album.eventDate)` yang sudah ada di `src/utils/eventUtils.ts:187` (menerima ISO, mengembalikan input apa adanya bila tak terbaca). Tidak perlu helper baru.
- **H-08** `src/components/community/CommunityFacilities.tsx:37` — `'Kamu nggak perlu pusing soal venue dan peralatan. Fokus aja bikin acara yang berkesan!'` Satu-satunya paragraf syarat di section fasilitas, dan ia menghapus syaratnya. Brief: `Berlaku sesuai review dan jadwal. Kamu cukup fokus menyiapkan konsep acara.`
- **H-09** `src/components/community/CommunityUpcomingEvents.tsx:170` dan `:253` — `{mainEvent.jam}` / `{ev.jam}` dirender mentah (`06:00 - 10:00`). Brief §4 menetapkan `06.00 - 10.00 WIB`. **Perbaikan:** formatter tampilan lokal di komponen ini saja; `parseTimeRange` (`src/utils/eventDateTime.ts:49`) sudah mem-parse `06:00 - 10:00`, jadi cukup bentangkan ulang ke `HH.mm - HH.mm WIB` lalu tempel `WIB`. Kalender, surat, dan `eventDateTime.ts` tidak disentuh. (C-4)
- **H-10** `src/components/community/CommunityHero.tsx:191` — `formatStat(metric.value)` memberi sufiks `+` pada hitungan harian (`1+`, `20+`, `24+`). `+` pada angka yang berubah tiap hari terbaca sebagai perkiraan. Brief: angka polos. Batasi perubahan ke papan data; `formatStat` tetap dipakai metrik kumulatif.
- **H-11** `index.html:6,15,24` — `<title>`, `og:title`, `twitter:title` = `Komunitas - Metropolitan Mall Bekasi`. Sebelum JS jalan (tab, pratinjau WhatsApp, hasil Google), ini yang terbaca. Brief: `Ruang Event - Metropolitan Mall Bekasi`.
- **H-12** `index.html:7,16,25` — description/og:description/twitter:description masih `Panggung gratis untuk event komunitasmu… Daftar venue event…`. Mengandung kata terlarang `gratis` dan CTA non-baku; juga bentrok dengan §1 brief.

## MEDIUM — Purpose-Gate (register baku, kosakata status, struktur kartu)

### §1 Meta (lanjutan)
- **M-01** `src/pages/CommunityLandingPage.tsx:51` — `title: 'Komunitas - Metropolitan Mall Bekasi'` menimpa balik judul statis setelah mount. Harus `'Ruang Event - Metropolitan Mall Bekasi'`.
- **M-02** `src/pages/CommunityLandingPage.tsx:52` — `description: 'Gabung komunitas dan kirim pengajuan event…'`. `Gabung` dilarang brief; juga mengganti meta statis dengan versi lebih lemah.

### §2 Nav/skip
- **M-03** `src/components/nav/publicNav.ts:16` — `label: 'Jadwal event'`. Brief: `Jadwal Event`. Satu sumber untuk semua halaman publik, jadi perubahan ini global.
- **M-04** `src/components/nav/NavDropdown.tsx:294` — trigger `Jelajahi` memakai `text-[1rem] font-normal` sementara item nav lain `text-[13px] font-medium` (`PublicSiteHeader.tsx:113`). Brief meminta disamakan.
- **M-05** `src/pages/CommunityLandingPage.tsx:107` — skip link `Langsung ke form pendaftaran`. Brief: `Langsung ke formulir pendaftaran`.

### §3 Hero
- **M-06** `CommunityHero.tsx:28` — `'Sound 10.000 watt'` (frasa tanpa nomina). Brief: `Sound system 10.000 watt`.
- **M-07** `CommunityHero.tsx:29` — `'Terbuka untuk semua'`. Brief: `Terbuka untuk komunitas & instansi`.
- **M-08** `CommunityHero.tsx:253` — `aria-label="Keunggulan program komunitas"`. Brief: `Ringkasan fasilitas event`.
- **M-09** `CommunityHero.tsx:144` — H1 `Panggung gratis untuk komunitas Bekasi`. Brief: `Panggung tanpa biaya sewa untuk acara kamu di Bekasi`. Menghapus `gratis` dari H1 sekaligus mempersempit ke `komunitas` (formulir menerima instansi/perusahaan).
- **M-10** `CommunityHero.tsx:149` — subtitle `Venue, sound system, dan lighting sudah lengkap. Kamu tinggal bawa konsep acaranya.` Brief: `Venue, sound system, lighting, dan promosi dibantu tanpa biaya sewa. Berlaku review tim, kecocokan konsep, dan ketersediaan Jadwal Event.`
- **M-11** `CommunityHero.tsx:164` — CTA sekunder `Cek event`. Brief: `Lihat Jadwal Event` (rute `#upcoming-events` sudah benar, `:161`).
- **M-12** `CommunityHero.tsx:171` — `<aside aria-label="Data komunitas terkini">`. Brief: `Ringkasan Jadwal Event`.
- **M-13** `CommunityHero.tsx:180` — badge kanan `Live` (bahasa Inggris + dot pulse). Brief: `Berlangsung`.
- **M-14** `CommunityHero.tsx:85` — label kotak `Sedang berlangsung`. Brief: `Berlangsung`.
- **M-15** `CommunityHero.tsx:86` — label kotak `Akan datang`. Brief: `Mendatang`.
- **M-16** `CommunityHero.tsx:211` — subjudul daftar `Sedang dan akan berlangsung`. Brief: `Berlangsung dan Mendatang`.

### §3 Strip & metrik
- **M-17** `CommunitySocialProof.tsx:42` — `'Dipercaya oleh komunitas di Bekasi'`. Brief: `Dipercaya oleh penyelenggara acara di Bekasi`.
- **M-18** `CommunitySocialProof.tsx:55` — metrik ketiga `306+ Total event` dirender sejajar `285+ Event terlaksana`. Brief: sembunyikan atau beri pembeda; saat ini dua angka yang terlihat bertentangan tanpa penjelasan.

### §4 Event berikutnya
- **M-19** `CommunityUpcomingEvents.tsx:159` — badge kartu utama `Event berikutnya` / `Sedang berlangsung`. Brief: `Mendatang` (plus status baku bila perlu).
- **M-20** `CommunityUpcomingEvents.tsx:189` — label `Countdown menuju event`. Brief: `Mulai dalam`.
- **M-21** `CommunityUpcomingEvents.tsx:204` — CTA `Lihat detail event`. Brief: `Lihat detail`.
- **M-22** `CommunityUpcomingEvents.tsx:270` — tombol bawah `Lihat semua event`. Brief: `Lihat Jadwal Event` (rute `/events` sudah benar).
- **M-23** `CommunityUpcomingEvents.tsx:238-257` — dua kartu lanjutan tidak merender badge status sama sekali, padahal brief §4 menetapkan bentuk baris `Badge Mendatang | tanggal | judul | jam | lokasi`. Perubahan struktur, bukan string.

### §5 Benefit
- **M-24** `CommunityBenefits.tsx:38` — H2 `'Bukan cuma dikasih tempat.'`. Brief: `Dukungan promosi sampai Lead Sponsor.` (frasa Inggris `Lead Sponsor` di brief; pertahankan apa adanya karena itu istilah program).
- **M-25** `CommunityBenefits.tsx:41` — subjudul `'Kamu juga didukung buat berkembang. Dari sponsorship sampai promosi, semuanya buat memperbesar jangkauan.'` Brief: `Selain venue, acara kamu juga dibantu promosi agar jangkauannya makin luas.`
- **M-26** `CommunityBenefits.tsx:52-58` — kartu 1 `Dukungan sponsorship` + CTA `Lihat peluang sponsor`. Brief: `Peluang Lead Sponsor` + `Lihat peluang Lead Sponsor`. Rute `/sponsor` sudah benar (`:56`).
- **M-27** `CommunityBenefits.tsx:9-10` — kartu 2 `Promosi dan marketing` / `Event kamu kami promosiin lewat media sosial, digital signage, dan kanal mall lainnya.` Brief: `Dukungan promosi` / `Acara kamu dipromosikan lewat media sosial, layar informasi, dan kanal resmi Metmal Bekasi.`
- **M-28** `CommunityBenefits.tsx:14-15` — kartu 3 `Kembangkan komunitas`. Brief: `Jejaring antarpenyelenggara` (+ desc M-06/H-06).
- **M-29** `CommunityBenefits.tsx:19` — kartu 4 judul `Venue dan peralatan gratis`. Brief: `Venue dan peralatan tanpa biaya sewa`.

### §5 Fasilitas
- **M-30** `CommunityFacilities.tsx:30` — H2 `'Semua udah disiapin.'` Brief: `Semua sudah disiapkan.`
- **M-31** `CommunityFacilities.tsx:33` — `'Dari panggung sampai meja juri, semua fasilitas siap pakai tanpa biaya sewa.'` Brief menghapus `semua` (`fasilitas siap pakai`).
- **M-32** `CommunityFacilities.tsx:6` — `Panggung dan backdrop` / `…backdrop yang bisa diganti materinya…`. Brief: `Panggung dan rangka latar` / `…rangka latar yang materinya…`.
- **M-33** `CommunityFacilities.tsx:7` — detail `'Sound system profesional 10.000 watt …'`. Brief membuang `profesional`.
- **M-34** `CommunityFacilities.tsx:8` — `Lighting system` / `'Lighting profesional yang bikin panggung kamu makin berkesan.'` Brief: `Lighting` / `Tata cahaya panggung yang mendukung jalannya acara kamu.`
- **M-35** `CommunityFacilities.tsx:10` — `'…Metropolitan Mall Bekasi, mudah diakses pengunjung.'` Brief: `…dan mudah diakses pengunjung.`

### §5 Area & alur
- **M-36** `CommunityEventAreas.tsx:132` — `'Masih bingung milih spot buat acaramu? Lihat area lebih detail.'`. Brief: `Pilihan Area acara yang tersedia di Metropolitan Mall Bekasi.`
- **M-37** `CommunitySteps.tsx:16` — H2 `'Gampang banget, cuma 4 langkah.'` Brief: `Cukup 4 langkah untuk mendaftar.`
- **M-38** `CommunitySteps.tsx:4-7` — keempat deskripsi langkah + judul `Hari H!` (`Pilih tipe organisasi, isi form…` → `…isi formulir…, dan tulis rencana acara kamu`; langkah 2 dan 3 kehilangan SLA 5 hari kerja; `Setelah deal` → `Setelah jadwal disetujui`; `Hari H!` → `Hari H`).
- **M-39** `CommunityFAQ.tsx:9-13` — Q2–Q6 selain Q1. `Komunitas apa saja yang bisa daftar?` mengunci audiens ke komunitas, `Bisa request tanggal tertentu?` memakai `request`, Q5 salah menyebut cakupan (`komunitas lain` vs `penyelenggara lain`), Q6 menjadikan proposal wajib di kalimat pertama.

### §6 Galeri/berita/banner
- **M-40** `CommunityGallery.tsx:193` — H2 `'Lihat sendiri keseruannya.'` Brief: `Lihat suasana acaranya.`
- **M-41** `CommunityGallery.tsx:196` — `'Dokumentasi event dan update terbaru dari Metropolitan Mall Bekasi'`. Brief: `…dan kabar terbaru…` + titik akhir.
- **M-42** `CommunityGallery.tsx:290` — `Follow @metmalbekasi`. Brief: `Ikuti @metmalbekasi`.
- **M-43** `CommunityNews.tsx:63` — H2 `'Kabar terbaru dari Metmal.'` Brief: `Kabar terbaru dari Metmal Bekasi.`
- **M-44** `CommunityNews.tsx:66` — `'Update kegiatan, promo, dan informasi seputar …'`. Brief: `Informasi kegiatan, promo, dan pengumuman seputar Metropolitan Mall Bekasi.`
- **M-45** `CommunityLandingPage.tsx:141` — banner `'Ajukan acara komunitas atau bisnismu untuk diselenggarakan di Metmal Bekasi.'` Brief: `Ajukan acara komunitas, kampus, bisnis, atau instansi kamu di Metmal Bekasi.`
- **M-46** `CommunityLandingPage.tsx:145,148` — CTA banner `to="/ajukan-event"` / label `Ajukan event`. Brief: `Daftar event`, arah `#register` atau `/daftar`. Rute `/ajukan-event` adalah jalur EO formal yang justru ingin ditinggalkan brief di halaman ini.

### §7 Formulir
- **M-47** `CommunityRegistrationForm.tsx:512` — H2 `'Daftarkan komunitas kamu'`. Brief: `Daftar event di Metmal Bekasi`.
- **M-48** `CommunityRegistrationForm.tsx:515` — `'Isi form di bawah buat daftarin komunitas kamu. Tim kami bakal review dan hubungi kamu secepatnya.'` Brief: `Isi formulir di bawah untuk mengajukan acara kamu. Tim kami meninjau pengajuan dan menghubungi PIC dalam 5 hari kerja.` (SLA 5 hari hilang total dari halaman.)
- **M-49** `CommunityRegistrationForm.tsx:520` — `Chat via WhatsApp`. Brief: `Tanya lewat WhatsApp`.
- **M-50** `CommunityRegistrationForm.tsx:524,528,532,536` — panduan tiga langkah masih `form`, `company profile`, `20MB`, tanpa SLA. Brief: `formulir`, `profil organisasi atau Proposal Event`, `maks. 20 MB`, `dalam 5 hari kerja`.
- **M-51** `CommunityRegistrationForm.tsx:545` — `'Pendaftaran direview oleh tim kami'`. Brief: `Pengajuan ditinjau tim Metmal Bekasi dalam 5 hari kerja`.
- **M-52** `CommunityRegistrationForm.tsx:557` — `'Terbuka untuk semua jenis komunitas'`. Brief: `Terbuka untuk komunitas, sekolah, kampus, perusahaan, EO, NGO, dan instansi`.
- **M-53** `OrganizationTypeSelector.tsx:21-28` — delapan subjudul kartu. Enam berubah: `Musik, tari, seni, gim, hobi` · `Institusi pendidikan` / `Pihak resmi SD, SMP, SMA, dan kampus` · `Korporat, UMKM, dan usaha rintisan` · `EO profesional dan lepas` · `Organisasi siswa / kampus` / `OSIS, BEM, UKM, dan himpunan` · `Nirlaba, sosial, dan kemanusiaan` · `Dinas, kementerian, dan BUMN`.
- **M-54** `OrganizationTypeSelector.tsx:118-126` — teks penuntun di bawah grid (`Pilih salah satu tipe organisasi di atas untuk membuka kolom pengisian data.`) tidak ada; slot itu hanya berisi pesan error.
- **M-55** `CommunityContact.tsx:36` — H2 `'Ada pertanyaan? Hubungi kami!'` Tanda seru melanggar register baku; brief: `Ada pertanyaan? Hubungi kami.`
- **M-56** `CommunityContact.tsx:39` — `021-8855555 ext 214`. Brief: `ext. 214`.

### LOW — Quality Locks (tanda baca, kapitalisasi, label tautan)
- **L-01** `CommunityNews.tsx:101` — `Baca beritanya`. Brief: `Baca berita`.
- **L-02** `CommunityNews.tsx:100` — tanggal dan tautan bersebelahan tanpa pemisah; brief menetapkan `26 Agustus 2026 | Baca berita`.
- **L-03** `CommunityGallery.tsx:196`, `CommunityNews.tsx:66` — kalimat subjudul tanpa titik akhir, sementara H2 lain bertitik.
- **L-04** `CommunitySteps.tsx:7` — `Hari H!` (dua tanda seru di satu section: judul + deskripsi `Hari H tiba!`).
- **L-05** `CommunityLandingPage.tsx:139-142` — H3 `Punya ide event?` sudah sesuai; subjudul satu baris perlu spasi sebelum `bisnismu` → diganti penuh oleh M-45.
- **L-06** `CommunityFAQ.tsx:10` — `Setelah form diterima` → `formulir` (masuk M-39 tetapi dicatat terpisah karena hanya satu kata).
- **L-07** `CommunityRegistrationForm.tsx:478` — helper upload `PDF atau Word (doc/docx), maksimal 20MB`. Brief menyeragamkan `maks. 20 MB`.
- **L-08** `OrganizationTypeSelector.tsx:23` — `Corporate` → `Korporat` (bagian M-53, dicatat karena satu kata).

Pola titik/kapital yang berulang di empat deskripsi langkah dan delapan subjudul tipe organisasi tidak diberi nomor sendiri; keduanya diwakili M-38 dan M-53 sebagai satu blok agar bisa dipilih tanpa memecah per kata.

## Perlu keputusan Anda (bukan string literal)

- **D-01 · Kartu Musholla.** Brief §5 meminta `Musholla Lt. 3` keluar dari daftar area. Kartu berasal dari tabel `event_areas` (`server/schema.sql:67` menyemai `('Musholla Lt. 3', …)` dengan `is_active = true`), bukan dari kode. Perbaikannya `UPDATE event_areas SET is_active = false` di VPS, dan itu mutasi produksi. Set area di brief (`Panggung Funworld Lt. 3`, `Panggung Lt. Dasar`, `Lorong Bekasi Lt. 2`, `Parkir Timur`) juga tidak sama dengan seed: `Lorong Bekasi Lt. 2` tidak ada, sementara seed memuat empat area lain (`Atrium 2 Lt. Dasar`, `Foodventure Lt. 2`, `Gedung Parkir Mobil P7`, `Keliling Mall`) yang tidak disebut brief. Perlu keputusan: ubah data, atau ubah naskah agar cocok dengan data.
- **D-02 · Badge `Info Tenant` di kartu berita.** `NewsArticle` (`src/types/index.ts:188-202`) tidak punya field kategori, dan `CommunityNews.tsx:88-102` tidak merender badge. Menambah badge berarti menambah field tipe + respons API. Ticket terpisah.
- **D-03 · Label field `Nomor WhatsApp` vs `Telepon`.** Brief §7 hanya menyebut `Telepon kantor` untuk kontak, bukan label field. Label formulir sekarang `Nomor WhatsApp` (`CommunityRegistrationForm.tsx:380`) dan konsisten dengan alur koordinasi; jangan diubah tanpa keputusan.
- **D-04 · Duplikasi label tipe organisasi di empat tempat.** `organizationTypeLabels.ts:4-12`, `CommunityRegistrationForm.tsx:15-24`, `OrganizationTypeSelector.tsx:21-28`, dan chip admin `CommunityRegistrationSection.tsx:25`. M-53 wajib mengubah tiga yang publik sekaligus (chip admin punya kosakata sendiri).

## Catatan implementasi (tidak perlu keputusan)

- **`Jadwal Event`** diterapkan sesuai naskah brief §2. Karena `publicNav.ts` adalah satu sumber header, perubahan ini ikut tampil di semua halaman publik, bukan hanya `/`. Itu efek yang diharapkan, bukan penyimpangan.
- **Formatter jam** tidak perlu menyentuh permukaan lain. `parseTimeRange` sudah ada; format `06.00 - 10.00 WIB` dibentuk lokal di `CommunityUpcomingEvents` (dua titik render).

## Sudah sesuai brief (tidak perlu disentuh)

Badge hero `285+ Event terlaksana` · CTA utama `Daftar event` → `/daftar` (hero, sticky, footer) · header kartu `Jadwal terdekat` · metrik `285+ Event terlaksana` dan `133+ Penyelenggara` · FAQ H2 · Area H2 · pola `aria-label="Lihat N foto {area}"` · fasilitas item 4 (50 kursi) dan 6 (meja juri) · judul langkah 01–03 · `Dokumentasi event` · `Lihat semua galeri` · `Lihat foto` · `Lihat semua berita` · tiga kartu kontak (Andy, Uca, email) · `Senin sampai Jumat, jam kerja` · `* Wajib diisi` (kecuali klaim `aman`) · `Kirim pendaftaran` · `Tipe organisasi *` + sr-only `(wajib diisi)` · copyright footer · label ARIA logo/mode gelap/buka menu.

## Catatan verifikasi

Tes yang akan gagal saat copy diganti dan harus ikut diperbarui (bukan dihapus): `src/components/community/__tests__/CommunityHero.test.tsx:16,28,37`, `CommunityLandingHeadings.test.tsx:113`, `CommunityFAQ.test.tsx`, `CommunitySteps.test.tsx`, `CommunityRegistrationForm.test.tsx`, dan `src/data/featureDocs.ts:703` (`Tombol "Daftar event" dan "Cek event"`). Gate setelah eksekusi: `npm run build` + seluruh vitest yang menyentuh `src/components/community/**` + `src/components/nav/**` + smoke `/` di browser (light/dark, 390×844 dan 1440×900).
