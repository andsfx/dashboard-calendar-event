# Handoff OMP — Audit & Remediasi Menyeluruh (Gelombang 1–4)

**Tanggal:** 2026-12-13  
**Repo:** `d:\Andy\Antigravity\schedule-event-v2`  
**Branch aktif:** `preview/landing-audit-20261203` (basis `HEAD`: `d57b685`)  
**Status saat handoff:** **Gelombang 1 (P0), Gelombang 2 (P1 Backend/DB/Deploy), Gelombang 3 (P1 Frontend), dan seluruh implementasi kode Gelombang 4 (P2 Jalur A, B, C) sudah selesai diterapkan dan `npm run build` sudah LULUS.** Yang tersisa di OMP adalah **gerbang verifikasi akhir Gelombang 4** (full Vitest suite + smoke nyata), **opsi P2 tersisa** (dependensi `package.json`, bundle/clutter opsional), **pemisahan commit git**, dan **urutan deploy VPS/Vercel**.

---

## 1. Status Cepat per Gelombang

| Gelombang | Cakupan | Kode & Tes | Build & Gate | Status |
|---|---|---|---|---|
| **Audit Awal** | Audit penuh 8 dimensi (4 P0, 43 P1, 62 P2) | Read-only | Baseline `tsc` 0 err · 220 file / 1.745 tes | **Selesai** |
| **Gelombang 1** | 4/4 P0 + stabilisasi WIP `tenant.js` + migrasi indeks unik `reviewed` | 9 file tes baru/update (95/95) · sweep 83 file / 703 tes | `npm run build` lulus + smoke Express `:3199` | **Selesai & Terverifikasi** |
| **Gelombang 2** | P1 Backend, DB Schema/Migrasi, Deploy/Ops (P1-1..P1-13, P1-31..P1-36) | 8 file regresi (86/86) · penuh `server/` 50 file / 445 tes | `npm run build` lulus (`dist/screenshots` absen) + smoke `:3197` | **Selesai & Terverifikasi** |
| **Gelombang 3** | P1 Frontend: Data/Hooks, Wiring/Auth/Routing, A11y/Kontras/Security (P1-14..P1-30) | Full repo Vitest **238 file / 1.834 tes** lulus | `npm run build` lulus + smoke `vite preview` 7 rute | **Selesai & Terverifikasi** |
| **Gelombang 4** | P2 Backend/Auth/R2 (Jalur A), DB Schema/Migrasi/Retry (Jalur B), Frontend/Bundle/Dead Code (Jalur C) | Per jalur lulus: `server/` **55 file / 504 tes** · FE tersentuh **124 file / 946 tes** | **`npm run build` LULUS** (8,88 dtk · `vendor` turun 674,9 → 596,4 kB · 0 `zod` di klien) | **Kode Selesai — Tinggal Full Vitest + Smoke Akhir** |

---

## 2. Daftar Lengkap Perubahan yang Sudah Diterapkan di Working Tree

### A. Gelombang 1 — P0 & Stabilisasi WIP `tenant.js`
- **P0-1 (`demo` PII bypass di `activity_logs.resource_id`):** `server/src/routes/extra.js` menyetel `resource_id: null` untuk role `demo` ketika `resource_type` adalah `'generated_letter'` atau `'r2'`. Tes: `server/src/routes/__tests__/activityLogMasking.test.js`.
- **P0-2 (Crash Express 4 via prototype lookup `ACTION_SCHEMAS`):** `server/src/lib/schemas.js` memakai `Object.hasOwn(ACTION_SCHEMAS, action)`; `server/src/routes/admin.js` membungkus handler `/:action` dalam `try/catch`. Tes: `server/src/routes/__tests__/adminAuditRegression.test.js`.
- **P0-3 (Edit survei tenant gagal `23514` pada `business_subcategory: ''` + mismatch key error):**
  - `server/src/routes/tenant.js`: helper `businessSubcategory()` menormalkan kosong/spasi → `null` di `/create` & `/update`; `/create` memakai `parseRating(...).value` untuk 5 kolom rating.
  - `src/utils/api/surveysApi.ts`: `updateTenantSurvey` memetakan `business_subcategory` falsy → `null`.
  - `src/components/survey/TenantSurveyForm.tsx`: menyelaraskan 4 key `fieldLevelErrors` (`nama_gerai`, `lokasi_zona`, `kenaikan_traffic`, `kenaikan_sales`).
