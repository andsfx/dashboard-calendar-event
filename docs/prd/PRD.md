# PRD — Dashboard Calendar Event (Metropolitan Mall Bekasi)

Status: **AKTIF** · Terakhir disusun: 2026-11-29 · Sumber kebenaran fitur teknis: [SPEC.md](SPEC.md), [CONTEXT.md](CONTEXT.md), [adr/](adr/)

Dokumen ini adalah PRD produk: apa yang dibangun, untuk siapa, dan mengapa. Rincian perilaku per konteks tetap di `docs/prd/SPEC.md`; keputusan arsitektural tetap di ADR. Jika PRD dan SPEC bertentangan, SPEC menang untuk perilaku, PRD menang untuk arah produk — lalu salah satunya diperbarui.

---

## 1. Ringkasan Produk

**Dashboard Calendar Event** adalah sistem operasional event dan pemasaran publik untuk **Metropolitan Mall Bekasi** (satu mall). Satu produk, dua muka:

1. **Community Hub (publik)** — permukaan pemasaran dan layanan tanpa login: jadwal event, galeri, berita, direktori komunitas dan tenant, pameran & aktivasi, sponsorship, serta semua formulir pengajuan (komunitas, event EO, kolaborasi tenant, partisipasi tenant, sponsor, survei).
2. **Dashboard (admin)** — permukaan operasional ber-login untuk mengelola jadwal event, antrian draft, pengajuan masuk, survei, konten, surat, pengguna, dan log aktivitas.

**Masalah yang diselesaikan:** pengelolaan event mall sebelumnya manual dan tersebar. Sistem ini memusatkan siklus event — pengajuan masuk → kurasi (draft) → jadwal resmi → publikasi → feedback — dalam satu tempat, dengan situs publik yang selalu mencerminkan data operasional.

**Janji inti (dari PRODUCT.md):** membawa komunitas tampil di Metropolitan Mall Bekasi dengan dukungan praktis — venue, sound system, lighting, promosi, dan peluang kolaborasi — melalui proses kurasi yang jelas.

## 2. Pengguna & Aktor

### 2.1 Non-login (publik)

| Aktor | Kebutuhan | Boleh | Tidak boleh |
|---|---|---|---|
| **Pengunjung publik** | Menemukan event, galeri, berita, tenant | Baca semua permukaan publik; isi Survey Kepuasan | Melihat Draft, Event `draft`, apa pun di dashboard |
| **Pendaftar (EO/komunitas/sekolah/perusahaan/lembaga)** | Mengajukan event kolaborasi | Submit Community Registration (`/daftar`) | Dashboard; mengubah status pengajuan sendiri |
| **Pengaju event (EO/komunitas)** | Mengajukan event masuk antrian Pendaftaran | Submit Community Registration (`/daftar`); `/ajukan-event` dialihkan ke `/daftar` | Dashboard; mengubah status pengajuan sendiri |
| **Tenant** | Mengajukan event kerja sama; ikut memeriahkan event terjadwal | Submit Kolaborasi Tenant (`/kolaborasi-tenant`); submit Partisipasi Tenant (`/partisipasi-tenant`); cek status lewat kode pengajuan + nomor telepon; isi Evaluasi Tenant anonim | Antrean admin; mengubah status |
| **Sponsor** | Melihat event yang punya proposal; menyatakan minat | Baca Landing Sponsor; submit Minat Support | Dashboard |
| **Responden survei** | Memberi feedback | Isi Survey Kepuasan (`/survey/:eventId`) dan Evaluasi Tenant (`/tenant-survey`) tanpa login | Melihat data responden lain |

### 2.2 Ber-login (dashboard)

