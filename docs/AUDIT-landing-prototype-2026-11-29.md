# Audit Prototipe Landing Publik — 2026-11-29

**Scope:** prototipe landing `Metmal Community Space` (halaman publik `/`)
**Sumber:** Open Design project `0993f9b6-98e9-4055-98bd-7cb374adde4e` — `index.html`, `styles.css`, `app.js`, `motion.js`, `public-nav.js`
**Metode:** statis (grep token + pembacaan CSS/JS) + runtime terukur (kontras terhitung, audit DOM/ARIA, uji form & dialog)
**Viewport uji:** 1440×900 dan 390×844, tema terang dan gelap
**Kontrak acuan:** [DESIGN.md](../DESIGN.md) + [brief-redesign-publik-gemini.md](archive/brief-redesign-publik-gemini.md) + [data-desain-publik-untuk-gemini.md](archive/data-desain-publik-untuk-gemini.md)
**Commit:** - (prototipe sudah dimigrasikan ke `src/components/community/*` + `CommunityLandingPage.tsx` pada 2026-11-29; lihat §8)
**Tujuan:** menentukan kelayakan migrasi prototipe ke `src/pages/CommunityLandingPage.tsx` dan mencatat deviasi yang disengaja

---

## 1. Ringkasan

| Severity | Ditemukan | Diperbaiki | Sisa | Catatan |
|----------|-----------|------------|------|---------|
| Critical | 0 | — | 0 | — |
| Major | 0 | — | 0 | — |
| Minor | 5 | 2 | 3 | 3 sisa berupa keputusan desain |
| Dibatalkan | 1 | — | 0 | klaim awal tidak terbukti (lihat §3.5) |
| Info | 2 | — | 2 | penyimpangan sadar yang perlu dicatat |

Verdict: **layak dimigrasikan.** Tidak ada pelanggaran kontrak warna, kontras AA, atau a11y struktural.

---

## 2. Yang lulus (dengan bukti)

| Aturan | Bukti |
|---|---|
| Warna aksen terkunci | Tidak ada `#00918E`/`#E24378` mentah di `styles.css`; CTA solid memakai `--wf-cta: #007a78` |
| Kontras AA light & dark | **0 kegagalan** pada elemen daun yang disapu di kedua tema, viewport 390×844 (emulasi perangkat). Elemen ber-anak (H1 ber-`<em>`, CTA ber-SVG) terlewat sweep dan diukur langsung — lihat §2b |

---
### 2b. Kontras elemen ber-anak (pengukuran langsung, bukan sweep)

| Elemen | Light | Dark |
|---|---|---|
| `h1` (ink di atas page) | 15,43:1 | 16,22:1 |
| `h1 em` (aksen di atas page) | 5,52:1 | 8,16:1 |
| `.hero-kicker` (aksen, 12px) | 5,52:1 | 8,16:1 |
| `.button` CTA terisi | 5,18:1 (putih di atas `#007a78`) | 8,46:1 (`#06120f` di atas `#33bfbc`) |
| `.button-secondary` | 15,43:1 | 16,22:1 |
| `.fine-print` (14px muted) | 5,78:1 | 8,54:1 |
| `.nav-link` (13px) | 5,78:1 | 8,54:1 |
| `.badge-accent` (12px) | 6,52:1 | 8,26:1 |
| `.text-link` di atas wash | 5,36:1 | 5,51:1 |
| `#agenda-title` H2 | 15,43:1 | 16,22:1 |
| `.event-status` (12px, aksen di atas board) | 5,77:1 | 7,35:1 |
| `.photo-label` (11px, putih di atas panel gelap) | 16,57:1 | 16,57:1 |
| `#idea-title` H2 di atas banner aksen | 5,93:1 | 8,46:1 |

Semua lulus AA (≥ 4,5:1 teks normal, ≥ 3:1 teks besar) di kedua tema.

