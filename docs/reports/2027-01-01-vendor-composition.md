# Komposisi vendor — 1 Januari 2027

Vendor tetap **581.745 byte** (568,11 KiB), atau **182.509 byte gzip**. Build analisis menghasilkan kode vendor yang identik dengan baseline produksi: **vendor-BSJWJ0rd.js**, SHA-256 **ea1cc9a152d1acf48f9cc1166df5afb0e9b637347c1f7f228fe5e04cc29068cf**. T-B1 tidak mengurangi vendor ini; penghematan CSS pada T-B1 merupakan pengukuran terpisah.

## Reproduksi dan batas pengukuran

Dari root repo setelah npm ci:

~~~powershell
$env:NODE_ENV='production'
npm run build
node scripts/analyze-bundle.mjs
~~~

[Skrip analisis](../../scripts/analyze-bundle.mjs) membaca satu vendor dari dist/assets sebagai baseline, lalu memakai konfigurasi Vite yang sama untuk build produksi dengan sourcemap hidden. Seluruh build analisis, peta sumber, dan report.json ditulis ke **.deploy/tb3-analysis**, yang diabaikan Git. Folder produksi dist tidak menjadi tujuan build analisis. Skrip menolak direktori keluaran yang berupa symlink/junction, realpath yang bergeser, folder yang tidak diabaikan Git, vendor yang hilang/ganda, hash yang berbeda, atau akuntansi byte yang tidak lengkap.

Pengukuran ini memakai Node **v24.15.0** dan package-lock.json SHA-256 **d4201616b6a8380b18e85fe8291dbb5dc335eb98d115427d9004aa8f38c347ff**. Decoder sourcemap **@jridgewell/sourcemap-codec** sudah tersedia secara transitif melalui lockfile; tidak ada dependensi atau konfigurasi chunk yang ditambah/diubah.

Ada dua metrik yang sengaja tidak dijumlahkan:

- **Rentang generated UTF-8:** setiap segmen sourcemap memperoleh byte dari kolom generated miliknya sampai segmen berikut pada baris yang sama. Segmen terakhir berlanjut sampai akhir baris. Prefix tanpa mapping, segmen tanpa source, dan newline tetap tanpa atribusi. Ini atribusi posisi, bukan ukuran paket yang dapat dihapus secara mandiri; kode bersama dan batas hasil minifikasi dapat ambigu.
- **Rollup renderedLength:** panjang modul hasil tree-shaking sebelum Terser, dalam unit panjang karakter Rollup. Angka ini bukan ukuran akhir UTF-8 maupun gzip. Banyak modul metadata memiliki panjang nol dan tidak menyumbang kode.

Gzip hanya diukur untuk satu chunk utuh. Ukuran gzip per paket tidak bersifat aditif, sehingga tidak ditampilkan sebagai pembagian dari 182.509 byte.

## Hasil

| Metrik | Nilai |
|---|---:|
| Kode vendor akhir | 581.745 byte |
| Gzip vendor utuh | 182.509 byte |
| Byte rentang yang dipetakan ke source | 575.551 byte (98,94%) |
| Byte tanpa atribusi | 6.194 byte (1,06%) |
| Total akuntansi | 581.745 byte |
| Total renderedLength sebelum minifikasi | 1.798.096 karakter |
| Metadata modul Rollup | 1.945 entri |
| Modul dengan renderedLength > 0 | 445 entri |
| Paket dengan rentang generated > 0 | 126 paket |

Lima belas kontributor terbesar menurut rentang sourcemap, diurutkan berdasarkan metrik yang sama:

| Paket | Rentang generated (byte) | % vendor | renderedLength pra-minifikasi |
|---|---:|---:|---:|
| react-dom | 167.967 | 28,87% | 533.375 |
| react-router | 38.052 | 6,54% | 88.298 |
| lucide-react | 37.452 | 6,44% | 82.643 |
| micromark-core-commonmark | 26.638 | 4,58% | 109.024 |
| cn | 25.887 | 4,45% | 44.127 |
| @radix-ui/react-select | 19.137 | 3,29% | 53.936 |
| property-information | 18.548 | 3,19% | 33.436 |
| mdast-util-to-markdown | 17.483 | 3,01% | 68.914 |
| mdast-util-from-markdown | 10.647 | 1,83% | 31.445 |
| mdast-util-to-hast | 10.622 | 1,83% | 39.676 |
| micromark | 9.257 | 1,59% | 39.428 |
| @radix-ui/react-collection | 8.373 | 1,44% | 21.645 |
| @floating-ui/core | 7.903 | 1,36% | 27.062 |
| react | 7.635 | 1,31% | 19.920 |
| iobuffer | 7.598 | 1,31% | 19.128 |
| Paket mapped lainnya | 162.352 | 27,91% | — |
| Tanpa atribusi | 6.194 | 1,06% | — |