| Peran | Ringkas | Tidak boleh |
|---|---|---|
| **superadmin** | Semua admin + manajemen pengguna | — |
| **admin** | CRUD Event/Draft/Tema/Area; review semua pengajuan; kelola opsi form partisipasi; survey config; konten; activity log; export | User management |
| **viewer** | Lihat dashboard (registrasi, kolaborasi & partisipasi tenant, survey, export); read-only | Semua mutasi Event/Draft; kelola users/tema/settings |
| **demo** | Akun peragaan: melihat SELURUH permukaan dashboard termasuk users + activity log | Semua mutasi — ditegakkan backend (`READ_ONLY_ACTIONS`), bukan hanya disembunyikan di UI |
| **eo_tenant** | Evaluasi Tenant untuk event yang ditugaskan (scope `assigned_events` ditegakkan di route) | Operasional event penuh; analytics tenant_relation |
| **tenant_relation** | Hasil & export Evaluasi Tenant | Edit Event/Draft; operasional penuh |

Matriks capability lengkap: SPEC §2.1. Source of truth implementasi: `usePermission` (`src/hooks/usePermission.ts`) + `requireRole` (`server/src/auth.js`).

## 3. Tujuan Produk & Ukuran Sukses

1. **Konversi pengajuan** — organisasi berkualitas menjadi registrasi kolaborasi yang lengkap. Sinyal: jumlah registrasi masuk, penurunan submit yang gagal/bingung.
2. **Discoverability jadwal** — event mendatang mudah ditemukan dan dipahami (jadwal publik, permalink detail yang shareable, unduh PDF).
3. **Efisiensi operasional admin** — mengelola event, draft, pengajuan, galeri, dan survei dengan langkah manual lebih sedikit; status dan antrian selalu terbaca.
4. **Akurasi publik** — situs publik tidak boleh menampilkan data internal (Draft, Event `draft`) dan tidak boleh melenceng dari jadwal operasional.
5. **Kepercayaan** — klaim dukungan gratis/pendampingan selalu disertai proses dan syarat ("Sesuai kurasi dan ketersediaan jadwal"; "Tim kami akan menghubungi PIC dalam 5 hari kerja").

Sinyal sukses detail: PRODUCT.md §Success Signals.

## 4. Ruang Lingkup Fitur

### 4.1 Situs publik (tanpa login)

| Area | Rute | Ringkas |
|---|---|---|
| Community Hub landing | `/` | Hero + papan data realtime, social proof, jadwal terdekat, keuntungan, section sponsor, fasilitas, foto area (lightbox), alur 4 langkah, FAQ, galeri + Instagram, berita, banner ajakan, form registrasi, kontak |
| Jadwal event | `/events`, `/events/:id` | Jadwal publik + permalink detail shareable; unduh PDF jadwal; partisipasi tenant yang disetujui tampil di detail (tanpa PII) |
| Galeri | `/gallery`, `/gallery/:slug` | Album foto event |
| Berita | `/news`, `/news/:slug` | Artikel berita |
| Sponsorship | `/sponsor` | Landing sponsor: event dengan Proposal Event + form Minat Support |
| Direktori komunitas | `/community` | EO/komunitas yang pernah membuat event + statistik |
| Direktori tenant | `/tenants` | Tenant di mall |
| Pameran & aktivasi | `/kolaborasi`, `/kolaborasi/:id` (alias lama `/pameran` redirect) | Jadwal pameran, tautan aktivasi, pengajuan brand/EO |
| Pendaftaran komunitas | `/daftar` | Form pengajuan event komunitas + upload proposal |
| Pengajuan event | `/ajukan-event` | Alias lama, dialihkan ke `/daftar` |
| Kolaborasi tenant | `/kolaborasi-tenant` | Pengajuan event kerja sama tenant; tenant dari master MID; lampiran proposal opsional (PDF/Word/PNG/JPEG, ≤ 20 MB) |
| Partisipasi tenant | `/partisipasi-tenant` | Open booth dan/atau voucher pada event terjadwal; cek status via kode pengajuan |
| Survey Kepuasan | `/survey/:eventId` | Responden pengunjung/organizer; skala 1–10; tanpa login |
| Evaluasi Tenant | `/tenant-survey`, `/tenant-survey/:eventId` | Self-assessment anonim tenant; picker event → form; skala 1–5; tanpa login |
| Hasil Evaluasi Tenant | `/tenant-survey-results` | Agregat publik untuk admin & tenant_relation; panduan baca + export PDF |
| Surat | `/letter/:id` | Tampilan surat yang dibagikan |
| Dokumentasi | `/docs` | Dokumentasi publik |
| Poster digital | `/digitalposter` | Tampilan kios layar penuh, tanpa navigasi |

