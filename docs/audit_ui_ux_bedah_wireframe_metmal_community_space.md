# Audit UI/UX & Bedah Struktur Wireframe: Metmal Community Space

## Bagian 1: Laporan Audit UI/UX

Secara fondasi visual, desain halaman ini sudah memiliki arah yang matang: palet warna *warm neutral* dipadukan aksen *teal* terasa modern, ramah, dan tidak melelahkan mata, serta ritme pergantian warna latar antar-*section* cukup membantu memisahkan topik. 

Namun, dari sudut pandang *layout maturity* dan kesiapan konversi (*conversion readiness*), masih ada beberapa celah krusial—mulai dari aset visual yang kosong, ketimpangan ruang, hingga absennya jangkar navigasi dan penutup—yang berisiko menurunkan kepercayaan penyelenggara acara sebelum mereka sempat mengklik CTA.

### 1. Temuan Kritis (Prioritas Perbaikan Utama)
* **4 dari 5 kartu venue masih berupa placeholder kosong ("Pilihan area acara"):** Untuk produk penawaran ruang acara, foto lokasi adalah pendorong keputusan nomor satu. Menampilkan hanya satu foto asli berdampingan dengan empat kotak biru berikon kecil memberi kesan situs belum selesai (*under construction*). Selain itu, 5 kartu dalam grid 2 kolom menyisakan satu *orphan card* di baris terakhir.
* **Ruang kosong masif di section "Dukungan promosi sampai peluang Lead Sponsor":** Separuh bidang sebelah kanan benar-benar kosong tanpa elemen visual, statistik jangkauan, atau contoh *mockup* media promosi. Di mata pengguna, ruang mati sebesar ini sering terbaca sebagai aset gambar yang gagal termuat (*broken layout*).
* **Disasosiasi visual di section "Event yang siap meramaikan":** Poster acara di sisi kanan melayang sendirian di tengah ruang kosong yang lebar, terpisah dari kartu detail acara di sebelah kiri. Pola ini melanggar *Law of Proximity* (Gestalt).
* **Absennya Navigation Bar, Final CTA, dan Footer:** Tidak terlihat *header* di puncak halaman (logo, *anchor links*, CTA cepat), dan halaman terputus mendadak tepat setelah item FAQ terakhir tanpa *closing CTA banner* maupun *footer* kontak resmi.

### 2. Evaluasi Layout, Hierarki Visual & UX Flow
* **Proporsi dan dominasi CTA di Hero Section:** Tombol primer berwarna *teal* di sisi kiri terlihat terlalu mungil dibandingkan bobot visual kartu foto gedung di sebelah kanan.
* **Strip metrik sosial (Social Proof) terlalu renggang:** Baris angka pencapaian (`250+`, `237+`) tepat di bawah Hero memiliki jarak horizontal yang terlalu jauh sehingga kurang memberi efek *trust anchor* instan.
* **Ambiguitas status di section "Cuma 4 langkah":** Langkah pertama menggunakan ikon berlatar *teal* solid, sedangkan langkah ke-2 hingga ke-4 tampak pudar tanpa garis penghubung (*connector*), sehingga terbaca seperti status *active* vs *disabled*.
* **Pergeseran sumbu alignment pada section FAQ:** Judul dan tumpukan *accordion* tiba-tiba menyempit ke tengah, mematahkan ritme baca vertikal (*F-pattern*) yang sebelumnya konsisten rata kiri.
* **Kelelahan kartu (*card fatigue*):** Hampir seluruh informasi dibungkus kotak putih seragam dengan ikon berukuran sangat kecil.

### 3. Elemen yang Sudah Kuat
* **Konteks langsung di *above-the-fold*:** Foto gedung beserta ringkasan spesifikasi tempat di sisi kanan Hero sangat efektif memberi gambaran skala lokasi secara instan.
* **Ritme warna antar-section:** Peralihan halus antara latar *off-white*, *soft cyan/teal*, dan *warm beige* memisahkan topik tanpa garis pembatas kaku.
* **Status awal FAQ:** Membuka satu item pertama secara *default* memberikan isyarat interaksi yang intuitif.

### 4. Matriks Prioritas Eksekusi

