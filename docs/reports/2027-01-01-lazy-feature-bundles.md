# Pemisahan dependensi transitif fitur lazy

Tanggal: 1 Januari 2027. Baseline: `e649380`. Lanjutan dari [profil vendor](2027-01-01-vendor-composition.md) dan [brief perubahan](../prd/features/update-fitur-bundle-lazy.md).

## Hasil

Graf impor Rollup kini memisahkan dependensi eksklusif Markdown, PDF, QR, dan GSAP dari vendor. Dependensi yang juga dipakai aplikasi tanpa melintasi akar fitur tetap dibagi sebagai vendor. Tidak ada perubahan dependensi npm atau lockfile.

| Output | Baseline byte | Hasil byte | Baseline gzip byte | Hasil gzip byte |
|---|---:|---:|---:|---:|
| Entry | 148.482 | 147.227 | 41.078 | 40.535 |
| Vendor | 581.745 | 415.196 | 182.509 | 134.764 |
| Seluruh jalur boot statis | 730.227 | 562.423 | 223.587 | 175.299 |

Jalur boot statis berkurang 167.804 byte; jumlah gzip berkurang 48.288 byte (**21,6%**). Pengukuran menjumlahkan gzip setiap chunk pada closure impor statis entry. Angka ini bukan seluruh JavaScript rute, hasil pengukuran jaringan, atau klaim perubahan waktu muat. Lockfile, pengaturan minifikasi, dan lingkungan build sama.

Entry akhir `index-CEebyIR-.js` hanya mengimpor `vendor-B68c8nje.js` secara statis; vendor tidak mengimpor chunk lain. SHA256:

```text
index-CEebyIR-.js  cd5d95faa66e3576161d189e1a1a52e20352aa8e7d35adf44fad0ba423341890
vendor-B68c8nje.js d35fd56bb65d35da74966d9d684d2c5d612808c723f79198ce615a7e7fade189
```

## Penjaga kekambuhan

[build/lazyChunks.ts](../../build/lazyChunks.ts) menentukan closure statis akar fitur dan mengurangi modul yang juga diperlukan melalui jalur aplikasi lain. Pencocokan paket mengenali separator Windows, paket scoped, node_modules bertingkat, dan proxy CommonJS. Helper bersama Vite/CommonJS tetap berada di vendor; cache klasifikasi direset saat build dimulai.

Penjaga `generateBundle` memeriksa seluruh rantai impor statis entry, termasuk impor milik vendor. Entry yang hilang, output impor yang tidak ditemukan, impor statis selain vendor, atau kode fitur eksklusif yang masih dirender pada jalur boot menggagalkan build. Modul yang sepenuhnya di-tree-shake diabaikan.

`npm run build` juga melakukan typecheck konfigurasi Vite dan helper/tes build melalui `tsconfig.node.json`, sebelum typecheck aplikasi serta build Vite.

## Verifikasi

- `npm run build` terakhir lulus. Hash entry/vendor sama dengan hasil sebelum smoke.
- Vitest dengan `NODE_ENV=test`, dua worker: **29 file / 236 tes unik** lulus. Batch Markdown/PDF/helper: 23 file/149 tes; batch letters/ekspor/GSAP/helper: 7 file/100 tes; 13 tes helper ada pada kedua batch. Ada peringatan `act(...)`; tidak ada tes gagal.
- 13 tes helper mencakup batas paket, dependency bersama, siklus, proxy CommonJS, guard transitif, dan integrasi Rollup yang menolak impor Markdown eager.
- Review independen menghasilkan nol temuan material, termasuk perubahan build script. Reviewer juga menjalankan 13 tes helper dan probe cache Rollup lintas tiga build/CommonJS. Probe tambahan itu belum menjadi tes committed.
- Build metadata tambahan mencocokkan 126 chunk JavaScript terhadap dist sebelum smoke. Sesudah build akhir, **69 respons JS dari smoke (37 aset unik)** dicocokkan ulang dengan SHA256 dist; seluruhnya sama.

Smoke memakai Chromium dengan context dingin dan fixture seluruh `/api/v1/**`, termasuk origin API produksi. Tidak ada request tulis ke produksi.

| Skenario | Bukti | Hasil |
|---|---|---|
| `/events` | 25 chunk JS; paket engine Markdown/PDF belum diminta | Lulus |
| Artikel berita | Heading, link, tabel GFM, task list, dan strikethrough tampil; 11 chunk JS; 61 paket Markdown; engine PDF belum diminta | Lulus |
| Ekspor jadwal | Jumlah chunk 25 → 29 → 33 saat boot → opsi → generate; lima paket PDF baru diminta saat generate; Markdown tetap belum diminta | Lulus |

PDF berukuran 22.315 byte, header `%PDF-1.3`, satu halaman. SHA256 `35a895efe33ef43c61cfa431170dbdfe56d96fcc9185edfa279ec77894622f14`. PyMuPDF membaca fixture judul, tanggal, waktu, dan lokasi yang benar; render halaman berisi logo, metrik, tabel, dan footer telah dilihat. Viewer PDF Chromium headless sendiri menampilkan iframe putih, sehingga pemeriksaan isi memakai render PDF terpisah. Layar `/events` serta artikel juga telah dilihat. Error browser/aset, hash mismatch, dan mutasi tak terduga: nol.

Artefak privat berada di `.deploy/`: `lazy-final-command-build.log`, `lazy-final-command-metrics.json`, `lazy-feature-chunks.json`, `lazy-feature-smoke-report.json`, `lazy-vitest.log`, `lazy-vitest-additional.log`, screenshot smoke, dan PDF hasil ekspor. Artefak tersebut diabaikan Git.