Catatan harness: sweep pertama melaporkan 4 "kegagalan" 2,25:1 pada dark — artefak
pengukuran saat transisi warna `.button` (160 ms) belum selesai; ulangan setelah settle
memberi 0. Tema dikendalikan kelas `.dark` pada `<html>` (`app.js:32–41`), bukan
atribut `data-theme`.

### 2c. Lanjutan tabel §2

| Aturan | Bukti |
|---|---|
| Dark mode | Token paralel lengkap (`--wf-page/board/board-2/ink/ink-muted/rule/rule-control/accent/cta/pink/error`), bukan inversi paksa |
| Tipografi | Bricolage Grotesque + Geist self-hosted `woff2`, lisensi OFL disertakan |
| Tanpa eyebrow di H2 | **0** kicker/badge di atas heading section (lihat §3.1). Satu-satunya `hero-kicker` berada di atas **H1**; dua `badge` lain adalah chip status di dalam panel ("Contoh data", "Simulasi selesai") |
| Radius | Hero `31px` (`--radius-campaign` 2rem), kontrol form `12px` (`--radius-control`) |
| Struktur nav terkunci | 5 tujuan primer (Jadwal Event, Galeri, Berita, Kolaborasi, Tenant) + "Jelajahi" (5 sekunder: Direktori komunitas, Sponsor, Kolaborasi tenant, Booth dan voucher, Ajukan event, Dokumentasi) + 1 CTA; panel mobile memakai grup yang sama, destinasi identik |
| Satu intent konversi | Header, hero, banner ide (anchor `#register`), submit form, footer, sticky mobile — semuanya bermuara ke alur yang sama |
| Kosakata status | `Berlangsung` / `Mendatang` / `Selesai`; tidak ada "Live"/"Segera Hadir" |
| Sinyal pink | Tepat **1** di seluruh halaman (catatan hero `hero-photo-note`) |
| A11y struktur | 1 `h1`, urutan heading valid, semua `img` ber-`alt`, semua tombol bernama, semua input ber-label, skip link, landmark (`header`/`nav`×3/`main`/`footer`), 5 `aria-live` |
| Validasi form | 9 field `aria-invalid="true"` dengan `aria-describedby` ke pesan masing-masing; fokus berpindah ke kolom pertama yang gagal; ringkasan error me-link ke tiap field |
| Fokus & dialog | Ring fokus tosca `3px` offset `5px`; dialog foto `showModal`, fokus awal "Tutup foto", Escape menutup, fokus kembali ke pemicu |
| Motion | `gsap.matchMedia("no-preference")`; CSS reduced-motion memaksa `[data-reveal]` terlihat; failsafe 2,5 dtk + reveal saat `focusin` |
| Dependensi | **Nol** request eksternal; GSAP di-*vendor* lokal (`assets/vendor/`) |

---

## 3. Temuan

### 3.1 Eyebrow di atas H2 — diperbaiki
`index.html:303` memuat `<span class="badge badge-accent">Mari mulai dari ide</span>` tepat sebelum `#register-title`. Brief melarang eyebrow di atas H2 landing. **Diperbaiki**: span dihapus.
Catatan metode: grep berbasis nama kelas (`.eyebrow`) melewatkan pola ini; deteksi harus berbasis posisi DOM (elemen label langsung sebelum heading).

### 3.2 Target sentuh `.event-title` — diperbaiki
Tombol judul event setinggi **29px** di 390px (`font: 650 1.5rem/1.22`, `padding: 0`). Lulus WCAG 2.2 AA 2.5.8 (min 24px) tetapi di bawah kenyamanan 44px.
**Diperbaiki**: `padding: 8px 0` → terukur **45,3px**.

### 3.3 Radius kartu konten — DIPUTUSKAN: tetap 24px
`.event-card`, `.facility-card`, `.filter-panel` memakai `--radius-panel` = **24px**, sedangkan brief menyebut kartu kampanye `2rem` (32px). Keputusan pengguna (2026-11-29): kartu konten **tetap panel 24px**; hanya hero yang memakai radius kampanye 32px. Konsekuensi migrasi: kartu `Community*` memakai radius panel, bukan `--radius-campaign-card`.

