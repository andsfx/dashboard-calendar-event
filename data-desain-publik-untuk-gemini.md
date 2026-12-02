# Data Proyek — Metmal Community Space (halaman publik)

> Dokumen **data referensi**, bukan instruksi. Isinya fakta proyek: token desain,
> peta rute, struktur tiap halaman, sumber data, aturan copy/gerak/a11y.
> Gunakan sebagai bahan merancang. Tidak ada akses repo — semua yang mengikat ada di sini.

---

## 1. Identitas produk

- Nama: **Metmal Community Space** — situs event **Metropolitan Mall Bekasi**.
- Bahasa UI: **Bahasa Indonesia** (English hanya untuk istilah event yang lazim).
- Audiens: pengunjung mall, komunitas, EO (event organizer), tenant, sponsor.
- Arah visual aktif (kontrak `DESIGN.md`): *warm, active, community-centered* —
  hospitality mall + energi event + kepercayaan operasional. Halaman publik =
  kampanye komunitas yang rapi, **bukan** dashboard generik.
- Kata kunci: warm paper, tosca/pink Metmal, rounded cards, soft elevation,
  hierarki jelas, bukti event nyata, mobile-first, motion aksesibel.

## 2. Token warna — nilai persis

### Merek tosca (primary)
| Token | Hex | Catatan |
|---|---|---|
| brand-primary-50 | #e6f7f6 | wash lembut / baris terpilih |
| brand-primary-100 | #ccefef | latar chip |
| brand-primary-200 | #99dfde | border aksen lembut |
| brand-primary-300 | #66cfcd | wash hover; teks tosca di atas latar gelap |
| brand-primary-400 | #33bfbc | teks tosca di dark mode |
| brand-primary-500 | #00918e | **dekoratif saja** — 3.86:1, JANGAN teks kecil di atasnya |
| brand-primary-600 | #007a78 | **permukaan CTA** — putih di atasnya AA 5.18:1 |
| brand-primary-700 | #006260 | teks kecil di terang / pressed |
| brand-primary-800 | #004a48 | jarang |
| brand-primary-900 | #003230 | jarang |
| brand-primary-950 | #001a18 | panel gelap permanen |

### Merek pink (secondary)
| Token | Hex |
|---|---|
| brand-secondary-50 | #fdf2f6 |
| brand-secondary-100 | #fce7ef |
| brand-secondary-200 | #f9c5d7 |
| brand-secondary-300 | #f49ab8 |
| brand-secondary-400 | #ee95a9 |
| brand-secondary-500 | #e24378 |
| brand-secondary-600 | #c2185b (AA 4.90:1 di wash pink 14%) |
| brand-secondary-700 | #a82150 (teks badge di wash pink) |
| brand-secondary-800–950 | #8a1c43 / #721a3a / #440a1f |

### Netral (warm, bukan slate dingin)
| Peran | Token | Light | Dark |
|---|---|---|---|
| latar halaman | `--wf-page` | #f8f7f0 | #0e1612 |
| kartu / panel | `--wf-board` | #fdfcf6 | #16211b |
| panel sekunder | `--wf-board-2` | #f2f0e6 | #121a15 |
| tinta utama | `--wf-ink` | #16211b | #eef2ea |
| tinta sekunder | `--wf-ink-muted` | #58645a | #a9b4a5 |
| garis | `--wf-rule` | rgba(22,33,27,.14) | rgba(255,255,255,.14) |
| garis kontrol (border input) | `--wf-rule-control` | #7d847e | #969b98 |
| aksen aksi | `--wf-accent` | #00706e (5.77:1 di board) | #33bfbc (7.35:1) |
| tinta di atas aksen | `--wf-accent-ink` | #ffffff | #06120f |
| aksen hover | `--wf-accent-hover` | #005f5e | #66cfcd |
| status live | `--wf-live` | #046a4e (6.43:1) | #34d399 (8.62:1) |
| status action | `--wf-action` | #9a4a06 (6.09:1) | #fbbf24 (9.92:1) |
| status danger | `--wf-danger` | #b91c1c (6.29:1) | #fca5a5 (8.73:1) |

Ramp slate lama dipetakan ke warm: slate-50 #f8f7f0, slate-100 #fdfcf6,
slate-200 #edeee2, slate-300 #bcc1b5, slate-400 #7d8579, slate-500 #586056,
slate-600 #626b60, slate-700 #4a554c, slate-800 #2d382f, slate-900 #16211b,
slate-950 #0e1612.