Seluruh paket **@radix-ui/** bersama-sama mendapat atribusi 86.732 byte (14,91%). Ini agregat dari paket yang juga muncul pada tabel, bukan tambahan atas total vendor. Untuk lucide-react, metadata memuat 1.552 modul tetapi hanya 156 yang memiliki renderedLength positif; jumlah metadata tidak membuktikan bahwa seluruh ikon masuk ke output.

## Rantai pemakai yang terverifikasi

- **Runtime React/router:** [src/main.tsx](../../src/main.tsx), baris 2–3, mengimpor react-dom/client dan BrowserRouter. [src/App.tsx](../../src/App.tsx), baris 2, memakai komponen router. Graf Rollup juga menemukan src/App.tsx → react-router-dom → react-router.
- **Primitif UI:** [select.tsx](../../src/components/shadcn/select.tsx), baris 4–6, memakai cn, Select dari radix-ui, dan ikon lucide-react. cn juga dipakai oleh primitif lain. Atribusi Radix/floating mencakup dependensi transitif primitif aktif; daftar ekspor pada barrel radix-ui sendiri tidak membuktikan bahwa setiap primitive dieksekusi.
- **Markdown pada berita:** [MarkdownBody.tsx](../../src/components/shared/MarkdownBody.tsx), baris 1–2, mengimpor react-markdown dan remark-gfm; [NewsArticlePage.tsx](../../src/pages/NewsArticlePage.tsx), baris 10/141, memakai komponen ini. Graf membuktikan MarkdownBody → react-markdown → remark-parse → mdast-util-from-markdown → micromark, serta MarkdownBody → remark-gfm → micromark-extension-gfm → micromark-extension-gfm-footnote → micromark-core-commonmark. Jalur lain melewati hast-util-to-jsx-runtime → property-information.
- **Dependensi PDF:** [letterPdfExport.ts](../../src/utils/letterPdfExport.ts), baris 18, mengimpor buildLetterPdf secara dinamis. Graf membuktikan buildLetterPdf → jspdf → fast-png → iobuffer. [eventsSchedulePdf.ts](../../src/utils/eventsSchedulePdf.ts), baris 38, juga mempertahankan batas import dinamis untuk pembangun PDF jadwal.

Kolom appImportPath pada JSON menyimpan satu jalur dependensi terpendek menuju pemakai src yang masuk build. Jalur dapat melewati barrel yang tidak menyisakan kode dan mencakup impor dinamis; ini bukan bukti bahwa paket diperlukan pada setiap rute atau pada boot awal.

## Implikasi untuk pekerjaan berikutnya

Aturan [manualChunks di vite.config.ts](../../vite.config.ts), baris 110–132, memasukkan node_modules ke vendor kecuali beberapa nama paket yang dikecualikan. Mengecualikan react-markdown/remark-gfm atau jspdf/fast-png tidak otomatis mengecualikan seluruh dependensi transitifnya. Karena itu vendor memuat parser Markdown dan iobuffer, selain pustaka yang jelas dipakai saat boot.

Tindak lanjut yang layak diuji adalah pembagian dependensi transitif fitur Markdown/PDF dengan graf impor, lalu membandingkan build dan jalur boot yang sama. Ukuran rentang di atas belum merupakan angka penghematan; ukuran, gzip, dependensi silang, dan guard entry harus diukur kembali setelah setiap eksperimen. Tidak ada pemindahan chunk atau klaim penghematan vendor pada T-B3 ini.

## Verifikasi alat

- node --check dan --help lulus; profiling produksi berulang memberi vendor dengan hash dan total byte yang sama.
- Dua smoke negatif di direktori temporary terpisah menempatkan junction pada .deploy dan pada .deploy/tb3-analysis. Keduanya berhenti dengan exit 1 sebelum build, sementara canary src dummy tetap utuh. Tidak ada junction yang diarahkan ke source produksi.
- Akuntansi 575.551 + 6.194 = 581.745 diuji oleh skrip; laporan gagal bila tidak cocok. Build analisis tetap melewati assert-lazy-entry-chunks.
- Bukti rinci privat: .deploy/tb3-analysis/report.json, .deploy/tb3-vendor-profile.log, dan .deploy/tb3-guard-smoke.json. Sourcemap tidak dipindahkan ke dist atau dicommit.
