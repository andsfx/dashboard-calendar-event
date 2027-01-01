# SPEC — Dashboard Calendar Event

Domain + product spec. Source: `CONTEXT.md` + `adr/*`.  
Pipeline: grill-with-docs → **to-spec (this)** → [to-tickets](tickets/README.md) → implement.

**Not:** UI pixel spec, API OpenAPI, or implementation plan.  
**Is:** behavior, rules, actors, acceptance criteria per context — ticket-ready.

Glossary terms in **bold** match `CONTEXT.md`. Code identifiers in `backticks`.

---

## 1. Product

| | |
|--|--|
| **Name** | Dashboard Calendar Event |
| **Site** | Metropolitan Mall Bekasi (single mall) |
| **Job utama** | Operasional jadwal event mall |
| **Satelit** | Akuisisi lead, feedback, aset (gallery/surat), akses |

### 1.1 Goals

1. Admin kelola **Draft** (antrian) dan **Event** (jadwal resmi) tanpa campur istilah.
2. Publik lihat jadwal/community/gallery/survey tanpa login; tanpa data internal Draft / Event `draft`.
3. Role login (`UserRole`) membatasi surface dashboard secara konsisten.
4. Feedback terpisah: **Survey Kepuasan** vs **Evaluasi Tenant**.

### 1.2 Non-goals (explicit)

- Multi-mall / multi-site data model
- Approve **Community Registration** → auto **Draft** / **Event** ([ADR 003](adr/003-registration-not-auto-draft.md))
- Status Event sebagai workflow manual murni ([ADR 002](adr/002-event-status-from-dates.md))
- Samakan field **EO** Event dengan role `eo_tenant`
- Satu entitas payung “Survey” untuk kepuasan + tenant

---

## 2. Actors & capability

| Aktor | Auth | Boleh (ringkas) | Tidak |
|-------|------|-----------------|--------|
| **superadmin** | login | Semua **admin** + kelola user/permission | — |
| **admin** | login | CRUD Event/Draft/Tema; review Registration; review Kolaborasi & Partisipasi Tenant; kelola opsi form partisipasi; survey config; settings; activity log; export | User management (kecuali superadmin) |
| **viewer** | login | Lihat dashboard (registrasi, kolaborasi & partisipasi tenant, survey, export); read-only | Edit/delete Event/Draft; manage users/themes/settings |
| **demo** | login | Lihat SELURUH permukaan dashboard (termasuk users + activity log); read-only | Semua mutasi — ditegakkan backend (`READ_ONLY_ACTIONS`) |
| **eo_tenant** | login | Surface Evaluasi Tenant / self-assessment terbatas | Operasional Event penuh; TR analytics penuh (kecuali diizinkan permission) |
| **tenant_relation** | login | Hasil Evaluasi Tenant (analytics/export) | Edit Event/Draft; operasional penuh |
| **Pendaftar** | non-login | Submit Community Registration | Dashboard; ubah status registration |
| **Tenant** | non-login | Submit Kolaborasi Tenant (event kerja sama) & Partisipasi Tenant (open booth/voucher); cek status partisipasi lewat kode | Dashboard; antrean pengajuan; ubah status |
| **Publik** | non-login | Community Hub, gallery, Event publik, isi Survey Kepuasan | Draft; Event status `draft`; admin surfaces |

**Permission source of truth (produk):** capability matrix di spek ini.  
**Implementasi acuan:** `usePermission` / `UserRole` — jika bentrok, update kode atau ADR, jangan diam-diam beda dari spek.

### 2.1 Capability matrix (dashboard)