- **P0-4 (Hapus R2 arbitrer via `publicUrlToKey` fail-open + crash `MIME_MAGIC['constructor']`):**
  - `server/src/r2.js`: `publicUrlToKey` fail-closed (wajib `${R2_PUBLIC_URL}/`, tolak `?`/`#`, lolos `validateExistingKey`); `verifyMimeMagicBytes` memakai `Object.hasOwn(MIME_MAGIC, ct)` & menangani `416`/`InvalidRange`/0-byte.
  - `server/src/routes/admin.js`: `deleteEventPhoto` menghapus fallback `body.url`; `setEventProposal` memaksa prefix `proposals/` dan `contentLength > 0`.
- **Stabilisasi WIP `tenant.js` + Migrasi:**
  - `server/src/routes/tenant.js`: `assertActiveMidTenant` ditarik keluar transaksi DB dan hanya jalan saat `draft → submitted` atau `tenant_id` berubah; `/review` & `/delete` menolak baris `reviewed` (400); `/reopen` dijalankan dalam transaksi dengan `FOR UPDATE` + `pg_advisory_xact_lock`.
  - `src/components/survey/TenantSurveyPage.tsx`: `canReview` & `canDelete` menghormati finalitas `reviewed`.
  - `server/schema.sql` & migrasi baru **`server/migrations/2026-12-12-tenant-survey-unique-reviewed.sql`**: memperluas indeks unik parsial `idx_tes_event_tenant_unique` & `idx_tes_event_fingerprint_unique` ke `WHERE status IN ('submitted', 'reviewed')`.

### B. Gelombang 2 — P1 Backend, DB Schema/Migrasi & Deploy/Ops
- **P1-1 (`rateLimit.js`):** Tambah `MAX_RATE_LIMIT_BUCKETS = 10_000`, sweep kedaluwarsa ber-throttle 30 dtk, dan eviksi FIFO.
- **P1-2 (`/event-og` di `server/src/routes/extra.js`):** Cache `readShellHtml()` (key `cwd` + TTL 60 dtk), callback `html.replace('</head>', () => ...)` agar `$&`/`$'` aman, escape `'` (`&#39;`), dan JSON-LD escape `<` → `\u003c` (tetap valid `JSON.parse`).
- **P1-3 (`/directory` di `server/src/routes/extra.js`):** `Cache-Control: public` hanya dipasang pada respons 200 (tidak pada 429/500).
- **P1-4 (`areaConflict.js` & `admin.js`):** `date_end: ""` jatuh kembali ke `dateStr`; `updateEvent` menormalkan `date_end || null`; `publishDraft` menggabungkan hasil `SELECT * ... FOR UPDATE` (`{ ...draft, ...current }`).
- **P1-5 (`publishCollaborationToEvent` di `admin.js`):** Menolak status lead di luar `['approved', 'scheduled']` (400) dan melewati `logActivity` saat `alreadyPublished: true`.
- **P1-10 (Isolasi event `draft`):** Tambah `status <> 'draft'` di `exhibitions.js` (`GET /exhibitions/:idOrSlug`), `survey.js` (`GET /status`, `POST /submit`), `tenant.js` (`POST /submit`), dan `extra.js` (`POST /sponsor-leads` + `notStartedOn`).
- **P1-11 & P1-12:** 16 baris seed `tenant_participation_options` ditambahkan ke `server/schema.sql`; `server/migrations/2026-10-31-draft-lifecycle-repair.sql` dipasangi guard `NOT EXISTS (SELECT 1 FROM activity_logs ... action = 'publish_draft')`.
- **P1-31..P1-36 (Infra/Deploy):**
  - `deploy/vps/nginx.conf`: `server_tokens off`, CSP di `location /`, `HSTS`/`nosniff`/`Referrer-Policy` di `location /api/v1/`, hapus `404` dari `error_page 502 503 504 =200 /index.html` di `/events/:id` + teruskan `X-Real-IP` & security headers.
  - `deploy/vps/docker-compose.yml` & `deploy/vps/.env.example`: cek sha256 `package-lock.json` (`node_modules/.lock-hash`), healthcheck ke `/healthz`, teruskan `DB_POOL_MAX`, `TRUSTED_PROXY_CIDRS`, `SPA_SHELL_URL`.
  - `vercel.json`: `/events/:id+` → `/events/:id`, hapus `/dist/(.*)` immutable 1 tahun, tambah CSP identik dengan nginx.
  - `deploy/vps/backup.sh`: `umask 077`, `chmod 700 "$BACKUP_DIR"`, `gunzip -t "$out.tmp.gz"` **sebelum** `mv` & `trap - ERR` (LF-only).
  - **P1-35:** 38 PNG (`5,23 MB`) dipindah dari `public/screenshots/` ke `docs/screenshots/` dan 39 referensi diperbarui di `README.md`.