### 3.4 Section sponsor & support — DIPUTUSKAN: dipisah
Tidak ada section sponsor terpisah; dukungan sponsor dilebur ke `#benefits` ("Dukungan promosi sampai Lead Sponsor."). Keputusan pengguna (2026-11-29): **pecah** menjadi section `#sponsor` tersendiri sesuai brief. Konsekuensi: (a) prototipe Open Design perlu revisi — pisahkan konten sponsor dari `#benefits`; (b) repo: `SponsorLandingPage.tsx` (`/sponsor`) sudah ada, jadi yang dibutuhkan adalah section sponsor di landing yang menaut ke sana, bukan halaman baru.

### 3.6 Urutan section — DIPUTUSKAN: ikuti prototipe
`#areas` (foto area event) muncul sebelum `#steps` dan `#faq`; brief menaruhnya di akhir (setelah kontak). Keputusan pengguna (2026-11-29): **ikuti prototipe** — urutan repo saat ini (Areas → Steps) sudah benar, tidak berubah. Brief diperbarui bila perlu.

### 3.5 Ringkasan error form — dibatalkan
Klaim awal bahwa `#form-errors` tidak diumumkan **tidak terbukti**. `app.js:499` menyediakan `announce()` dengan `#announcer` (`aria-live="polite"`, `aria-atomic="true"`), dipanggil pada `blur` (`app.js:578`) dan `change` (`app.js:586`) saat field invalid. Tidak perlu `role="alert"`.

### 3.6 Urutan section — keputusan desain
`#areas` (foto area event) muncul sebelum `#steps` dan `#faq`; brief menaruhnya di akhir (setelah kontak).

---

## 4. Penyimpangan sadar (Info)

| # | Penyimpangan | Alasan |
|---|---|---|
| I-1 | 7 kemunculan "Daftar event" (bukan 5) | Banner ide memakai anchor `#register` sebagai pengecualian yang mengarahkan ke section, bukan halaman baru; submit form adalah label aksi berbeda |
| I-2 | Tidak ada route terpisah pada prototipe | Prototipe hanya mencakup landing `/`; surface 2–8 (Jadwal, Galeri, Berita, Sponsor, Tenant, Kolaborasi, form tenant) belum diredesain |

---

## 5. Verifikasi pasca-perbaikan

| Metrik | Sebelum | Sesudah |
|---|---|---|
| Kontras light (kegagalan) | 0 | **0** |
| Kontras dark (kegagalan) | 0 | **0** |
| Eyebrow di atas H2 | 1 | **0** |
| Tinggi target `.event-title` (390×844, emulasi perangkat) | 29px | **45,3px** |
| Tinggi link menu mobile (390×844) | — | **48–51px** |
| Scroll horizontal (390×844) | — | tidak ada |

> Verifikasi mobile memakai emulasi perangkat Chrome DevTools
> (`--viewport "390x844x1,mobile,touch"`), bukan resize jendela — resize berhenti di
> `innerWidth=500` (batas minimum jendela). Menu mobile: 12 destinasi tampil, fokus
> tetap di toggle saat terbuka dan kembali ke toggle saat ditutup; grup "Jelajahi"
> memakai state bersama dengan toggle desktop.

---

## 6. Metode reproduksi

1. Sajikan direktori proyek: `python -m http.server 4599 --bind 127.0.0.1` dari `resolvedDir` proyek Open Design.
2. Buka `http://127.0.0.1:4599/index.html` di Chrome DevTools.
3. Jalankan skrip audit di konsol: hitung `contrastRatio` tiap teks terhadap latar opak terdekat (abaikan latar transparan/`background-image`), daftar elemen `badge|kicker` yang bersaudara langsung sebelum `h2`, ukur `getBoundingClientRect()` elemen interaktif.
4. Uji form: submit kosong → periksa `aria-invalid`/`aria-describedby`/fokus; buka dialog foto → Escape → periksa pengembalian fokus.
5. Ulangi dengan tema gelap (`#theme-toggle`).