| Capability | superadmin | admin | viewer | eo_tenant | tenant_relation |
|------------|:----------:|:-----:|:------:|:---------:|:---------------:|
| View dashboard shell | ✓ | ✓ | ✓ | ✓* | ✓* |
| Edit/delete Event & Draft | ✓ | ✓ | — | — | — |
| Manage Tema Tahunan | ✓ | ✓ | — | — | — |
| View/review Registration | ✓ | ✓ | view | — | — |
| Review Kolaborasi Tenant | ✓ | ✓ | view | — | — |
| Review Partisipasi Tenant | ✓ | ✓ | view | — | — |
| Kelola opsi form partisipasi | ✓ | ✓ | — | — | — |
| Insight Cerdas (`/dashboard/insights`) | ✓ | ✓ | ✓ | — | — |
| Survey Kepuasan config/results | ✓ | ✓ | view | view* | — |
| Evaluasi Tenant submit/own | ✓ | ✓ | — | ✓ | — |
| Evaluasi Tenant results/export | ✓ | ✓ | — | — | ✓ |
| Manage settings (landing/album) | ✓ | ✓ | — | — | — |
| Manage Area & Pemetaan Lokasi | ✓ | ✓ | — | — | — |
| Manage users | ✓ | — | — | — | — |
| Activity log | ✓ | ✓ | — | — | — |

\* default landing/path boleh beda per role (`eo_tenant` → tenant surveys; `tenant_relation` → hasil evaluasi).

---

## 3. Context: Jadwal Event

### 3.1 Entities

#### Event

Jadwal resmi. Sumber kebenaran tampilan kalender operasional setelah ada di sistem sebagai Event.

| Field domain | Wajib | Catatan |
|--------------|:-----:|---------|
| id | ✓ | |
| nama acara (`acara`) | ✓ | |
| tanggal mulai (`dateStr`) | ✓ | ISO date `YYYY-MM-DD` |
| tanggal selesai (`dateEnd`) | multi_day | ≥ dateStr |
| jam / dayTimeSlots | | string rentang atau per-hari |
| lokasi | | |
| EO, PIC, phone | | EO=organisasi; PIC=orang |
| keterangan | | |
| kategori(s) | | multi-label; auto-detect OK |
| prioritas | | high/medium/low |
| model kerja sama | | free/bayar/support + nominal/notes |
| bentuk waktu | ✓ | single \| multi_day \| recurring |
| recurrenceGroupId | recurring | shared series id |
| sourceDraftId | | set jika dari Publish Draft |
| posterUrl | | opsional promo |
| status (cache) | | **derived** — lihat 3.3 |

#### Draft

Antrian pra-jadwal. Bukan Event.

| Field domain | Wajib | Catatan |
|--------------|:-----:|---------|
| id | ✓ | |
| field jadwal mirip Event | | acara, tanggal, EO, PIC, dll. |
| progress | ✓ | draft \| confirm \| cancel |
| published | ✓ | bool; true setelah spawn Event |
| publishedAt | | saat publish |
| internalNote | | hanya internal antrian |
| deleted / deletedAt | | soft-delete antrian |

#### Area

Master **Lokasi** kanonis (tabel `event_areas`). Bukan Event, bukan Draft — dipakai bersama.

| Field domain | Wajib | Catatan |
|--------------|:-----:|---------|
| id | ✓ | `era_*`; stabil — rename nama **tidak** mengubah id (FK aman) |
| name | ✓ | unik case-insensitive (`lower(trim(name))`); nama tampilan kanonis |
| description | | konteks lokasi |
| coverPhotoUrl, photos | | galeri area (batas jumlah di ticket) |
| sortOrder | | urutan section/rail |
| isActive | ✓ | nonaktif = tidak ditawarkan sebagai pilihan baru |

### 3.2 Rules — Draft vs Event ([ADR 001](adr/001-draft-event-dual-entity.md))

1. Draft dan Event **dua entitas**. Tidak promote “satu baris jadi Event”.
2. **Publish Draft:**
   - Buat **Event** baru (atau set occurrence recurring sesuai aturan bentuk waktu).
   - Set Event.`sourceDraftId` = Draft.id bila applicable.
   - Set Draft.`published` = true, `publishedAt` = now.
   - Draft **tetap** di antrian sebagai arsip (boleh filter published).