Navigasi publik = satu header bersama (`PublicSiteHeader`), bukan header per halaman; formulir survei anonim sengaja tanpa header publik agar responden tidak tergoda meninggalkan formulir.

### 4.2 Dashboard admin (`/dashboard/*`)

Dikelompokkan per **Dashboard Group** (istilah CONTEXT.md):

| Group | Modul |
|---|---|
| **Ringkasan** | Pusat Komando (papan triage: register "Perlu tindakan" + direktori "Semua modul", ADR 009) · Insight Cerdas (analisis otomatis + ringkasan AI opsional; disembunyikan untuk `demo`) · Analitik (tren bulanan, perbandingan tahun, kategori, model event, top lokasi, sebaran jam mulai) |
| **Kelola Event** | Jadwal Event (4 mode tampilan: Tabel/Kalender/Kanban/Timeline; filter status/kategori/prioritas/bulan + pencarian; statistik) · Antrian Draft · Tema Tahunan · Pameran & Aktivasi |
| **Interaksi** | Pendaftaran · Kolaborasi Tenant · Partisipasi Tenant (+ "Kelola opsi" dropdown form publik) |
| **Survei** | Survey Kepuasan (config per event + hasil & analytics) · Evaluasi Tenant (submit/own untuk eo_tenant) · Hasil Evaluasi Tenant (hasil & export; admin, tenant_relation, demo) |
| **Sistem** | Manajemen Pengguna (superadmin + demo lihat) · Log Aktivitas |
| **Konten** | Halaman Landing · Galeri Album · Foto Area Event (+ Pemetaan Lokasi) · Buat Surat · Berita · Sponsorship |

Visibilitas modul mengikuti peran (`getAllowedDashboardPaths`); menyembunyikan di UI bukan enforcement — enforcement ada di backend.

### 4.3 Model domain inti

- **Event** = jadwal resmi; **Draft** = antrian pra-jadwal. Dua entitas terpisah (ADR 001). Publish Draft membuat Event baru (`sourceDraftId`), menandai Draft `published=true`, dan Draft tetap di antrian sebagai arsip. Re-publish ditolak server (`success:false` + pesan Indonesia, `admin.js:540`) dan digerbangi klien lewat `canPublishDraft`.
- **Status Event** (`upcoming`/`ongoing`/`past`) **dihitung dari tanggal**, bukan diisi manual (ADR 002); kolom `events.status` di DB hanya flag lifecycle `draft|published` (ADR 008).
- **Bentuk waktu**: single / multi-day / recurring (occurrence berbagi `recurrenceGroupId`; hapus series = aksi terpisah).
- **Area** = master lokasi kanonis (`event_areas`); Event merujuk lewat `areaId` opsional; tanpa `areaId` tetap tampil di bucket "Lokasi Lainnya". Pemetaan teks `lokasi` lama ke Area adalah keputusan admin, bukan tebakan otomatis.
- **Tema Tahunan** = payung visual timeline (rentang, nama, warna); **Libur** = `libur_nasional`/`cuti_bersama` di kalender; keduanya bukan Event.

### 4.4 Alur akuisisi & feedback

