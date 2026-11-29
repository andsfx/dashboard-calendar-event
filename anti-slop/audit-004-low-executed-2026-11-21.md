# Audit 004 — Hasil eksekusi LOW (2026-11-21)

Rujukan: `anti-slop/audit-004-2026-11-21-landing-copy.md`. Batch ini menuntaskan sisa 8 temuan LOW. Bersama batch HIGH (12) dan MEDIUM (56), seluruh 76 temuan audit 004 sudah diterapkan.

## Yang benar-benar diubah

| # | File | Perubahan |
|---|---|---|
| L-01 | `CommunityNews.tsx:102` | `Baca beritanya` → `Baca berita` |
| L-02 | `CommunityNews.tsx:101` | pemisah `\|` ditambahkan antara tanggal dan tautan (aria-hidden, karena presentasional) |
| L-07 | `CommunityRegistrationForm.tsx:473` | `maksimal 20MB` → `maks. 20 MB` |

## Yang sudah terselesaikan oleh batch sebelumnya

| # | Status |
|---|---|
| L-03 | subjudul galeri dan berita sudah berujung titik sejak batch MEDIUM (M-41, M-44) |
| L-04 | judul/langkah `Hari H` sudah diperbaiki M-38 |
| L-05 | subjudul banner diganti penuh M-45 |
| L-06 | `Setelah form diterima` ikut diganti ketika Q3 FAQ ditulis ulang M-39 |
| L-08 | `Corporate → Korporat` masuk M-53 lewat konsolidasi label tipe organisasi |

Tidak ada file baru, tanpa dependency baru, tanpa perubahan logika.

## Gate

- `npx tsc --noEmit` → 0 error
- `npm run build` → hijau
- vitest area terdampak (16 file) → 114 tes lulus
- Smoke Chromium 1440×1000, REST dimock → meta berita terbaca `26 Agustus 2026 | Baca berita`, helper unggah `PDF atau Word (doc/docx), maks. 20 MB`, badge `Berlangsung` tetap tidak tampil saat 0 event berjalan, 0 console error

## Status commit

Dua file dari batch LOW ini **belum di-commit**:
- `src/components/community/CommunityNews.tsx`
- `src/components/community/CommunityRegistrationForm.tsx`

Commit regresi hero `2da72fa` sudah masuk (`main`) sebelum batch LOW dikerjakan. Gate a11y hero tidak dijalankan ulang karena batch LOW tidak menyentuh hero atau layoutnya.