### Status semantik
- Success: emerald. Warning: amber/orange. Error: rose (`#be123c` di terang, rose-400 di gelap). Info: blue atau tosca.
- Data-viz boleh amber/emerald/blue di luar aksen merek (khusus encoding data).

## 3. Aturan kontras (hasil audit, mengikat)

- Teks normal ≥ 4,5:1; teks besar / ikon / garis kontrol ≥ 3:1; di terang DAN gelap.
- `#00918e` (tosca 500) di belakang teks = 3.85:1 → **gagal**. Permukaan ber-teks wajib `brand-primary-600` #007a78 atau `--wf-accent`+`--wf-accent-ink`.
- Pasangan aksen dashboard terukur: 5.85:1 (terang), 7.88:1 (gelap).
- Pink: maksimal **satu** sinyal per region viewport. Dilarang untuk CTA utama, wash section penuh, error, focus ring, header login.
- Error light `#be123c` = 6.12:1 di atas kartu; `rose-600` #ec003f hanya 4.40:1 → gagal.
- Tab non-aktif dulu 4.16:1 (gagal) → sekarang `--wf-ink-muted` 6.6:1.
- Riwayat audit axe: 8 rute publik × 5 viewport × 2 tema → 34/34 lulus, 0 pelanggaran (2026-11-11). Sebelum perbaikan ada 39 node gagal kontras di tema gelap pada formulir survei tenant.

## 4. Tipografi

- Display: **Bricolage Grotesque**; Body: **Geist**; Mono: Geist Mono.
- Skala: 2xs 10px · xs 12px · sm 14px · base 16px · lg 18px · xl 20px · 2xl 24px · 3xl 30px · 4xl 36px · 5xl 48px · 6xl 60px · 7xl 72px.
- Hero landing: H1 `text-[2.5rem] sm:text-6xl`, tracking tight, leading ~1.05.
  Contoh copy nyata: **"Panggung tanpa biaya sewa untuk acara kamu di Bekasi"**.
- H2 section landing: `text-4xl sm:text-5xl`, bold, `text-balance`. **Tanpa eyebrow di atas H2.**
- Hero /events: H1 `text-[clamp(2rem,5vw,3.25rem)]`, leading 1.08.
- Body: `text-base` s/d `text-lg`, leading 7–8. Metadata/chip `text-sm`.
- Landing pakai ritme `py-16 sm:py-24 lg:py-32`; kontainer `max-w-7xl`, FAQ `max-w-5xl`, padding `px-4 sm:px-6`.

## 5. Bentuk, bayangan, gerak

| Token | Nilai | Pemakaian |
|---|---|---|
| `--radius-sm` | 4px | chip kecil |
| `--radius` / `--radius` (md) | 8px | — |
| `--radius-md` | 12px | **kontrol form/produk** (`--radius-control`) |
| `--radius-lg` | 16px | kartu produk (`--radius-card`) |
| `--radius-2xl` | 24px | panel (`--radius-card-lg`) |
| `--radius-3xl` | 32px | **kartu kampanye** (`--radius-campaign-card` = 2rem) |
| `--shadow-card-soft` | 0 1px 3px rgba(22,33,27,.06) | kartu diam |
| `--shadow-card-raised` | 0 18px 45px rgba(22,33,27,.08) | kartu interaktif hover |
| `--shadow-lg` | 0 10px 15px -3px rgba(22,33,27,.06), 0 4px 6px -4px rgba(22,33,27,.04) | elevated |
| `--ease-out-expo` | cubic-bezier(0.22, 1, 0.36, 1) | reveal, hero entrance, modal, toast |

Semua shadow memakai tinta hangat `rgba(22,33,27,…)`; slate dingin dilarang di permukaan brand.

## 6. Peta rute publik