### C. Gelombang 3 — P1 Frontend (P1-14 s.d. P1-30)
- **Data/API/Hooks (P1-14, 15, 16, 19, 20, 22):**
  - `_shared.ts`, `public.js`, `EventSubmissionPage.tsx`, `admin.js`: pertahankan `tanggal`/`month`/`day`, terima `is_multi_day`/`event_type` di `POST /drafts`, `eo maxLength={100}`.
  - `newsApi.ts`: hapus panggilan duplikat `deleteFromR2()`.
  - `validation.ts`, `TenantCollaborationPage.tsx`, `TenantParticipationPage.tsx`, `EventSubmissionPage.tsx`, `tenantProposalSchemas.js`, `tenantParticipationSchemas.js`: normalisasi nomor HP (`normalizePhone` + strip `[\s-]` di Zod server).
  - `surveysApi.ts` & `useSiteSettingsHandlers.ts`: propagasi error `fetchPublicTenantDirectory`, pertahankan `ApiError` di `submitPublicTenantSurvey`, teruskan error `fetchEventAreas` ke `loadError`.
  - `useEvents.ts`, `useDraftEvents.ts`, `SurveyDashboard.tsx`: guard `requestEpochRef` + `inFlightMutationsRef` pada silent poll; `useEffect` `/survey/config` dikunci pada string ID event terurut.
  - `eventUtils.ts`, `eventDateTime.ts`, `areaConflict.ts`: zona waktu `Asia/Jakarta`, dukung jam lintas tengah malam (`22:00 - 02:00`), `findAreaConflicts` abaikan `status === 'draft'`.
- **Wiring/Auth/Routing (P1-17, 18, 21, 23, 24, 25, 29, 26-roster):**
  - `LetterWorkspace.tsx`: render `<ToastContainer>`.
  - `DashboardPage.tsx` & `DashboardModals.tsx`: teruskan `onSaveBatch` ke `<EventCrudModal>`.
  - `dashboardNavigation.tsx` & `DashboardPage.tsx`: sembunyikan `/dashboard/insights` untuk `eo_tenant` & saring event `TenantSurveyPage` ke `assigned_events`; tambah wayfinding `/tenant-survey-results`.
  - `App.tsx`: mount `AdminLoginModal` di `/tenant-survey-results` & render `<DashboardSkeleton isAdmin />` selama `auth.isLoading`.
  - `publicNav.ts`: petakan `/pameran/*` ke induk `/kolaborasi`.
  - `CommunityRegistrationDetailModal.tsx` & `TenantProposalManager.tsx`: nilai tersamar (`***`) tidak dirender sebagai `<a href="***">`.
  - `TenantSurveyResultsPage.tsx`: `.catch()` di `fetchPublicTenantRoster()`.
  - **P1-29 (Focus return):** Pertahankan mount modal setelah dibuka (`hasOpened*`) di `DashboardModals`, `EventsLandingPage`, `GalleryIndexPage`, `TenantSurveyResultsPage`, serta hapus early return `if (!isOpen) return null;` di `EventCrudModal`, `DraftCrudModal`, `AnnualThemeCrudModal`, `PdfExportOptionsModal`.
