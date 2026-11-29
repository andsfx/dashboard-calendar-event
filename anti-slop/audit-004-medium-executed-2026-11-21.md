# Audit 004 — Hasil eksekusi MEDIUM (2026-11-21)

Rujukan: `anti-slop/audit-004-2026-11-21-landing-copy.md`. Batch ini menuntaskan 56 temuan MEDIUM. LOW belum disentuh, kecuali yang menempel pada string yang memang diganti M (mis. `maks. 20 MB`, `Hari H`).

## Ringkasan per blok

| Blok | Temuan | Hasil |
|---|---|---|
| §1 Meta | M-01, M-02 | Sudah selesai di batch HIGH (`usePageMeta` ikut diubah bersama `index.html`) |
| §2 Nav & skip | M-03, M-04, M-05 | `Jadwal Event`, trigger `text-[13px] font-medium`, `Langsung ke formulir pendaftaran` |
| §3 Hero & metrik | M-06…M-18 | strip, H1, subjudul, CTA, aside, badge, label metrik, label band kepercayaan, metrik ketiga disembunyikan |
| §4 Event | M-19…M-23 | badge `Mendatang`/`Berlangsung`, `Mulai dalam`, `Lihat detail`, `Lihat Jadwal Event`, badge pada dua kartu lanjutan |
| §5 Benefit | M-24…M-29 | H2, subjudul, empat judul kartu, CTA Lead Sponsor |
| §5 Fasilitas | M-30…M-35 | H2, dua paragraf, tiga label item, detail item 2/5 |
| §5 Area & alur | M-36…M-39 | subjudul area, H2 alur, empat deskripsi alur, Q1–Q6 FAQ |
| §6 Galeri/berita/banner | M-40…M-46 | H2/subjudul galeri, `Ikuti`, H2/subjudul berita, subjudul banner, CTA `Daftar event` → `#register` |
| §7 Formulir & kontak | M-47…M-56 | panel kiri, panduan, tiga poin, delapan label tipe organisasi, hint grid, kontak |

## Keputusan implementasi yang menyimpang dari teks literal brief

- **Badge `Berlangsung` di hero** hanya dirender bila `ongoingCount > 0`. Brief meminta katanya; menampilkan label status tanpa event yang berjalan adalah klaim palsu (C-5). Tanpa event berjalan, header kartu hanya menampilkan `Jadwal terdekat`.
- **Metrik ketiga `Total event` dihapus** dari band kepercayaan, bukan diberi label pembeda. Dua angka kumulatif yang tersisa (`Event terlaksana`, `Penyelenggara`) adalah yang diminta brief. Prop `totalEvents` yang jadi tak terpakai ikut dihapus dari `CommunitySocialProof` dan pemanggilnya.
- **Label tipe organisasi dikonsolidasikan.** `organizationTypeLabels.ts` kini satu-satunya sumber label; `OrganizationTypeSelector` dan `CommunityRegistrationForm` mengimpornya. Tiga salinan label yang dulu bisa menyimpang tinggal satu.
- **`Jadwal Event`** mengubah header di semua halaman publik karena `publicNav.ts` adalah sumber tunggal. Itu efek yang disetujui brief §2.

## Perbaikan regresi yang muncul saat verifikasi

- Subjudul hero yang lebih panjang membuat gate `hero copy stays above the 87% line` gagal di 320/375 px (89,66% dan 87,67%; elemen terendah label metrik ketiga di aside). Perbaikannya hanya di lebar kecil: `pb-16 → pb-24` (base), sementara `sm:pb-20` dibiarkan seperti semula. Dengan begitu 768/1280 tidak bergeser sama sekali; gate lulus 2/2 (terang + gelap) di kelima viewport 320/375/414/768/1280.
- Badge `Berlangsung` diberi tes regresi di `CommunityHero.test.tsx` (1 kemunculan tanpa event, 2 dengan event berjalan).
- Tes kontrak `communityStats.test.tsx` diperbarui: band kepercayaan kini dua metrik, dan `Total event` sengaja tidak dirender di sana (tetap ada di `/events`).

## File tersentuh

`index.html` (batch HIGH) · `src/pages/CommunityLandingPage.tsx` · `src/components/nav/publicNav.ts` · `src/components/nav/NavDropdown.tsx` · `src/components/community/{CommunityHero,CommunitySocialProof,CommunityUpcomingEvents,CommunityBenefits,CommunityFacilities,CommunityEventAreas,CommunitySteps,CommunityFAQ,CommunityGallery,CommunityNews,CommunityRegistrationForm,OrganizationTypeSelector,organizationTypeLabels,countFormat}.tsx/ts` · `src/data/featureDocs.ts` · tes: `CommunityHero`, `CommunitySocialProof`, `CommunityBenefits`, `CommunityFacilities`, `CommunitySteps`, `CommunityFAQ`, `CommunityRegistrationForm`, `CommunityLandingHeadings`, `communityStats`, `PublicSiteHeader`, `CommunityUpcomingEventsTime`.

## Gate

- `npx tsc --noEmit` → 0 error
- `npm run build` → hijau (15,54 s)
- vitest penuh (`--maxWorkers=2`, `NODE_ENV=test`) → **183 file / 1521 tes lulus**
- `playwright.a11y.config.ts -g "hero copy stays above"` → **2/2 lulus** (terang + gelap, 320/375/414/768/1280)
- Smoke Chromium: nav `Jadwal Event`, H1 baru, strip, aside tanpa badge saat 0 event berjalan, `MENDATANG` pada ketiga kartu, `06.00 - 10.00 WIB`, `Mulai dalam`, benefit/fasilitas/alur/FAQ/galeri/berita/banner/form/kontak sesuai brief, galeri `2 Mei 2026`, hint tipe organisasi tampil, 0 console error.

## Status commit

Commit `5d3278a` (dibuat di luar sesi ini) memuat batch M **sebelum** dua perbaikan regresi. Dua hal berikut masih **uncommitted** dan wajib ikut sebelum deploy dari commit itu:

1. `CommunityHero.tsx` — badge `Berlangsung` digate `ongoingCount > 0`, padding bawah mobile `pb-24`.
2. `CommunityHero.test.tsx` — tes regresi badge.

Deploy dari `5d3278a` tanpa commit lanjutan akan membawa badge status palsu dan gate a11y 320/375 merah.