| Path | Komponen (file) | Fungsi |
|---|---|---|
| `/` | CommunityLandingPage.tsx | landing utama |
| `/events` | EventsLandingPage.tsx | jadwal event + filter |
| `/events/:id` | EventPublicDetailPage.tsx | detail event |
| `/gallery` | GalleryIndexPage.tsx | galeri album |
| `/gallery/:slug` | GalleryAlbumPage.tsx | album foto |
| `/news` | NewsIndexPage.tsx | indeks berita |
| `/news/:slug` | NewsArticlePage.tsx | artikel |
| `/sponsor` | SponsorLandingPage.tsx | sponsor + form lead |
| `/docs` | DocsPage.tsx | dokumentasi fitur |
| `/kolaborasi` | ExhibitionsLandingPage.tsx | landing kolaborasi |
| `/kolaborasi/:id` | ExhibitionsLandingPage.tsx | detail kolaborasi |
| `/pameran` | Redirect → `/kolaborasi` | — |
| `/pameran/:id` | sama dengan `/kolaborasi/:id` | — |
| `/tenants` | TenantDirectoryPage.tsx | direktori tenant |
| `/daftar` | RegistrationPage.tsx | pendaftaran komunitas |
| `/ajukan-event` | EventSubmissionPage.tsx | pengajuan event (draft) |
| `/kolaborasi-tenant` | TenantCollaborationPage.tsx | pengajuan kolaborasi tenant |
| `/partisipasi-tenant` | TenantParticipationPage.tsx | booth & voucher |
| `/community` | CommunityDirectoryPage.tsx | direktori komunitas |
| `/survey/:eventId` | survey/SurveyPage.tsx | survei anonim (tanpa header) |
| `/tenant-survey` | survey/TenantSurveyEventPicker.tsx | pilih event survei tenant |
| `/tenant-survey/:eventId` | survey/TenantSurveyPublicPage.tsx | survei tenant anonim (tanpa header) |
| `/digitalposter` | DigitalPosterPage.tsx | iframe kios layar penuh (tanpa header) |
| `/letter/:id` | PublicLetterViewer.tsx | viewer surat publik |
| `/tenant-survey-results` | survey/TenantSurveyResultsPage.tsx | memakai chrome dashboard (di luar lingkup desain publik) |

## 7. Header publik (satu-satunya chrome bersama)

- Komponen: `components/nav/PublicSiteHeader.tsx` + `NavDropdown.tsx`.
- Bar tinggi **64 px** di semua lebar; kontainer `max-w-7xl` (logo tidak bergeser antar halaman).
- Logo kiri → `/`.
- Nav desktop (`hidden lg:flex`), 5 tujuan primer:
  **Jadwal Event** /events · **Galeri** /gallery · **Berita** /news ·
  **Kolaborasi** /kolaborasi · **Tenant** /tenants
- Dropdown **"Jelajahi"** (tujuan sekunder):
  Direktori komunitas /community · Sponsor /sponsor · Kolaborasi tenant /kolaborasi-tenant ·
  Booth dan voucher /partisipasi-tenant · Ajukan event /ajukan-event · Dokumentasi /docs
- CTA tunggal header: **"Daftar event"** → /daftar (disembunyikan di /daftar).
- Toggle tema di kanan.
- Tombol **"Menu"** berlabel teks (bukan ikon saja) di semua lebar < lg.
- Penanda aktif: rute turunan dipegang induknya (`/events/:id` → Jadwal Event,
  `/gallery/:slug` → Galeri, `/news/:slug` → Berita, `/kolaborasi/:id` → Kolaborasi),
  tepat satu `aria-current="page"`; item dropdown yang cocok rute aktif juga ditandai.
  Trigger dropdown memakai `aria-expanded` (bukan `aria-current`).
- Label/tujuan hanya boleh dideklarasikan di `components/nav/publicNav.ts`.
- Konteks hero navbar: header transparan/di atas hero gelap di beberapa halaman;
  scrim/overlay boleh (pengecualian sah).

## 8. Struktur landing `/` (satu konversi)

Urutan section (komponen di `components/community/`):

1. **Hero** (`CommunityHero`) — 2 kolom ≥lg: kiri copy, kanan papan data komunitas realtime.
   H1: "Panggung *tanpa biaya sewa* untuk acara kamu di Bekasi".
   Paragraf penawaran + syarat: venue, sound system 10000 watt, lighting, promosi
   dibantu tanpa biaya sewa; berlaku review tim, kecocokan konsep, ketersediaan jadwal.
   Chip fakta: "Tanpa biaya sewa (sesuai review)", "Sound system 10.000 watt",
   "Terbuka untuk komunitas & instansi". Copy harus tetap di atas 87% tinggi hero
   agar tidak menimpa band gradien yang terang.
   Metrik: `Event terlaksana`, `Penyelenggara`, `Total event` — dari `communityStats` (data nyata).
   Nol tampil `0`, **bukan** `0+`.