- **A11y/Kontras/Security (P1-26, 27, 28, 30):**
  - `TenantSurveyPublicPage.tsx`: samakan key `fieldErrorMap` camelCase + regex Indonesia.
  - `src/utils/safeUrl.ts` (baru), `DigitalPosterPage.tsx`, `PublicLetterViewer.tsx`, `CommunityGallery.tsx`, `server/src/routes/extra.js`: validasi `https?:` & hostname `instagram.com` (`/p/`, `/reel/`), `sandbox` + `referrerPolicy` di `<iframe>`, sanitasi `directoryInstagram`.
  - Kontras WCAG AA & CTA hover: `TenantSurveyPublicPage`, `PublicLetterViewer`, `accessibility.css` (`.skip-link` → `5.18:1`), `AdminLoginPage`, `EventPublicDetailPage`, `EventPhotoGallery`, `SurveySuccess`, `SurveyPopup` (kemudian dihapus sebagai dead code di Gelombang 4), `SurveyPage`.
  - `AdminSidebar.tsx` (`<SheetTitle>` + `aria-controls="admin-sidebar-drawer"`), `AdminLoginPage.tsx` & `AdminLoginModal.tsx` (`autoComplete`, `role="alert"`, `aria-describedby`, hapus `aria-pressed` kontradiktif), skip link di `NotFoundPage` & `PublicLetterViewer`, serta keluarkan kontrol interaktif dari `RevealSection` di `CommunityGallery`, `CommunityNews`, `CommunityContact`.

### D. Gelombang 4 — P2 Hardening, DB, Bundle & Hygiene (Sudah Diterapkan)
- **Jalur A — Backend Core, Auth, R2 & Route (`server/` — 55 file / 504 tes lulus):**
  - `server/src/db.js`: gagal `ROLLBACK` menandai `broken = broken || rollbackErr` agar koneksi rusak dibuang dari pool.
  - `server/src/routes/extra.js`: `POST /users-update` menaikkan `token_version` saat `role` berubah atau `is_active === false`; `POST /users-delete` menaikkan `token_version` & `404` bila `rowCount === 0`; `POST /instagram-sync` memakai header `Authorization: Bearer`, `AbortSignal.timeout(30_000)`, filter MIME gambar + batas 10 MB, dan menolak menimpa `instagram_cache` jadi `[]` saat gagal.
  - `server/src/auth.js` & `server/src/routes/auth.js`: `authenticate(..., { rotateCookies: false })` untuk `/auth/logout`; rate limit `/auth/logout` (30/15 mnt) & `/auth/me` (180/mnt); `canPerformAdminAction` fail-closed untuk role non-admin; validasi `JWT_SECRET` lemah di `production`.
  - `server/src/routes/admin.js`: cek ketat `res?.rowCount === 0` → `404` pada 13 aksi `UPDATE`/`DELETE` tanpa mematahkan mock `rowCount: undefined`.
  - `server/src/routes/survey.js` & `tenant.js`: sanitasi `eventId` di `Content-Disposition` + rate limit export CSV (30/15 mnt); `GET /tenant/tenants` fail-closed `500` saat `!midConfigured()`.
  - `server/src/routes/public.js`: `GET /areas` menyaring `area_photos` hanya untuk area aktif; `GET /letters/:id` memasang `Cache-Control: private, no-store` & `X-Robots-Tag: noindex`.
  - `server/src/r2.js`: `POST /r2/delete` mencatat `logActivity('r2_delete')`.
  - `auth.js`, `admin.js`, `r2.js`, `index.js`, `schemas.js`: cegah kebocoran `err.detail` PII di `console.error` & terjemahkan error fallback 4xx/Zod ke Bahasa Indonesia.
  - Tes baru: `server/src/routes/__tests__/p2Hardening.test.js` (37 tes) + update `dbTransaction.test.js`, `roleMatrix.test.js`, `usersUpdateTokenVersion.test.js`, `authLogout.test.js`.
- **Jalur B — DB Schema, Trigger, Indeks & Retry (`server/` — 4 file / 32 tes lulus):**
  - `server/schema.sql` & migrasi baru **`server/migrations/2026-12-12-schema-p2-hardening.sql`**:
    - Trigger `update_updated_at()` untuk `news_articles`, `sponsor_leads`, `exhibition_slots`.
    - Indeks unik case-insensitive `idx_users_email_lower_unique ON users (lower(email))` (dibungkus `DO $$` aman duplikat di migrasi).
    - FK `ON DELETE SET NULL` pada `events.organization_id`, `draft_events.organization_id`, `users.created_by`.
    - Indeks parsial baru: `idx_events_source_draft_id`, `idx_exhibition_leads_synced_event_id`.
    - Pembersihan 4 indeks redundan terhadap constraint `UNIQUE`: `idx_news_articles_slug`, `idx_photo_albums_slug`, `idx_event_proposals_event_id`, `uq_exhibitions_slug`.
    - Regex tanggal ISO ketat `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` pada `enforce_exhibition_activation_period()`.
  - `server/src/routes/exhibitions.js`: loop retry hingga 5x untuk tabrakan `23505` pada `reference_code`.
  - Tes baru: `server/src/lib/__tests__/schemaP2Hardening.test.js`, `server/src/routes/__tests__/exhibitionsReferenceRetry.test.js`.
