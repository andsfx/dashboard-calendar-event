# Spesifikasi Redesign Layout & Background Color: Metmal Community Space

* **Target Platform:** Web Landing Page (`www.metmalcommunityspace.web.id`)
* **Status:** Siap Implementasi Frontend (Scope Terkunci: Layout & Background Color Only)
* **Batasan Redesign (Strict Guardrails):**
  * **In Scope (Diubah):** Struktur *layout* halaman, sistem *grid*, *alignment*, proporsi ruang, penataan kartu, *responsive behavior*, dan sistem warna *background* (*4-Token Surface* beserta penyesuaian kontras permukaan).
  * **Out of Scope (Tidak Diubah):** **Font / *font-family***, seluruh ***copywriting* existing** (headline, deskripsi, label tombol, isi kartu, teks FAQ), serta mekanisme formulir/modal pengajuan existing.

## 1. Ringkasan Perubahan Kunci (Layout & Color Only)

1. **Global Shell Lengkap:** Penambahan struktur *Sticky Navigation Bar*, *Final CTA Banner*, serta *Footer* di ujung halaman sebagai jangkar navigasi dan penutup.
2. **Sistem 4-Token Background Surface:** Rotasi warna latar yang tegas tanpa ada dua *section* berurutan yang memakai warna permukaan yang sama.
3. **Unified Featured Event Layout:** Menggabungkan poster acara dan kartu detail ke dalam satu kontainer kartu utuh (*Law of Proximity*), ditambah *layout fallback* untuk kondisi *live* dan *empty state*.
4. **Parallel Bento Grid Promosi:** Menghilangkan *dead space* 50% di sisi kanan dan menata seluruh kanal promosi secara paralel (3 kolom) agar langsung terbaca tanpa klik *tab*.
5. **Adaptive Venue Grid:** Menghapus *orphan card* (kartu ganjil terakhir otomatis membentang penuh di desktop/tablet) serta menata slot metadata secara seragam.
6. **Optimasi Scroll Depth Mobile:** Merampingkan 6 kartu fasilitas menjadi grid 2 kolom rapat (`grid-cols-2 gap-3`) pada layar ponsel.
7. **Alignment Konsisten pada FAQ:** Mengubah *layout* FAQ yang sebelumnya menyempit di tengah menjadi *2-column split* agar sejajar dengan sumbu *grid* kiri halaman.

## 2. Sistem Warna Background (4-Token Surface) & Grid Global

### 2.1 Token Warna Background & Kontras Permukaan

| Kategori | Nama Token | Kode Hex / Class | Fungsi & Aturan Penggunaan |
| :--- | :--- | :--- | :--- |
| **Surface 1** | `surface-base` | `#FAFAF8` | Latar utama terang (*Base Light*) untuk Hero, Fasilitas, dan Alur 4 Langkah |
| **Surface 2** | `surface-warm` | `#F2F1EC` | Latar netral hangat (*Subtle Warm*) agar kartu `#FFFFFF` terlihat terangkat alami |
| **Surface 3** | `surface-tint` | `#EAF6F6` | Latar aksen lembut (*Brand Soft Tint*) di dua *section* agar identitas *teal* konsisten |
| **Surface 4a** | `surface-deep` | `#0F4C54` | Jangkar visual gelap (*Brand Deep Anchor*) untuk Final CTA Banner |
| **Surface 4b** | `surface-footer` | `#093036` | Jangkar visual gelap untuk Footer |
| **Primary CTA** | `brand-teal` | `#0F766E` / hover `#115E59` | Warna tombol primer di atas permukaan `#FAFAF8` dan `#F2F1EC` |
| **High-Contrast CTA** | `brand-tintCta` | `#0D4F56` / hover `#083A40` | Warna tombol primer khusus di atas permukaan `#EAF6F6` agar tidak melebur |
| **Dark Surface Text** | `text-on-deep` | `#FFFFFF` & `#E2F1F1` (`white/85`) | Menjaga rasio kontras WCAG AA ($\ge 4.5:1$) di atas `#0F4C54` & `#093036` |
| **Borders** | `border-subtle` | `#E5E4DF` / `#E2E0D8` / `#D1E6E6` | Garis tepi halus untuk mempertegas batas kartu putih sesuai warna latar |

### 2.2 Peta Rotasi Background Antar-Section (Anti-Adjacent Duplicate)