---

## 7. Kesimpulan

Prototipe landing siap dimigrasikan. Dua cacat terukur sudah diperbaiki di sumber Open Design; tiga temuan sisa adalah keputusan desain yang harus diambil sebelum atau selama migrasi, bukan penghalang teknis.

---

## 8. Status migrasi (2026-11-29)

Migrasi tampilan selesai untuk seluruh section landing. Data, foto, tautan, dan perilaku berasal dari repo; angka contoh, foto stok, filter agenda, dan simulasi form milik prototipe **tidak** ikut dipindahkan.

| Bagian | Berkas | Catatan |
|---|---|---|
| Token | `src/styles/dashboard-wayfinding.css` | `--wf-cta`, `--wf-tint`, `--wf-tint-ink`, `--wf-pink`, `--wf-pink-ink`, `--wf-error`, `--wf-shadow` ditambahkan; nilai mengikuti prototipe dan flip di `.dark` |
| Hero, agenda, social proof | `CommunityHero`, `CommunityUpcomingEvents`, `CommunitySocialProof` | Hero dua kolom di atas warm paper, papan foto 32px, metrik dari `communityStats`, daftar agenda berjalan dari data nyata |
| Keuntungan + sponsor | `CommunityBenefits`, `CommunitySponsor` (baru) | Sponsor dipisah menjadi `#sponsor`; keuntungan memuat tiga baris |
| Fasilitas, area, langkah, FAQ | `CommunityFacilities`, `CommunityEventAreas`, `CommunitySteps`, `CommunityFAQ` | Enam fasilitas nyata, galeri foto area + lightbox, empat langkah, akordeon FAQ tidak berubah |
| Galeri, berita, kontak | `CommunityGallery`, `CommunityNews`, `CommunityContact` | Album dan artikel nyata, section kontak deep-tosca permanen |
| Formulir | `CommunityRegistrationForm`, `OrganizationTypeSelector`, `TypeSpecificFields` | 11 field, email dan lampiran proposal tetap opsional, form tetap di luar `.reveal-stage` |
| Komposisi | `src/pages/CommunityLandingPage.tsx` | Urutan section mengikuti keputusan §3.4/§3.6, banner konversi jadi kartu aksen, footer memakai token `--wf-*` |

Verifikasi yang dijalankan: `npx tsc --noEmit` (0 error), `npm run build` (sukses), `NODE_ENV=test npx vitest run src/components/community` (16 berkas / 89 tes lulus, termasuk `CommunitySponsor` baru), `PublicFormsRevealGuard` (3/3), serta pemeriksaan browser di 1440, 768, dan 390 px: nol overflow horizontal, nol target di bawah 44 px, urutan heading tanpa `h4`, dan section `#sponsor` berada tepat setelah `#benefits`. Kontras terukur pada pasangan terketat: muted di atas `--wf-board-2` 5,43:1, putih di atas `--wf-accent` 5,95:1, aksen di atas `--wf-page` 5,54:1. Tema gelap terverifikasi lewat token (`--wf-page` = `#0e1612`, label toggle berubah).

Cakupan parallax hero diukur ulang setelah perbaikan: `[data-hero-media]` (120% tinggi, offset -10%) terhadap frame `aspect-[4/3]` tetap menutup penuh pada `yPercent` -6, -3, 0, +3, +6 di 1440 px dan 390 px. Jarak lapisan ke tepi frame selalu negatif, sisa aman terketat 7,5 px di frame 267 px (390 px) dan 5,6 px di frame 534 px (1440 px).

Belum diverifikasi: tinjauan piksel per section (pembanding gambar prototipe) karena kuota model visi sedang rate-limited; bukti yang ada berupa struktur DOM, gaya terhitung, dan pengukuran kontras.