3. Setelah publish, edit operasional default di **Event**. Draft arsip **tidak** wajib mirror.
4. Progress Draft ≠ Status Event. `confirm` ≠ `published`.
5. Publik dan non-admin **tidak** melihat Draft; **tidak** melihat Event dengan status internal `draft`.

### 3.3 Rules — Status Event ([ADR 002](adr/002-event-status-from-dates.md))

1. Status operasional publik: `upcoming` | `ongoing` | `past`.
2. **Derivasi** dari tanggal vs “hari ini” (timezone operasional mall — default Asia/Jakarta kecuali config bilang lain):
   - **single:** bandingkan `dateStr` dengan hari ini.
   - **multi_day:** `ongoing` jika hari ini ∈ [dateStr, dateEnd]; `upcoming` jika hari ini < dateStr; `past` jika hari ini > dateEnd.
   - **recurring:** tiap occurrence Event dihitung sendiri; series tidak punya satu status global.
3. Field `status` di storage = cache opsional; recompute harus ikut aturan di atas.
4. Status Event `draft` (jika ada di data) = internal/legacy; exclude dari surface publik.

### 3.4 Rules — Bentuk waktu

| Type | Aturan |
|------|--------|
| `single` | Satu `dateStr`; tanpa `dateEnd` wajib |
| `multi_day` | `dateEnd` ≥ `dateStr`; `dayTimeSlots` opsional per hari |
| `recurring` | Rule frekuensi + `endDate`; generate occurrences berbagi `recurrenceGroupId`; hapus series = aksi terpisah dari hapus satu occurrence |

### 3.5 Tema Tahunan & Libur

- **Tema Tahunan:** rentang tanggal + nama + warna; payung visual timeline; bukan Event.
- **Libur:** `libur_nasional` | `cuti_bersama`; tampil di kalender; bukan Event dibatalkan.
- Hanya **admin** / **superadmin** yang manage Tema (viewer baca bila surface expose).

### 3.6 Rules — Area & Lokasi

1. **Area = master lokasi kanonis.** Satu lokasi fisik = satu baris `event_areas`; ejaan berbeda tidak boleh jadi baris kedua (`UNIQUE (lower(trim(name)))`).
2. **Event → Area lewat `areaId`** (FK opsional, `ON DELETE SET NULL`). Tanpa `areaId`, Event tetap valid dan tampil di bucket "Lokasi Lainnya".
3. **`lokasi` (teks) tetap ada** sebagai teks tampilan warisan + dipakai ekspor/meta/OG. Bila `areaId` ada, **nama Area menang saat tampil**.
4. **Pemetaan (`lokasi` → Area) adalah keputusan admin**, bukan tebak otomatis: saran normalisasi hanya untuk varian beririsan token; varian ambigu (mis. `Lantai 3` tanpa kata "Panggung") menunggu keputusan manusia.
5. **Backfill hanya mengisi `areaId` yang masih kosong** — pemetaan manual tidak ditimpa.
6. **Penyeragaman teks `lokasi` bersifat lintas baris**: satu teks sumber di-rename berlaku ke **semua** Event/Draft berteks sama, termasuk yang sudah punya `areaId` — agar tampilan konsisten.
7. **Area berbeda tidak boleh dilebur**: `Musholla Lt. 3`, `Panggung Lt. Dasar`, dan `Panggung Funworld Lt. 3` adalah tiga Area berbeda meski sama-sama menyebut lantai.
8. **Operasional Area** (nama, deskripsi, urutan, aktif/nonaktif, foto) = **admin/superadmin**; publik hanya membaca.
9. Area nonaktif tidak menghapus riwayat: Event lama tetap merujuk `areaId`-nya.

### 3.7 Views (operasional)