- **Jalur C — Frontend Quality, Bundle & Dead Code (`src/`, `vite.config.ts`, `index.html` — 124 file / 946 tes lulus):**
  - `src/lib/letterStudio/schema.ts`: **bebas `zod` 100%** (diganti validator TS murni; `vendor` turun **674,94 kB → 596,38 kB** / gzip **210,98 kB → 188,36 kB**).
  - `vite.config.ts`: hapus import mati `@tailwindcss/vite`, hapus aturan `@material|lit`, hapus flag Terser berbahaya (`unsafe*`, `pure_getters`).
  - `src/lib/letterStudio/numbering.ts` & `backup.ts` (+ `LetterWorkspace.tsx`): nomor urut ≥ 1000 (`^(\d+)A?`) & validasi bentuk JSON cadangan dengan pesan Bahasa Indonesia.
  - `src/utils/cn.ts` (+ `src/utils/__tests__/cn.test.ts`): perbaiki klasifikasi `text-[13px]` vs `text-[var(--wf-ink)]` dan `border` vs `border-[var(--wf-rule)]`.
  - `index.html`: tambah `<link rel="icon" href="/vite.svg" />`, URL absolut `og:image`/`twitter:image`, dan palet skeleton dark mode hangat sesuai `theme.css`.
  - HTML validity (`<button>` tanpa elemen blok `<div>`/`<p>`): `EventAreaManagerViews.tsx`, `TenantSurveyEventPicker.tsx`, `EventTable.tsx`, `SurveyPage.tsx`, `GalleryAlbumPage.tsx`.
  - Dead code dihapus (7 berkas): `src/utils/rateLimit.ts`, `src/hooks/useDarkMode.ts`, `src/hooks/useLocalStorage.ts`, `src/hooks/useImage.ts`, `src/utils/logger.ts`, `src/utils/logger.selfcheck.mjs`, `src/components/survey/SurveyPopup.tsx`, + bersihkan ~35 unused imports di `EventsLandingPage.tsx`.

---

## 3. Langkah Lanjutan untuk Dikerjakan di OMP

### Langkah 1 — Gerbang Verifikasi Akhir Gelombang 4 (WAJIB)
`npm run build` sudah diverifikasi lulus (exit 0, 8,88 dtk, `[assert-lazy-entry-chunks] ok`). Jalankan sisa gerbang selesai berikut:

```powershell
# 1. Full Vitest suite seluruh repo (harus 0 gagal; ekspektasi >= 241 test files)
$env:NODE_ENV='test'
npx vitest run --reporter=dot --maxWorkers=2

# 2. (Opsional) Playwright a11y / E2E smoke jika ingin verifikasi visual browser
npm run test:a11y
```

**Smoke nyata cepat pada surface baru Gelombang 4:**
- Jalankan API lokal (atau mock DB/lokal dev sesuai `docs/agents/local-development.md`) dan cek:
  1. `GET /healthz` → `200`
  2. `GET /api/v1/letters/:id` → header memuat `Cache-Control: private, no-store` dan `X-Robots-Tag: noindex`
  3. `GET /api/v1/areas` → foto milik area `is_active = false` tidak muncul
  4. `POST /api/v1/auth/logout` dengan refresh cookie → tidak menerbitkan `Set-Cookie` token baru sebelum `clearAuthCookies`
- Jalankan `npm run preview` (atau `npm run dev`) dan cek cepat di browser:
  1. `/dashboard` (refresh saat sudah login tidak mem-flash login, tombol "Buat Surat" menampilkan toast, modal CRUD event mengembalikan fokus ke pemicu saat `Esc`).
  2. `/tenant-survey-results` (tombol "Admin" membuka modal login, wayfinding topbar menampilkan "Survei › Hasil evaluasi tenant").
  3. `/events`, `/pameran/:id` (`aria-current="page"` tunggal pada nav `Pameran`), `/tenant-survey/:eventId` (kontras tombol submit dark/light mode).