2. **Social proof** (`CommunitySocialProof`) — metrik sama dengan hero (tepat di bawah hero).
3. **Agenda** (`CommunityUpcomingEvents`) — H2 "Agenda event" (event bulan ini + mendatang).
4. **Keuntungan** (`CommunityBenefits`) — H2 "Keuntungan mengadakan acara di Metmal."
   (tiga baris: dukungan promosi, jejaring antarpenyelenggara, venue dan peralatan).
5. **Sponsor** (`CommunitySponsor`) — section sendiri `#sponsor`, H2 "Dukungan promosi
   sampai Lead Sponsor.", CTA "Lihat peluang Lead Sponsor" → `/sponsor`, plus fine-print
   bahwa bentuk dukungan ditentukan lewat review. Pemisahan dari Keuntungan adalah
   keputusan pengguna 2026-11-29 (`docs/AUDIT-landing-prototype-2026-11-29.md` §3.4).
6. **Fasilitas** (`CommunityFacilities`) — H2 "Semua sudah disiapkan."
7. **Foto area event** (`CommunityEventAreas`) — H2 "Area di Metropolitan Mall Bekasi";
   anchor `#areas` harus stabil karena komponen mengembalikan null bila tidak ada area.
8. **Cara daftar** (`CommunitySteps`) — H2 "Cukup 4 langkah untuk mendaftar."
9. **FAQ** (`CommunityFAQ`) — H2 "Masih ragu? Ini jawabannya."
10. **Galeri** (`CommunityGallery`) — H2 "Lihat suasana acaranya."
11. **Berita** (`CommunityNews`) — H2 "Kabar terbaru dari Metmal Bekasi."
12. **Banner "Punya ide event?"** — kartu aksen solid, tepat di atas form registrasi.
13. **Form registrasi** (`CommunityRegistrationForm`) — embed; anchor `#register`.
14. **Kontak** (`CommunityContact`) — H2 "Ada pertanyaan? Hubungi kami." (section gelap, teks putih).

> Urutan di atas adalah urutan render aktual `CommunityLandingPage.tsx`
> (Hero → SocialProof → Agenda → Benefits → Sponsor → Facilities → EventAreas →
> Steps → FAQ → Gallery → News → banner → form → Contact).

Konversi: **semua CTA "Daftar event"** (hero, header, panel mobile, sticky bar mobile,
footer — 5 tempat, 1 label) → `/daftar`. CTA sekunder hero "Lihat Jadwal Event" →
section agenda. Satu pengecualian: banner "Punya ide event?" di atas `#register`
menarget anchor yang sama.

Sticky CTA mobile tidak boleh menabrak toast/panel nav (toast naik ke `bottom-24`,
panel nav `overflow-y:auto`).

## 9. Struktur /events

- Hero (`EventsHeroSection`): H1 "Jadwal event", H2 pendukung, deskripsi
  "Jadwal event yang sedang berlangsung dan akan datang di Metropolitan Mall Bekasi."
- Filter bar (`EventsFilterBar`): pencarian + kategori + status + rentang tanggal; sentinel "Semua".
- Rail section (`EventsRailSection`): section "Sedang berlangsung", "Mendatang", "Selesai"
  dengan kartu `HighlightEventCard`; kartu punya poster, kategori, status, tanggal, lokasi.
- Kalender section (`EventsPageSections`) H2 3xl–5xl.
- CTA section: H2 "Mau mengadakan event di Metmal?" → /ajukan-event.
- Footer publik.
- Status kosong/filter kosong/gagal memuat wajib ada (`EventsErrorState`).
- Status badge kosakata: **Berlangsung / Mendatang / Selesai**.

## 10. Struktur /events/:id

- Poster banner, judul, `StatusBadge`, `CategoryBadges`, tanggal (multi-hari & rekursif
  didukung), lokasi, penyelenggara.
- Aksi: tambah ke Google Calendar, unduh ICS, dialog sinkronisasi, salin tautan, bagikan WhatsApp.
- Galeri foto event, galeri video, section partisipasi tenant, CTA survei bila aktif.
- State: memuat (skeleton ber-aria-label "Memuat detail event"), gagal memuat + retry,
  event tidak ditemukan.

## 11. Struktur galeri / berita / direktori

- **/gallery**: daftar album (judul album, tema tahunan, tanggal, jumlah foto, cover).
  Aksi: ekspor PDF (modal lazy). State: memuat, kosong, gagal + retry.
- **/gallery/:slug**: header album + grid foto + lightbox (klik foto, Escape tutup,
  panah navigasi, fokus kembali ke thumbnail).