| View | Siapa | Isi |
|------|-------|-----|
| Table | admin+; publik subset | list Event (filter status/kategori/prioritas/bulan/search) |
| Calendar | admin+ (publik: policy existing — calendar tab admin-oriented) | monthly + multi-day bars |
| Kanban | admin+ | kolom by status derived |
| Timeline | admin+ / publik policy | garis waktu |

Filter **draft** (antrian) hanya di surface Antrian Draft, bukan kanban Event publik.

### 3.8 Acceptance — Jadwal Event

- [ ] Admin buat Draft tanpa membuat Event.
- [ ] Admin set progress Draft ke confirm/cancel tanpa mengubah kalender Event.
- [ ] Publish Draft menghasilkan Event terlihat di view operasional; Draft `published=true` masih di antrian.
- [ ] Event dari publish punya jejak ke Draft (`sourceDraftId`) bila diimplementasi.
- [ ] Ubah tanggal Event → status upcoming/ongoing/past berubah sesuai aturan 3.3 tanpa set status manual.
- [ ] Publik tidak lihat Draft dan tidak lihat Event status internal draft.
- [ ] Multi-day tampil sebagai rentang, bukan N event lepas tanpa `dateEnd`.
- [ ] Recurring: hapus satu occurrence ≠ hapus seluruh series (aksi series eksplisit).
- [ ] Admin CRUD Area (buat/edit/hapus, urutan, aktif/nonaktif, foto) dari satu surface Konten; publik read-only.
- [ ] Rename Area mengubah nama tampilan Event terkait **tanpa** mengubah `areaId`/FK.
- [ ] Event tanpa `areaId` tetap tampil (bucket "Lokasi Lainnya"), tidak hilang.
- [ ] `lokasi` dan `areaId` tidak pernah menunjuk lokasi fisik berbeda (aturan 3.6 #7).

---

## 4. Context: Akuisisi

### 4.1 Community Registration

Lead dari **Pendaftar**. Status: `pending` → `reviewed` → `approved` | `rejected`.

| Field domain | Catatan |
|--------------|---------|
| organizationType | community, school, company, eo, campus, government, ngo, other |
| identity + PIC + contact | nama, phone, email, instagram |
| preferredDate, description | usulan |
| typeSpecificData | field per tipe organisasi |
| status, adminNote | review |

### 4.2 Rules ([ADR 003](adr/003-registration-not-auto-draft.md))

1. Submit publik (Pendaftar) → status `pending`.
2. Admin/viewer: list + detail; admin ubah status + `adminNote`.
3. **`approved` tidak spawn Draft/Event.**
4. Lanjut jadwal = admin buat Draft (atau Event) manual; Registration boleh jadi referensi UI, bukan FK wajib di domain v1.

### 4.3 Acceptance — Akuisisi

- [ ] Pendaftar submit tanpa login; data masuk `pending`.
- [ ] Admin approve → status `approved` saja; jumlah Draft/Event tidak bertambah otomatis.
- [ ] Admin reject + note tersimpan.
- [ ] Viewer lihat list tanpa ubah status (bila permission view-only).

### 4.4 Kolaborasi Tenant (pengajuan event oleh tenant)

Tenant penghuni mal mengajukan **event kerja sama** lewat kanal sendiri — berbeda dari Pendaftar (pihak luar).

- Entitas: `tenant_event_proposals` (`tep_*`). Status review sama dengan lead lain: `pending → contacted → approved / rejected`, plus `internal_notes`.
- Tenant dipilih dari master tenant MID (`tenant_id`); jalur isi manual tetap ada dan ditandai `tenant_id` kosong.
- Lampiran proposal opsional (PDF/DOC/DOCX/PNG/JPEG, ≤ 20MB), diunggah ke folder `tenant-proposals/` lewat presign publik terbatas yang `Content-Type`-nya ikut ditandatangani.
- **Menyetujui pengajuan tidak membuat Draft/Event** (ADR 003) dan tidak mengunci area/jadwal.
- Antrean privat: tidak ada endpoint baca publik untuk pengajuan.

### 4.5 Partisipasi Tenant (open booth & voucher pada event terjadwal)

Kanal kedua: tenant ikut serta pada **event yang sudah terjadwal** — bukan mengajukan event baru.

- Entitas: `tenant_participations` (`tpr_*`). Bentuk: `booth` | `voucher` | `both`.
- Event tujuan hanya event published yang **belum mulai**; cutoff otomatis H-1 ditegakkan di server dan di query dropdown.
- Status review: `pending → contacted → approved / rejected` + `internal_notes`.
- Cek status publik tanpa login memakai **kode pengajuan `TPR-XXXXXX` + nomor telepon**; kode ditampilkan sekali saat submit.
- Partisipasi `approved` tampil di halaman detail event publik **tanpa PII** (kontak, kebutuhan fasilitas, dan skema booth tidak pernah diseleksi).
- Pilihan dropdown form (skema/ukuran booth, jenis/format voucher) dikelola admin lewat `tenant_participation_options`; opsi nonaktif ditolak server untuk pengajuan baru, sementara data lama tetap terbaca.
- **Menyetujui partisipasi tidak membuat Event/Draft** — event tujuannya sudah ada.

### 4.6 Acceptance — Akuisisi Tenant

- [ ] Submit Kolaborasi/Partisipasi tanpa login; data masuk `pending`.
- [ ] Approve → status berubah saja; jumlah Draft/Event tidak bertambah.
- [ ] Partisipasi `pending` tidak tampil di halaman publik; `approved` tampil tanpa PII.
- [ ] Submit partisipasi ke event yang sudah mulai ditolak dengan pesan cutoff.
- [ ] Opsi form nonaktif tidak bisa dipakai pada pengajuan baru.

---

## 5. Context: Feedback

### 5.1 Survey Kepuasan

- Tipe responden: `organizer` | `public`.
- Skala rating mall (1–10); public boleh rating EO (1–10).
- Terikat `event_id`; config aktif per event (`is_active`, auto-activate opsional).
- Publik / link form: no login.
- Anti-spam: device fingerprint (atau setara) — detail teknis di ticket, bukan di sini.

### 5.2 Evaluasi Tenant

- Self-assessment tenant; skala 1–5.
- Status: `draft` | `submitted` | `reviewed` (ini progress form tenant, **bukan** Draft antrian Event).
- Review: `reviewed_by`, `reviewed_at`, `review_notes` (admin/TR sesuai permission).
- Form `/tenant-survey` dan `/tenant-survey/:eventId` anonim, tanpa login.
- Hasil `/tenant-survey-results` publik read-only, tanpa login. Nama tenant, jawaban traffic/penjualan, dan umpan balik yang sudah submitted/reviewed dapat dibaca publik; draft, PIC, telepon, fingerprint, dan catatan review internal tidak disertakan. Endpoint `results-list`, `results-analytics`, dan `results-roster` memakai rate limit.
- Ekspor PDF hasil mengikuti capability `canExportTenantSurveyAnalytics` akun yang login; pengunjung anonim tidak mendapat tombol ekspor, CRUD, atau konfigurasi survei.
- **Jangan** campur storage/UX naming dengan Survey Kepuasan.

### 5.3 Acceptance — Feedback

- [ ] Form Survey Kepuasan public vs organizer beda field EO (EO null/hidden untuk organizer).
- [ ] Evaluasi Tenant submit → `submitted`; review → `reviewed`.
- [ ] Analytics Survey Kepuasan dan Hasil Evaluasi Tenant terpisah di nav/copy.
- [ ] `tenant_relation` akses hasil Evaluasi Tenant; tidak wajib akses edit Event.

---

## 6. Context: Aset

### 6.1 Gallery

- **PhotoAlbum** + **EventPhoto**; optional `eventId`.
- Event valid tanpa album.
- Publik: index + album by slug.

### 6.2 Surat (GeneratedLetter)

- Data surat + PDF; optional `eventId` / `draftEventId`.
- Bukan gate publish Draft.
- Status dokumen: active | archived | deleted (opsional lifecycle file).

### 6.3 Acceptance — Aset

- [ ] Buat Event tanpa album/surat sukses.
- [ ] Album bisa ada tanpa eventId (konten longgar) atau dengan eventId.
- [ ] Generate surat dari Draft atau Event tidak mengubah progress/status jadwal.

---

## 7. Context: Akses

### 7.1 Auth

- Login: email + password (backend VPS bcrypt+JWT). Legacy password: off by default; bila on, treat sebagai admin setara legacy flag.
- Session: loading state tidak flash surface terlarang.

### 7.2 Route / surface (logical)

| Surface | Aktor |
|---------|--------|
| `/` Community Hub | Publik |
| `/events` jadwal publik | Publik |
| `/events/:id` detail event publik (permalink shareable) | Publik |
| `/daftar` pendaftaran komunitas (form yang sama dengan `#register` di `/`) | Publik |
| `/ajukan-event` alias lama, dialihkan ke `/daftar` | Publik |
| `/kolaborasi-tenant` pengajuan event kerja sama tenant (masuk antrean Kolaborasi Tenant) | Publik |
| `/partisipasi-tenant` pengajuan open booth & voucher tenant pada event terjadwal (+ cek status kode) | Publik |
| `/community` direktori komunitas | Publik |
| `/tenants` direktori tenant | Publik |
| `/pameran`, `/pameran/:id` pameran & kolaborasi | Publik |
| `/sponsor` sponsorship & lead sponsor | Publik |
| `/news`, `/news/:slug` berita & artikel | Publik |
| `/gallery`, `/gallery/:slug` | Publik |
| `/survey/:eventId` Survey Kepuasan | Publik |
| `/tenant-survey` (+ event) Evaluasi Tenant form | Publik anonim, tanpa login |
| `/letter/:id` | link surat |
| `/dashboard/*` | login roles per capability |
| `/dashboard/content` (+ panel Area & Lokasi / Pemetaan) | admin + superadmin |
| `/tenant-survey-results` | Publik read-only tanpa kolom PIC/kontak; ekspor PDF mengikuti capability akun login |

Exact path = implementasi; spek jaga **siapa** dan **apa**.

### 7.3 Acceptance — Akses

- [ ] Unauthenticated hit dashboard → login / redirect, bukan data admin.
- [ ] viewer tidak dapat mutasi Event/Draft.
- [ ] superadmin only: user management.
- [ ] tenant_relation default land di hasil Evaluasi Tenant, bukan full event ops.

---

## 8. Cross-cutting

### 8.1 Naming (wajib di ticket/UI copy)

| Pakai | Jangan |
|-------|--------|
| Event / Draft | “event draft” campur tanpa beda entitas |
| Publish Draft | “promote”, “convert row” |
| Survey Kepuasan / Evaluasi Tenant | “survey” generik di spek fitur |
| EO (organisasi) vs eo_tenant (role) | samakan tanpa kualifikasi |
| **Area** (master lokasi kanonis) | tabel `locations` kedua, “Lokasi” sebagai entitas terpisah |
| **Lokasi (teks)** | menyebut teks `lokasi` sebagai master; teks itu warisan |
| **Pemetaan Lokasi** | “auto-mapping”, “pindah lokasi” (itu edit Event) |
| **Kolaborasi Tenant** (pengajuan event baru) | “Partisipasi Tenant”; “pendaftaran tenant” |
| **Partisipasi Tenant** (booth/voucher pada event terjadwal) | “Kolaborasi Tenant”; “tiket”; “voucher MID” |
| **Kode pengajuan (TPR-XXXXXX)** | “ID pengajuan”; “nomor antrean” |
| admin / viewer / ... | “Staff Mall” |

### 8.2 Data integrity

- Soft-delete Draft: tidak muncul antrian aktif; tidak hapus Event yang sudah di-publish.
- Hapus Event: tidak wajib hapus Draft arsip; putus atau biarkan `sourceDraftId` dangling = ticket detail (prefer keep Draft arsip).
- Tidak expose `JWT_SECRET`, R2 keys, admin password di client.

### 8.3 Observability

- Activity log: aksi mutasi admin (create/update/delete Event/Draft, user, settings) — depth di ticket.
- Error sink production: existing logger path; jangan log secret.

---

## 9. Gap vs kode (untuk ticket, bukan blokir spek)

Spek = target domain. Kode boleh nyusul.

| Area | Risiko gap | Arah |
|------|------------|------|
| Event.status di-set manual di form | bentrok ADR 002 | derive on read/write; deprekate set manual |
| Event status `draft` di union type | kabur vs Draft entitas | hide publik; dokumentasi internal only |
| Permission matrix drift | role baru / flag | selaraskan `usePermission` ke §2.1 |
| Registration → Draft shortcut di UI | langgar ADR 003 | boleh “Buat Draft dari registration” **eksplisit manual**, bukan auto on approve |
| Dual field Evaluasi Tenant (EN + ID columns) | model kotor | normalisasi di spek data belakangan |

---

## 10. Tickets

Board: [tickets/README.md](tickets/README.md)

| ID | P | Judul |
|----|---|-------|
| T-001 | P0 | Event status derive dari tanggal |
| T-002 | P0 | Publish Draft rules + forbid re-publish |
| T-003 | P0 | Hide Draft / Event draft dari publik |
| T-004 | P0 | Permission matrix align + tests |
| T-005 | P1 | Registration approve no-spawn + CTA Draft manual |
| T-006 | P1 | Feedback naming Survey Kepuasan vs Evaluasi Tenant |
| T-007 | P2 | EventStatus type cleanup |
| T-008 | P2 | Aset tidak gate lifecycle jadwal |

---

## 11. Open questions — resolved defaults

| # | Q | Keputusan (implemented / accepted) |
|---|---|-------------------------------------|
| 1 | Status mid-day | `getStatus` pakai tanggal + jam bila parseable; multi-day last-day end jam. Local date (browser). |
| 2 | Re-publish Draft | **Forbid** (API 409 + client `canPublishDraft`); buat Draft baru. |
| 3 | Recurring edit | Default this occurrence; series = aksi hapus series eksplisit. |
| 4 | Viewer calendar/kanban | Viewer: dashboard table-oriented; calendar/kanban tabs admin-oriented (`canViewDashboard` + existing tab filter). |

---

## References

- [CONTEXT.md](CONTEXT.md)
- [SPEC-hygiene.md](SPEC-hygiene.md)
- [ADR 001 Draft/Event dual entity](adr/001-draft-event-dual-entity.md)
- [ADR 002 Event status from dates](adr/002-event-status-from-dates.md)
- [ADR 003 Registration not auto-Draft](adr/003-registration-not-auto-draft.md)
- [ADR 004 Letter Supabase; kill GAS letter](adr/004-letter-supabase-kill-gas.md)
- [ADR 005 VPS Postgres platform; lepas Supabase](adr/005-vps-postgres-lepas-supabase.md)
- [ADR 006 Harness audit dashboard di-commit](adr/006-audit-harness-dashboard-di-commit.md)
- [ADR 007 Pusat Komando grid kartu modul](adr/007-pusat-komando-grid-kartu-modul.md) — *superseded by ADR 009*
- [ADR 008 Event status lifecycle-only](adr/008-event-status-lifecycle-only.md)
- [ADR 009 Pusat Komando papan triage](adr/009-pusat-komando-papan-triage.md)