| Urutan | Section | Token Surface | Kode Hex |
| :--- | :--- | :--- | :--- |
| 0 | Sticky Navbar | Base Light (90% + Blur) | `#FAFAF8/90` |
| 1 | Hero + Trust Bar | `surface-base` | `#FAFAF8` |
| 2 | Event Mendatang | `surface-warm` | `#F2F1EC` |
| 3 | Alasan Memilih Venue | `surface-tint` | `#EAF6F6` |
| 4 | Fasilitas & Perlengkapan | `surface-base` | `#FAFAF8` |
| 5 | Dukungan Promosi & Lead Sponsor | `surface-tint` | `#EAF6F6` |
| 6 | Pilihan Area Acara | `surface-warm` | `#F2F1EC` |
| 7 | Alur 4 Langkah | `surface-base` | `#FAFAF8` |
| 8 | FAQ (2-Column Split) | `surface-warm` | `#F2F1EC` |
| 9 | Final CTA Banner | `surface-deep` | `#0F4C54` |
| 10 | Footer | `surface-footer` | `#093036` |

### 2.3 Aturan Grid, Spacing & Tipografi

* **Font / Tipografi:** **Pertahankan 100% *font-family*, *font-weight*, dan *copywriting* existing.** Tidak ada penggantian jenis huruf.
* **Container Global:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` dengan sistem 12 kolom di desktop.
* **Section Vertical Padding:** `py-20 lg:py-24` (Hero menggunakan `pt-8 pb-16 lg:pt-12 lg:pb-24`).
* **Border Radius & Elevation:** Kartu utama `rounded-3xl`, kartu standar `rounded-2xl`, bayangan halus (`0 4px 20px -6px rgba(17, 24, 39, 0.05)`).

## 3. Spesifikasi Layout per Section

*(Catatan: Seluruh teks/label di dalam komponen tetap menggunakan copywriting existing dari website saat ini.)*

### 3.1 Sticky Navbar
* **Background:** `#FAFAF8/90` dengan `backdrop-blur-md` dan bayangan tipis saat halaman digulir.
* **Layout:** Tinggi `80px` (`h-20`), *flex justify-between*. Kiri untuk logo, tengah untuk *anchor links* desktop, kanan untuk tombol CTA utama dan *hamburger menu* pada layar `< md`.

### 3.2 Hero Section & Trust Bar (`#FAFAF8`)
* **Layout Utama:** 12-kolom (`lg:col-span-7` untuk blok teks & CTA di kiri, `lg:col-span-5` untuk kartu visual gedung di kanan).
* **Proporsi CTA:** Perbesar *padding* tombol primer (`py-3.5 px-6`) agar bobot visualnya seimbang dengan kartu gedung di kanan.
* **Trust Bar:** Kartu putih ber-border `#E5E4DF` dengan grid rapat `grid-cols-2 lg:grid-cols-4` tepat di bawah Hero agar metrik tidak terlalu renggang.

### 3.3 Event Mendatang (`#F2F1EC`)
* **Unified Featured Event Card:** Satu kontainer kartu putih penuh (12 kolom) yang menyatukan blok info + *countdown* + CTA di kiri (`lg:col-span-7`) dan poster acara di kanan (`lg:col-span-5`). Di mobile, poster naik ke urutan pertama (`order-1 lg:order-2`).
* **Event Switcher:** Grid 3 kolom (`grid-cols-1 md:grid-cols-3 gap-4`) di bawah kartu utama.
* **Layout Fallback States:** Siapkan struktur *layout* untuk 3 kondisi data: *Countdown Aktif*, *Sedang Berlangsung* (blok status menggantikan *countdown*), dan *Slot Kosong* (kontainer *dashed border* terpusat).

### 3.4 Alasan Memilih Venue (`#EAF6F6`)
* **Layout:** Header rata kiri + grid 3 kolom (`grid-cols-1 md:grid-cols-3 gap-6`).
* **Kontras:** Kartu putih memakai border `#D1E6E6`; jika ada tombol primer di *section* ini, gunakan `#0D4F56` agar kontras terhadap latar `#EAF6F6`.

### 3.5 Fasilitas & Perlengkapan (`#FAFAF8`)
* **Layout:** 6 kartu fasilitas dalam grid `grid-cols-2 gap-3` pada layar mobile (padding rapat `p-4` untuk menekan *scroll depth*), lalu melebar menjadi `lg:grid-cols-3 gap-5 p-6` pada desktop.