- **/news**: daftar kartu artikel (gambar, tanggal panjang "12 November 2026", judul, ringkasan).
- **/news/:slug**: artikel dengan `MarkdownBody`, gambar utama, tanggal, back link.
- **/tenants**: direktori tenant — input cari, filter kategori (sentinel "Semua"),
  kartu tenant dengan lokasi/unit. State kosong vs kosong-karena-filter dibedakan.
- **/community**: direktori organisasi — cari, filter tipe organisasi, badge tipe dengan
  aksen pastel (kontras diukur terhadap latar badge sendiri).

## 12. Struktur sponsor /docs /kolaborasi

- **/sponsor**: daftar event yang membuka sponsorship, paket/benefit, lalu form lead
  (event, perusahaan, PIC, telepon, email, pesan) di anchor `#sponsor-form`,
  H2 "Tertarik mendukung event?". Validasi email/telepon, error per field, sukses jelas.
- **/docs**: dokumentasi fitur berpencarian (`docs-search`), daftar isi sticky,
  filter per pengguna, section H2 per fitur, tautan eksternal ArrowUpRight.
- **/kolaborasi**: landing proposal kolaborasi/pameran untuk tenant; detail
  `/kolaborasi/:id` berisi brief, area tersedia, syarat, CTA "Ajukan Kolaborasi".
- **/kolaborasi-tenant**: alur pengajuan (H2 "Alur pengajuan" + "Formulir pengajuan"),
  pilih tenant (search select) atau isi manual, unit, kategori, kontak, judul, tipe,
  perkiraan pengunjung, deskripsi, lampiran file. Validasi per field + error inline.
- **/partisipasi-tenant**: alur pengajuan booth & voucher; pilih event, opsi booth/voucher
  (grup opsi), area, kontak, validasi. State: memuat opsi, gagal, kosong.
- **/ajukan-event**: form pengajuan event publik (sub-website, acara, tanggal mulai/selesai,
  jam, lokasi, EO, PIC, telepon, kategori, keterangan) → masuk antrian draft admin.
  Ada honeypot anti-spam. Sukses: konfirmasi + langkah lanjut.
- **/daftar**: halaman tunggal berisi form registrasi yang sama dengan embed landing —
  tanpa logika baru; untuk distribusi link (bio IG, WA, QR).

## 13. Struktur survei anonim (tanpa header)

- `/survey/:eventId` (SurveyPage): rating slider per aspek (mall: kebersihan & fasilitas,
  pelayanan staf, koordinasi & komunikasi, keamanan; EO: kualitas acara, dsb.),
  pertanyaan berskala, saran teks, data demografis opsional (nama, email, telepon, pekerjaan).
  RatingSlider = `role="radiogroup"` dengan roving tabindex + tombol panah.
  State: memuat, sudah pernah mengisi (duplikat), sukses (SurveySuccess), gagal.
- `/tenant-survey` (picker event) dan `/tenant-survey/:eventId` (form tenant):
  pilih event → form multi-bagian (profil tenant, penilaian, rekomendasi) dengan
  `TenantSearchSelect`, `RadioGroup`, `NativeSelect`, `Textarea`; cek duplikat via fingerprint.
- Sengaja **tanpa header publik**: responden tidak boleh tergoda meninggalkan form.

## 14. Halaman dokumen

- `/letter/:id`: viewer surat PDF inline (iframe) + tombol unduh (PDF), back link,
  state memuat/gagal/tidak ditemukan. Permukaan dokumen tetap putih di kedua tema.
- `/digitalposter`: iframe kios layar penuh `https://slideshow-digitalposter.vercel.app/display`,
  tanpa chrome navigasi.

## 15. Gerak (motion)

- Reveal saat scroll: fade + naik (`opacity` + `y`), durasi ~0,5 s, stagger 0,06 s,
  easing `--ease-out-expo` (0.22, 1, 0.36, 1). Dijalankan GSAP; CSS hanya pre-state
  dan end state fallback.
- Hero entrance + parallax halus.
- Fallback: reduced motion / chunk gagal / chunk macet > 2,5 s → end state langsung,
  konten **tidak boleh** permanen tak terlihat.
- Interaksi hover/active (elevasi kartu, warna) tetap CSS dengan guard `motion-reduce`.
- Dilarang: animasi kontinu besar di mobile, blur/glow dekoratif berat di layar kecil.
- `prefers-reduced-motion: reduce` → durasi 0.01 ms global.