| Kanal | Entitas | Alur status | Aturan kunci |
|---|---|---|---|
| Pendaftaran komunitas | `community_registrations` | `pending → reviewed → approved/rejected` + `adminNote` | Approve **tidak** auto-buat Draft/Event (ADR 003); lanjut jadwal = admin buat Draft manual |
| Pengajuan event publik | `draft_events` | progress `draft → confirm/cancel` | Masuk Antrian Draft; publish lewat aksi khusus |
| Kolaborasi Tenant | `tenant_event_proposals` | `pending → contacted → approved/rejected` + `internal_notes` | Menyetujui **tidak** membuat Event/Draft; tenant dari master MID; antrean privat (tidak ada endpoint baca publik) |
| Partisipasi Tenant | `tenant_participations` | `pending → contacted → approved/rejected` | Hanya event published yang belum mulai; cutoff otomatis H-1 ditegakkan server; kode `TPR-XXXXXX` ditampilkan sekali; yang `approved` tampil publik **tanpa PII** |
| Sponsor | `sponsor_leads` + `event_proposals` | `pending → contacted → agreed/declined` | Proposal Event = tepat satu file per Event (1-to-1 FK) |
| Survey Kepuasan | `survey_config`, `survey_responses` | config per event (`is_active`) | Skala 1–10; public boleh rating EO; terikat event. `auto_activate_after_event` ada sebagai kolom config tapi belum ada logika aktivasi otomatis yang memakainya |
| Evaluasi Tenant | `tenant_survey_config`, `tenant_event_surveys` | `draft → submitted → reviewed` | Skala 1–5; review hanya admin/superadmin (`POST /review` = `STAFF_ROLES`); tenant_relation baca hasil/analytics dengan PII stripped; naming terpisah dari Survey Kepuasan |
| Surat | `generated_letters` | active/archived/deleted | PDF dibangun di klien (jsPDF: `buildLetterPdf`/`buildSikPdf`) lalu dikirim sebagai `pdfBase64` lewat `adminAction('createLetter'/'updateLetter')`; server hanya menyimpan (ADR 004); tidak mengubah progress/status jadwal |
| Pameran & aktivasi | `exhibitions`, `exhibition_slots`, `exhibition_leads`, `exhibition_activations` | lead: `submitted → in_review/need_info → approved/scheduled/completed` atau `rejected/cancelled` | Pengajuan brand/EO (booth/activation/both); slot pameran dihitung ulang otomatis dari lead yang disetujui |

## 5. Aturan Bisnis Lintas-Cutting

1. **Dua kanal data terpisah keras** — kanal publik (baca + submit anonim, rate-limited) dan kanal admin (`adminAction` dengan `requireRole` + whitelist zod + whitelist kolom manual di route). Tidak pernah bercampur.
2. **Boundary snake_case↔camelCase** — setiap baca/tulis menyeberang mapper eksplisit (`dbEventToEventItem`, `mapRow`, dst.). Mapper melindungi boundary; zod `.passthrough()` bukan pertahanan satu-satunya.
3. **PII** — nomor telepon/email/PIC tidak pernah keluar ke permukaan publik; SQL publik membungkus PII dengan kolom tanpa-PII. Partisipasi tenant `approved` tampil tanpa kontak dan kebutuhan fasilitas.
4. **Rate limit** — semua endpoint tulis publik melewati `enforceRateLimit`; `clientIp` membaca `X-Real-IP` hasil nginx.
5. **Audit** — setiap mutasi admin dicatat `activity_logs`.
6. **Role hierarchy** — `superadmin > admin > demo > viewer > eo_tenant | tenant_relation`; `demo` read-only ditegakkan backend (`READ_ONLY_ACTIONS`); scope `eo_tenant` ditegakkan di route (`canAccessSurveyEvent`).
7. **Hapus media** — baris DB dulu, objek R2 setelah sukses; DB gagal = file tidak boleh sudah hilang.
8. **Error berbahasa Indonesia** untuk pengguna; SQLSTATE dari input klien dipetakan ke 400 dengan pesan Indonesia, bukan 500.
9. **Zona waktu operasional** Asia/Jakarta untuk derivasi status.

## 6. Arsitektur (ringkas; detail = ADR 005 + deploy/vps)

