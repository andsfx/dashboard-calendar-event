# Audit 004 — Hasil eksekusi HIGH (2026-11-21)

Rujukan: `anti-slop/audit-004-2026-11-21-landing-copy.md`. Lingkup batch ini **hanya 12 temuan HIGH**; M dan L belum disentuh.

## Ringkasan

| # | Temuan | Perubahan | Verifikasi |
|---|---|---|---|
| H-01 | `100% gratis` di strip hero | `Tanpa biaya sewa (sesuai review)` | smoke: strip terbaca benar |
| H-02 | Klaim gratis tanpa syarat di benefit | `…tersedia tanpa biaya sewa sesuai review dan jadwal.` | tes komponen lulus |
| H-03 | FAQ Q1 `Benar 100% gratis…` | jawaban diganti versi bersyarat (review, konsep, jadwal) | tes FAQ lulus |
| H-04 | `Fasilitas 100% gratis untuk komunitas` | `Venue dan peralatan tanpa biaya sewa sesuai review dan Jadwal Event` | tes form lulus |
| H-05 | `Data kamu aman` | `Data hanya digunakan untuk proses pendaftaran dan koordinasi acara.` | tes form lulus |
| H-06 | `Eksposur ke ribuan pengunjung` | `Jangkau pengunjung Metmal Bekasi dan buka peluang kolaborasi dengan penyelenggara lain.` | tes komponen lulus |
| H-07 | Tanggal album mentah | `formatDateRange(album.eventDate)` | smoke: `2 Mei 2026` |
| H-08 | Paragraf fasilitas menghapus syarat | `Berlaku sesuai review dan jadwal. Kamu cukup fokus menyiapkan konsep acara.` | tes komponen lulus |
| H-09 | Jam mentah `06:00 - 10:00` | `06.00 - 10.00 WIB` lewat `formatEventTime` lokal | smoke: kedua kartu benar |
| H-10 | `+` pada hitungan harian | `formatCount()` baru; papan hero tidak lagi `+` | smoke: `0`/`3` polos |
| H-11 | `<title>`/OG/Twitter statis | `Ruang Event - Metropolitan Mall Bekasi` | smoke: title + og:title |
| H-12 | description statis `gratis` | diganti versi brief §1 | smoke: meta description |

## File tersentuh

- `index.html` — title, description, og:title/description, twitter:title/description
- `src/pages/CommunityLandingPage.tsx` — `usePageMeta` (H-11/H-12)
- `src/components/community/CommunityHero.tsx` — strip (H-01), papan angka (H-10)
- `src/components/community/countFormat.ts` — `formatCount()`
- `src/components/community/CommunityBenefits.tsx` — dua deskripsi (H-02, H-06)
- `src/components/community/CommunityFacilities.tsx` — paragraf syarat (H-08)
- `src/components/community/CommunityFAQ.tsx` — Q1 (H-03)
- `src/components/community/CommunityRegistrationForm.tsx` — privasi + fasilitas (H-04, H-05)
- `src/components/community/CommunityGallery.tsx` — tanggal album (H-07)
- `src/components/community/CommunityUpcomingEvents.tsx` — `formatEventTime` (H-09)
- Tes diperbarui: `CommunityHero.test.tsx`, `CommunityFAQ.test.tsx`
- Tes baru: `CommunityUpcomingEventsTime.test.tsx` (4 kasus: rentang, jam tunggal, prosa tanpa WIB, prosa dengan WIB)

## Gate

- `npx tsc --noEmit` → 0 error
- `npm run build` → hijau (15,76 s)
- vitest penuh (`--maxWorkers=2`, `NODE_ENV=test`) → **181 file / 1512 tes lulus**; setelah penajaman H-09: 13 file area community / 75 tes lulus, termasuk 4 tes baru
- Smoke Chromium 1440×900, REST dimock: title/description/og benar, strip benar, papan angka `0/3` tanpa `+`, kartu jadwal `06.00 - 10.00 WIB` dan `16.00 - 17.00 WIB`, galeri `2 Mei 2026`, 0 console error

## Catatan

- `formatEventTime` memakai `parseTimeRange` untuk rentang dan `parseStartTime` untuk jam tunggal kanonik (`13:00` → `13.00 WIB`). Bila keduanya gagal, nilai dikembalikan apa adanya: prosa seperti `Sepanjang hari` tidak menjadi `Sepanjang hari WIB`, dan `11.00 WIB - selesai` tetap utuh.
- H-11/H-12 hanya berlaku untuk rute `/`. Halaman lain masih memakai metadata masing-masing; OG server-side untuk `/` tidak ada di repo ini.
- Tes yang masih memakai copy MEDIUM (mis. `Semua udah disiapin.`, `Bukan cuma dikasih tempat.`, `Cek event`) sengaja tidak diubah karena batch berikutnya.
