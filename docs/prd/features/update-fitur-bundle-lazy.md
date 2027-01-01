# Dependensi transitif fitur lazy

Tanggal: 1 Januari 2027. Dasar: [profil vendor](../../reports/2027-01-01-vendor-composition.md).

## Masalah

Aturan paket pada `vite.config.ts` mengecualikan akar Markdown/PDF dari vendor, tetapi dependensi transitif seperti micromark dan iobuffer tetap masuk bundle awal. Baseline commit `e649380`: vendor 581.745 byte, gzip 182.509 byte.

## Perubahan

Gunakan graf impor statis Rollup untuk menemukan dependensi akar fitur `react-markdown`, `remark-gfm`, `unist-util-visit`, `jspdf`, `jspdf-autotable`, `qr-creator`, dan `gsap`. Modul paket yang hanya dicapai melalui akar tersebut mengikuti pembagian otomatis Rollup. Dependensi yang juga dicapai dari kode aplikasi tanpa melintasi akar fitur tetap dibagi sebagai vendor. Helper virtual Vite/CommonJS tetap tersedia bagi boot.

Nama paket harus cocok utuh, termasuk separator Windows, paket scoped, dan lokasi node_modules bertingkat. Jangan mengelompokkan seluruh folder PDF aplikasi: beberapa layout dipakai juga oleh dokumen HTML. Pertahankan import dinamis aplikasi, stub renderer DOM jsPDF, batas worker Terser, dan pengaturan preload saat ini.

Penjaga build memeriksa seluruh rantai impor statis chunk entry. Rantai hanya boleh berisi entry dan vendor; kode fitur eksklusif juga dilarang di vendor pada rantai itu. Impor dinamis tidak ikut penelusuran boot. Build harus gagal jika metadata entry hilang atau dependensi fitur bocor melalui chunk transitif.

Perintah `npm run build` juga memeriksa tipe konfigurasi Vite serta helper/tes build melalui `tsconfig.node.json` sebelum memeriksa aplikasi dan menjalankan Vite.

## Verifikasi

- Simpan hash, ukuran byte, gzip, dan rantai impor statis baseline sebelum dist ditimpa.
- Tes classifier dengan dependensi bersama, siklus, proxy CommonJS, dan batas paket; tes penjaga dengan impor transitif serta kode lazy dalam vendor.
- Jalankan build dan seluruh Vitest pemakai Markdown/ekspor PDF yang relevan dengan NODE_ENV=test dan dua worker.
- Smoke build produksi lokal dengan fixture REST: boot /events, artikel berisi GFM, serta unduhan jadwal dengan header `%PDF-`. Catat request aset dan pageerror.
- Bandingkan ukuran vendor dan seluruh jalur boot dari konfigurasi serta lockfile yang sama. Catat batas pengukuran; ukuran sourcemap per paket bukan penghematan mandiri.

Tidak ada perubahan UI, kontrak API, skema database, dependensi npm, atau konfigurasi produksi.

## Hasil implementasi

Selesai dan terverifikasi; [laporan hasil](../../reports/2027-01-01-lazy-feature-bundles.md) mencatat penurunan gzip jalur boot statis 21,6%, 29 file/236 tes unik lulus, tiga skenario smoke lulus, dan batas pengukuran.