### 3.6 Dukungan Promosi & Lead Sponsor (`#EAF6F6`)
* **Layout:** Header + grid 3 kolom paralel (`grid-cols-1 lg:grid-cols-3 gap-5`) agar tidak ada lagi ruang kosong 50% di sisi kanan dan seluruh kanal promosi langsung terlihat tanpa klik *tab*.
* **Interaksi:** Detail spesifikasi teknis per kanal dibuka secara *inline* (*click-to-expand*) di dalam masing-masing kartu.

### 3.7 Pilihan Area Acara (`#F2F1EC`)
* **Filter Bar:** Baris tombol filter kategori rata kanan/sejajar judul pada desktop.
* **Adaptive 2-Column Grid:** Menggunakan `grid-cols-1 md:grid-cols-2 gap-6`. Jika jumlah kartu yang tampil ganjil (misal 5 kartu atau 3 kartu), kartu terakhir otomatis memakai `md:col-span-2 md:flex-row` agar membentang penuh horizontal tanpa menyisakan *orphan card*.
* **Struktur Kartu:** Rasio area visual seragam + baris 3 kotak metadata sejajar + area tombol aksi di bagian bawah kartu.

### 3.8 Alur 4 Langkah (`#FAFAF8`)
* **Layout:** Grid 4 kolom sejajar (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5`).
* **Konsistensi Visual:** Seluruh 4 langkah memakai gaya penomoran/ikon seragam (tidak dibedakan *active* vs pudar) dengan garis penghubung putus-putus horizontal (`border-dashed`) di belakang kartu pada desktop.

### 3.9 FAQ Section (`#F2F1EC`)
* **Layout:** *2-Column Split* di desktop (`lg:col-span-4` untuk blok judul di kiri, `lg:col-span-8` untuk tumpukan *accordion* di kanan) agar sejajar dengan sumbu *grid* kiri halaman.
* **Perilaku Default:** Item pertama terbuka secara otomatis; kartu *accordion* berwarna `#FFFFFF` dengan border `#E2E0D8` agar batas kartu terlihat tegas di atas `#F2F1EC`.

### 3.10 Final CTA Banner (`#0F4C54`) & Footer (`#093036`)
* **Final CTA Banner:** Kontainer *full-width* berlatar `#0F4C54`, teks `#FFFFFF` / `#E2F1F1`, tombol primer putih (`bg-white text-[#0F4C54]`) dan tombol sekunder ber-border `white/60`.
* **Footer:** Kontainer *full-width* berlatar `#093036` dengan grid 3 kolom di desktop (Profil, Alamat/Kontak, Navigasi) dan teks sekunder minimal `text-white/85`.

## 4. Ringkasan Adaptasi Responsive

| Breakpoint | Penyesuaian Layout Utama |
| :--- | :--- |
| **Mobile (`< 640px`)** | Navbar beralih ke *hamburger menu*; Hero & Featured Event bertumpuk vertikal (poster event di atas); Trust Bar & Fasilitas memakai `grid-cols-2`; Promosi, Area, dan FAQ 1 kolom penuh. |
| **Tablet (`768px – 1023px`)** | Trust Bar 2 kolom; Venue Grid 2 kolom dengan aturan *adaptive full-span* pada kartu ganjil terakhir; Alur 4 Langkah 2×2. |
| **Desktop (`≥ 1024px`)** | Kontainer 12 kolom aktif; Hero split 7:5; Event Card split 7:5; Promosi 3 kolom paralel; Fasilitas 3×2; Alur 4 Langkah sejajar dengan garis penghubung; FAQ split 4:8. |

## 5. Checklist Implementasi (Scope: Layout & Background Color Only)

* [ ] **Pertahankan Font, Copywriting & Form Existing:** Pastikan tidak ada perubahan *font-family*, penulisan ulang teks, maupun mekanisme formulir dari website asli.
* [ ] **Terapkan 4-Token Surface:** Pastikan rotasi `#FAFAF8` → `#F2F1EC` → `#EAF6F6` → `#0F4C54` / `#093036` tidak memiliki dua *section* berurutan dengan warna sama.
* [ ] **Cek Kontras Permukaan:** Gunakan `#0D4F56` untuk CTA di atas `#EAF6F6`, dan `#E2F1F1` / `white/85` untuk teks di atas `#0F4C54` & `#093036`.
* [ ] **Terapkan Layout Perbaikan:** Satukan kartu Event + poster, ubah Promosi menjadi 3 kolom paralel, aktifkan *adaptive grid* pada Area Acara, rapatkan Fasilitas ke 2 kolom di mobile, dan sejajarkan FAQ ke *2-column split*.