## 16. Aksesibilitas (syarat)

- Ring fokus terlihat di semua elemen interaktif (warna tosca; `#33a8a5` gagal 3:1 → dilarang).
- Keyboard: nav, dropdown (Escape menutup, panah), form, accordion FAQ, kartu pilihan radio.
- `aria-expanded` untuk dropdown; `aria-current="page"` untuk tujuan aktif.
- Label untuk semua field; `aria-invalid` + `aria-describedby` saat salah; error per field.
- Ikon dekoratif `aria-hidden`; gambar informatif punya alt bermakna.
- Target sentuh ≥ 44 px di mobile.
- Modal/dialog: fokus masuk, Escape menutup, fokus kembali ke pemicu.
- Struktur heading berurutan (h1 tunggal per halaman, lalu h2 section).

## 17. Gaya copy

- Indonesia-first. CTA verba jelas: "Daftar Event", "Hubungi Kami", "Cara Daftar",
  "Fasilitas", "Promosi & Marketing", "Pendaftaran Terkirim".
- Hindari: "Contact Us", "Looking for Sponsor & Support", "Lihat Benefits", slang
  berlebihan di section formal.
- Status jadwal: "Berlangsung", "Mendatang", "Selesai" — bukan "Live"/"Segera Hadir".
- Pesan error ke user selalu Bahasa Indonesia, menyebut sebab + langkah lanjut.
- Tanpa data karangan: metrik, tren, nama, aktivitas harus dari data nyata; mockup
  memakai placeholder yang jelas ditandai.

## 18. Komponen yang tersedia (shadcn/ui, sudah ter-install penuh)

`button` `input` `textarea` `label` `native-select` `select` `checkbox` `radio-group`
`switch` `dialog` `sheet` `tabs` `table` `badge` `card` `skeleton` `empty` `tooltip`
`popover` `dropdown-menu` `accordion` `avatar` `separator` `alert` `progress` `slider`
`sonner` `pagination` `breadcrumb` `command` `carousel` `toggle` `toggle-group` `form`
`skeleton` `aspect-ratio` `scroll-area` `sidebar` `collapsible` `context-menu` `hover-card`
`menubar` `navigation-menu` `resizable` `calendar` `chart` `input-otp` `item` `kbd`
`combobox` (via command) `drawer` `field` `input-group` `spinner` `button-group` `toast`

Ikon: **lucide-react**, ukuran `size-4`/`size-3.5`; ikon di dalam tombol otomatis 16 px.

Komponen domain lama yang sudah ada (jangan digambar ulang dari nol, tapi boleh diubah
tampilannya): `StatusBadge` (Berlangsung/Mendatang/Selesai), `CategoryBadges`,
`PhotoLightbox`, `EventPhotoGallery`, `MarkdownBody`, `RevealSection`,
`Community*` (Hero, Benefits, Facilities, Steps, FAQ, SocialProof, UpcomingEvents,
Gallery, News, Contact, EventAreas), `EventsHeroSection`, `EventsFilterBar`,
`EventsRailSection`, `HighlightEventCard`, `TenantSearchSelect`, `RatingSlider`,
`SurveySuccess`, `CalendarSyncDialog`, `ExportPdfModal`.

## 19. Batasan perilaku (desain tidak boleh memecahkannya)

- Header bersama tidak boleh ditulis ulang per halaman; tujuan/label hanya di `publicNav.ts`.
- Survei anonim & `/digitalposter` tetap tanpa header.
- Satu intent konversi `/daftar`; label CTA tidak boleh bercabang.
- Form memakai validasi client-side manual (bukan zod di klien) dan mengirim ke REST
  `POST /api/v1/registrations`, `/sponsor-leads`, `/survey/submit`, `/tenant/submit`,
  `/drafts` (publik).
- Data dibaca dari `GET /api/v1/events`, `/themes`, `/holidays`, `/news`, `/albums`,
  `/areas`, `/tenant/events`, `/directory`, `/sponsor/events`.
- Halaman dashboard (`/dashboard/*`) di luar lingkup.

## 20. Fakta lingkungan

- Stack: React 19 + TypeScript + Vite + Tailwind v4, SPA.
- Breakpoint yang dipakai proyek: mobile 375 px, tablet 768 px, desktop 1280 px.
- Dark mode = kelas `.dark` di `<html>`; token netral flip sendiri.
- Route lazy-loaded; skeleton halaman tersedia.