| Area / Section | Masalah Utama | Rekomendasi Perbaikan Konkret | Prioritas |
| :--- | :--- | :--- | :--- |
| **Pilihan Area Acara** | 4 dari 5 kartu placeholder & menyisakan 1 *orphan card* | Lengkapi seluruh foto asli area (rasio 16:9 atau 4:3); tambahkan kartu ke-6 berupa CTA "Konsultasi Area Lainnya" | **P0** |
| **Event Mendatang** | Poster di kanan terpisah dari kartu detail di kiri | Gabungkan poster langsung ke dalam *featured event card* (split layout dalam 1 kartu utuh) | **P0** |
| **Dukungan Promosi** | 50% area kanan kosong melompong | Isi kolom kanan dengan *visual showcase* (mockup penempatan promosi & metrik *footfall*/*reach*) | **P0** |
| **Global Shell (Top & Bottom)** | Tidak ada Navbar, Final CTA, dan Footer | Tambahkan *sticky header* minimalis, *closing CTA banner* di bawah FAQ, serta *footer* kontak resmi | **P0** |
| **Hero & Social Proof** | Tombol CTA terlalu kecil; metrik terlalu renggang | Perbesar *padding* CTA primer (`py-3.5 px-6`+), rapatkan *trust bar* dalam grid 3–4 kolom seimbang | **P1** |
| **Alur 4 Langkah & FAQ** | Ikon langkah 2–4 terkesan nonaktif; FAQ keluar dari sumbu *grid* | Gunakan penomoran tegas (`01`–`04`) + garis penghubung; ubah FAQ ke *2-column split* | **P2** |

---

## Bagian 2: Bedah Struktur Wireframe & Panduan Grid

### Panduan Grid Global (Desktop)
* **Container Max-Width:** `1200px` – `1280px` (rata tengah)
* **Sistem Kolom:** `12 Columns`
* **Gutter (Jarak antar kolom):** `24px` (`gap-6`)
* **Section Vertical Padding:** `80px` – `96px` (`py-20` atau `py-24`) untuk memberi ruang napas yang konsisten.

---

### 1. Section: Event yang Siap Meramaikan (Featured Event)

**Tujuan Perbaikan:** Menyatukan poster dan detail acara ke dalam satu kontainer kartu utama (*Law of Proximity*), sehingga mata pengguna langsung mengasosiasikan visual poster dengan jadwal, *countdown*, dan tombol CTA.

#### Struktur Wireframe (12-Column Grid)
```text
[ Heading: Event yang siap meramaikan Metmal Bekasi                           ]
[ Subheading: Intip keseruan acara komunitas yang bakal hadir...              ]

+-----------------------------------------------------------------------------+
|  FEATURED EVENT CARD (Span 12 Kolom - Background Putih, Shadow Halus)       |
|  +-------------------------------------------+  +-------------------------+ |
|  |  KIRI (7 Kolom)                           |  |  KANAN (5 Kolom)        | |
|  |  [Badge: Upcoming]  [Kategori: Olahraga]  |  |                         | |
|  |                                           |  |                         | |
|  |  ### Judul Event Utama yang Jelas         |  |     [ POSTER EVENT ]    | |
|  |  [Icon] Tanggal  |  [Icon] Lokasi Area    |  |     Rasio 4:5 atau 1:1  | |
|  |                                           |  |     Object-cover,       | |
|  |  Deskripsi singkat 2-3 baris mengenai     |  |     Rounded-xl          | |
|  |  keseruan acara dan siapa yang bisa ikut. |  |                         | |
|  |                                           |  |                         | |
|  |  [ 08 Hari ] [ 14 Jam ] [ 32 Mnt ]        |  |                         | |
|  |                                           |  |                         | |
|  |  [ Tombol Primer: Daftar / Lihat Detail ] |  |                         | |
|  +-------------------------------------------+  +-------------------------+ |
+-----------------------------------------------------------------------------+

+-------------------------------------+ +-------------------------------------+
|  UPCOMING MINI CARD 1 (6 Kolom)     | |  UPCOMING MINI CARD 2 (6 Kolom)     |
|  [Thumb] | [Badge] Tanggal          | |  [Thumb] | [Badge] Tanggal          |
|  (80x80) | Judul Event Berikutnya   | |  (80x80) | Judul Event Berikutnya   |
|          | Lokasi Area ->           | |          | Lokasi Area ->           |
+-------------------------------------+ +-------------------------------------+
```

#### Catatan Teknis UX:
* Pada tampilan **Mobile**, bagian kanan (Poster) dipindahkan ke atas (urutan pertama di dalam kartu) agar visual tetap menjadi penarik perhatian utama.
* Tambahkan *thumbnail* kecil pada dua kartu event tambahan di bawah agar tidak terlihat terlalu kering dan berbasis teks semata.

---

### 2. Section: Dukungan Promosi & Peluang Lead Sponsor

**Tujuan Perbaikan:** Menghilangkan *dead space* 50% di sebelah kanan dengan menghadirkan bukti nyata (*tangible value*) berupa metrik trafik mal dan visualisasi titik promosi yang akan didapatkan penyelenggara acara.

#### Struktur Wireframe (12-Column Grid)
```text
+-----------------------------------+  +--------------------------------------+
|  KIRI (5 Kolom - Vertical Center) |  |  KANAN (7 Kolom - Bento Grid)        |
|                                   |  |  +----------------+ +--------------+ |
|  [Eyebrow: VALUE ADDED]           |  |  | STAT CARD 1    | | STAT CARD 2  | |
|                                   |  |  | 50.000+        | | 120K+        | |
|  ## Dukungan promosi sampai       |  |  | Pengunjung /   | | Reach Media  | |
|     peluang Lead Sponsor          |  |  | Akhir Pekan    | | Sosial Resmi | |
|                                   |  |  +----------------+ +--------------+ |
|  Paragraf singkat tentang bantu   |  |                                      |
|  publikasi dan potensi sponsor.   |  |  +---------------------------------+ |
|                                   |  |  | VISUAL SHOWCASE (Span 2 Kolom)  | |
|  (v) Publikasi LED & Videotron    |  |  |                                 | |
|  (v) Eksposur IG & TikTok Mal     |  |  |  [ Foto / Mockup Penempatan     | |
|  (v) Akses Database Tenant        |  |  |    Promosi di Area Mal: LED,    | |
|                                   |  |  |    Standing Banner, & IG Post ] | |
|  [ Tombol Primer: Ajukan Acara ]  |  |  |                                 | |
|                                   |  |  +---------------------------------+ |
+-----------------------------------+  +--------------------------------------+
```

#### Catatan Teknis UX:
* Menggunakan proporsi asimetris **5:7** membuat sisi visual di kanan lebih leluasa bernapas sekaligus menyeimbangkan panjang teks di kiri.
* Dua *Stat Card* di atas foto berfungsi sebagai *quantitative proof* bagi *Event Organizer* (EO) yang butuh data jumlah pengunjung untuk proposal sponsor mereka.

---

### 3. Section: Pilihan Area Acara (Venue Showcase)

**Tujuan Perbaikan:** Menghapus seluruh *placeholder* kosong dan menghilangkan *orphan card* (kartu ke-5 yang sendirian di baris bawah) dengan menyempurnakan grid menjadi **6 kartu (2x3)** yang simetris, di mana kartu ke-6 berfungsi sebagai *conversion hook*.

#### Struktur Wireframe (12-Column Grid)
```text
+---------------------------+  +----------------------------------------------+
|  KIRI (4 Kolom - Sticky)  |  |  KANAN (8 Kolom - Grid 2 Kolom x 3 Baris)    |
|                           |  |  +--------------------+ +------------------+ |
|  ## Pilihan area acara    |  |  | [Foto Asli 16:9]   | | [Foto Asli 16:9] | |
|     di Metropolitan       |  |  | Main Atrium        | | Roof Garden      | |
|     Mall Bekasi           |  |  | Kap: 500 | Indoor  | | Kap: 200 | Out.. | |
|                           |  |  +--------------------+ +------------------+ |
|  Pilih ruang yang paling  |  |                                              |
|  pas dengan skala dan     |  |  +--------------------+ +------------------+ |
|  konsep acaramu.          |  |  | [Foto Asli 16:9]   | | [Foto Asli 16:9] | |
|                           |  |  | Corridor Area      | | Community Hall   | |
|  [Filter/Tag Opsional:]   |  |  | Kap: 150 | Indoor  | | Kap: 100 | Indoor| |
|  (Semua) (Indoor) (Out.)  |  |  +--------------------+ +------------------+ |
|                           |  |                                              |
|                           |  |  +--------------------+ +------------------+ |
|                           |  |  | [Foto Asli 16:9]   | | [CTA CARD - TEAL]| |
|                           |  |  | Open Plaza         | | Butuh area       | |
|                           |  |  | Kap: 300 | Outdoor | | khusus / custom? | |
|                           |  |  |                    | |                  | |
|                           |  |  |                    | | [Konsultasi ->]  | |
|                           |  |  +--------------------+ +------------------+ |
+---------------------------+  +----------------------------------------------+
```

#### Catatan Teknis UX:
* **Sticky Left Column (`position: sticky; top: 100px`):** Saat pengguna menggulir daftar 6 area di kanan, judul dan deskripsi di kiri tetap mengikuti sehingga tidak meninggalkan ruang putih kosong panjang di sisi kiri bawah.
* **Spesifikasi Ringkas pada Kartu:** Di bawah nama area, wajib cantumkan minimal 2 *micro-metadata* penting bagi EO: **Kapasitas orang** dan **Tipe ruang (Indoor/Outdoor)**.
* **Kartu ke-6 (CTA Card):** Menggunakan warna latar aksen *teal* lembut atau *border dashed* dengan tombol konsultasi langsung ke WhatsApp/Form, mengubah lubang *layout* menjadi peluang konversi.