| Lapisan | Teknologi | Catatan |
|---|---|---|
| SPA | React 19 + TypeScript + Vite 6 + Tailwind v4 + shadcn/ui | Host di Vercel (`www.metmalcommunityspace.web.id`) |
| API | Express ESM (Node 20) + pg | VPS Tailscale/Caddy (`metmal.metmalcommunityspace.web.id`); nginx bind `127.0.0.1:8080` |
| DB | PostgreSQL 16 | Container di VPS; backup harian rotasi 14; migrasi SQL idempoten dijalankan **sebelum** deploy kode terkait |
| Media | Cloudflare R2 | Presign terbatas + magic-byte check; URL publik via `VITE_R2_PUBLIC_URL` |
| Auth | bcrypt + JWT (jose) dalam cookie HttpOnly `sb-access-token`/`sb-refresh-token` | `COOKIE_SAMESITE=none + Secure` wajib (SPA Vercel cross-site); pencabutan via `users.token_version` |
| Update model | Polling (useEvents 30 s, useDraftEvents 60 s, useTenantSurveys 60 s) | Tanpa realtime, tanpa global store |

Supabase **dilepas total** (ADR 005, 2026-09-08); jalur legacy Apps Script untuk surat dimatikan (ADR 004).

## 7. Di Luar Lingkup (Non-goals, eksplisit)

- Multi-mall / multi-site data model (satu mall: Metropolitan Mall Bekasi).
- Approve Community Registration → auto-spawn Draft/Event.
- Status Event sebagai workflow manual.
- Menyamakan field **EO** Event dengan role `eo_tenant`.
- Satu entitas payung "Survey" untuk Survey Kepuasan + Evaluasi Tenant.
- Pencatatan penukaran voucher tenant (bukan lingkup sistem ini; voucher = penawaran bebas teks, bukan kode unik sekali pakai).
- Pameran Casual Leasing dan penyewaan tenant tetap (bukan bagian dari open booth).

## 8. Status & Roadmap

- **Live**: mayoritas fitur pada §4.1–§4.4, diverifikasi lewat audit dan smoke produksi per fitur (`docs/prd/features/*.md` berstatus SELESAI). Pengecualian: sinkron kalender Google (`update-fitur-sinkron-kalender.md` berstatus SIAP DEPLOY — feed `/api/v1/calendar.ics` **belum dideploy ke produksi**; langganan Google dengan akun asli belum diuji); Program Voucher Tenant masih DRAF.
- **Draf (belum final)**: Program Voucher Tenant sebagai program tersendiri (`docs/prd/features/draft-voucher-tenant.md`) — konsep, belum disetujui; bentuk voucher pada Partisipasi Tenant sudah live.
- **Proyek berjalan terus** (framing CONTEXT.md "Presentasi Project"): fase 1 live, roadmap berkembang; bukan produk yang dianggap "selesai sempurna".

## 9. Kualitas & Gerbang

- Build: `npm run build` (tsc + vite) wajib lulus setiap perubahan.
- Unit: vitest (`NODE_ENV=test`), suite penuh dengan `--maxWorkers=2` di mesin ini; tes colocated di `__tests__/`.
- E2E & a11y: Playwright + axe-core (7 rute publik `PUBLIC_ROUTES` × 5 viewport × 2 tema, plus tes interaksi & harness self-check; gerbang a11y 0 pelanggaran).
- Audit harness dashboard di-commit (ADR 006).
- Aksesibel secara default: keyboard, screen reader, reduced motion, kontras, label — non-negotiable (PRODUCT.md).

## 10. Referensi

- [SPEC.md](SPEC.md) — perilaku per konteks, acceptance criteria, capability matrix
- [CONTEXT.md](CONTEXT.md) — glossary bahasa bersama (pakai kosakatanya: Event/Draft, Area, Kolaborasi vs Partisipasi Tenant, dst.)
- [PRODUCT.md](PRODUCT.md) — positioning, tone, user journeys
- [adr/](adr/) — ADR 001–009
- [README.md](../../README.md) — cara menjalankan, tech stack, screenshots
- [server/schema.sql](../../server/schema.sql) — DDL sumber kebenaran struktur data