### Langkah 2 — Sisa Backlog P2 Opsional (Belum Dikerjakan — Pilih Sesuai Kebutuhan)
Jika Andy ingin menuntaskan sisa P2 yang sengaja ditunda dari Gelombang 4:
1. **Pembersihan `package.json` & lockfile (perlu jaringan/npm di luar sandbox):**
   - Audit & hapus ~16 dependensi runtime tak terpakai (`@fontsource-variable/geist`, `date-fns`, CLI `shadcn` di `dependencies`, serta dep Radix/komponen `src/components/ui/` shadcn yang tak pernah diimpor) → jalankan `npm install` + `npm run build` + `npx vitest run`.
2. **Optimasi bundle lanjutan:**
   - Pecah `vendor` (596 kB) tanpa melanggar `scripts/assert-lazy-entry-chunks.mjs` / `assertLazyEntryChunks()` di `vite.config.ts`; optimasi SVG logo (152 kB) & CSS (391 kB); aktifkan `noUnusedLocals` di `tsconfig.json` bila diinginkan.
3. **Hardening backend minor tersisa:**
   - `server/src/index.js`: persempit `express.json({ limit: '5mb' })` hanya untuk `/api/v1/admin` (route publik cukup ~100–256 kB).
   - `server/src/routes/extra.js`: batas ukuran/kedalaman `type_specific_data` pada `POST /registrations`; arahkan 5 blok `catch` (`:421, :579, :617, :705, :1168`) lewat `next(err)` agar mapping `DB_UNAVAILABLE → 503` konsisten.
   - `server/src/routes/tenant.js`: TTL cache memori singkat untuk upstream MID; sembunyikan UUID `tenant_user_id` pada `GET /tenant/results-analytics?group=tenant`.
   - `server/src/routes/admin.js`: kunci/indeks unik nomor surat di `createLetter`; batas `.max()` array pada `batchCreateEvents`, `updateEventPhotoOrder`, `applyLocationMapping`; kuota harian AI `getInsightNarrative`; cleanup objek R2 yatim saat cascade delete `deleteEvent`/`deleteExhibition`.
   - `server/src/r2.js`: wajibkan `size` pada `POST /r2/presign` (cek semua caller & tes dulu).
4. **Hygiene UI & repo minor:**
   - Ganti 2 raw `<button>` di `CommunityRegistrationForm` & 2 raw `<label>` di halaman direktori dengan komponen `src/components/ui/`.
   - Sinkronkan `AGENTS.md` (catatan bahwa `src/lib/schemas.ts` & `zod` klien sudah tidak ada, serta `public/screenshots/` pindah ke `docs/screenshots/`).
   - Konfirmasi dulu ke Andy sebelum menghapus clutter root (`.audit-inventory.txt`, `.audit-state.txt`, `%TEMP%metmal-smoke.log`, `.tmp-vite.log`, [Revisi Copywritig Landing Page.md](../archive/revisi-copywriting-landing-v2.md)).

### Langkah 3 — Pemisahan Commit Git (HATI-HATI dengan WIP Pra-Audit!)
Working tree memiliki **file WIP pra-audit milik Andy** yang **JANGAN** direvert atau tercampur tanpa izin:
- [Revisi Copywritig Landing Page.md](../archive/revisi-copywriting-landing-v2.md) (kini diarsipkan; lokasi saat handoff dibuat berada di root)
- `anti-slop/audit-006-2026-12-03-registration-workflow.md`
- `design-plans/redesign-v3/`
- `docs/audit_ui_ux_bedah_wireframe_metmal_community_space.md`
- `docs/metmal_community_space_interactive_redesign_prototype.html`
- `docs/spesifikasi_redesign_layout_background_color_metmal_community_space.md`
- Perubahan WIP pra-audit di `e2e/tenant-survey-admin.spec.ts`, `src/components/dashboard/ViewToggle.tsx`, `src/components/survey/TenantSurveyList.tsx`, `src/hooks/useTenantSurveys.ts`, `server/src/routes/tenantProposals.js`, `src/utils/domainApi.ts` (tinjau dengan `git diff` sebelum staging!).

Saran pemecahan commit:
1. `fix(security,tenant): tutup 4 temuan P0 audit dan stabilkan finalisasi survei tenant` (Gelombang 1 + migrasi `2026-12-12-tenant-survey-unique-reviewed.sql`)
2. `fix(backend,ops): hardening rate-limit, event-og, isolasi draft, schema & deploy VPS/Vercel` (Gelombang 2 + pindah `public/screenshots/` → `docs/screenshots/`)
3. `fix(frontend,a11y): perbaiki data/hooks, wiring dashboard, modal fokus, kontras AA & keamanan UI` (Gelombang 3)
4. `refactor(p2): hardening db/auth/routes, migrasi schema P2, lepas zod klien & hapus dead code` (Gelombang 4 + migrasi `2026-12-12-schema-p2-hardening.sql`)

### Langkah 4 — Runbook Deploy Produksi (URUTAN WAJIB)
1. **Backup Postgres VPS dulu:**
   ```bash
   /opt/metmal/deploy/vps/backup.sh
   ```
2. **Jalankan migrasi SQL SEBELUM deploy kode API (wajib sesuai `AGENTS.md`):**
   ```bash
   # Cek duplikat lower(email) dulu sebelum migrasi P2:
   docker compose -f /opt/metmal/deploy/vps/docker-compose.yml exec -T postgres \
     psql -U metmal -d metmal -c "SELECT lower(email), count(*) FROM users GROUP BY 1 HAVING count(*) > 1;"

   # Jalankan migrasi idempoten:
   docker compose -f /opt/metmal/deploy/vps/docker-compose.yml exec -T postgres \
     psql -U metmal -d metmal < server/migrations/2026-12-12-tenant-survey-unique-reviewed.sql

   docker compose -f /opt/metmal/deploy/vps/docker-compose.yml exec -T postgres \
     psql -U metmal -d metmal < server/migrations/2026-12-12-schema-p2-hardening.sql

   # Opsional (HANYA setelah menjalankan SELECT diagnostik di dalam file):
   # docker compose -f /opt/metmal/deploy/vps/docker-compose.yml exec -T postgres \
   #   psql -U metmal -d metmal < server/migrations/2026-10-31-draft-lifecycle-repair.sql
   ```
3. **Verifikasi Preview Vercel lebih dulu:** Cek `Content-Security-Policy` baru di `vercel.json` lewat DevTools Console (pastikan tidak ada CSP violation pada R2 images, Vercel Analytics, Digital Poster, Instagram embed, atau PDF preview).
4. **Deploy VPS & recreate container:**
   ```bash
   cd /opt/metmal
   git pull
   npm ci && npm run build
   chmod +x /opt/metmal/deploy/vps/backup.sh
   docker compose -f /opt/metmal/deploy/vps/docker-compose.yml up -d --force-recreate api nginx
   ```
5. **Smoke pasca-deploy (read-only):**
   - `curl -I https://metmal.metmalcommunityspace.web.id/healthz` → `200`
   - `curl -I https://metmal.metmalcommunityspace.web.id/events/id-tidak-ada` → `404` + `X-Robots-Tag: noindex` (bukan 200 soft-404)
   - `curl -I https://www.metmalcommunityspace.web.id/screenshots/dashboard-users.png` → `404` (atau SPA fallback, bukan PNG)

---

## 4. Keputusan Desain & Penjaga yang JANGAN Dibalik di OMP

1. **Jangan tambah rate-limit per-IP di `GET /event-og`:** Kontrak Tiket #37 (`server/src/routes/__tests__/extraRateLimits.test.js`) — egress rewrite Vercel berbagi IP sehingga limit per-IP memblokir link preview sah.
2. **Jangan paksa blokir konflik area di `publishDraft` / un-hide 1-klik `updateEvent` tanpa UI override:** Diuji eksplisit di `adminAreaConflictGuard.test.js` & `eventVisibilityRoute.test.js`.
3. **Jangan ubah cek `result?.rowCount === 0` di `admin.js` menjadi `!result?.rowCount`:** Banyak mock unit test mengembalikan `{ rows: [] }` dengan `rowCount: undefined`. `updateEventArea` juga sengaja dikecualikan karena `eventAreaMetadata.test.js` mengharapkan `200` untuk mock `{ rows: [], rowCount: 0 }`.
4. **Jangan hapus `docs/screenshots/`:** Semua 38 PNG dipakai `README.md` (hanya dipindah keluar dari `public/` agar tidak ikut ke `dist/`).
5. **Windows Vitest:** Selalu set `$env:NODE_ENV='test'` sebelum `vitest run` (`AGENTS.md`).
6. **`// ponytail:` comments** adalah anotasi sengaja (`AGENTS.md`), bukan typo.
