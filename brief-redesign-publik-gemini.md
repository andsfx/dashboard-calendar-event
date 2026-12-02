# Brief Redesign Halaman Publik — Metmal Community Space

> **Cara pakai:** upload file ini ke Gemini web, lalu kirim pesan: *"Jalankan instruksi di file yang kulampirkan ini, mulai dari bagian INSTRUKSI UTAMA."* Semua konteks yang mengikat ada di file ini — Gemini tidak perlu akses repo.

---

## INSTRUKSI UTAMA

Kamu adalah desainer UI/UX senior. Tugas: rancang ulang (redesign) **halaman publik** (frontend marketing & layanan) untuk "Metmal Community Space" — situs event Metropolitan Mall Bekasi, seluruh copy Bahasa Indonesia. Output-mu berupa **SPESIFIKASI DESAIN tertulis per layar** (layout, hierarki, komponen, state, token warna) — **bukan kode**. **Dashboard admin TIDAK TERMASUK LINGKUP** — jangan sentuh atau usulkan perubahan apa pun ke sana.

## KONTEKS PRODUK

- Audiens: pengunjung mall, komunitas, EO, tenant, sponsor. Situs = kampanye komunitas yang hangat dan hidup: "warm, active, community-centered" — hospitality mall + energi event + kepercayaan operasional. **Bukan generic SaaS.**
- Kata kunci visual: warm paper, tosca/pink Metmal, rounded cards, soft elevation, hierarki jelas, bukti event nyata, mobile-first, motion yang aksesibel.

## SISTEM WARNA (mengikat)

- **Tosca #00918E** — struktur, fokus, link, selected state, CTA. **CTA solid wajib #007A78** (AA 5.18:1). **#00918E DILARANG jadi background di belakang teks** — hanya dekoratif: ikon fill, dot, bar chart, garis timeline, gradient stop, border, wash transparan.
- **Pink #E24378** — sekunder saja. **Boleh:** badge/chip, penekanan teks maks 1 frasa, seri chart kedua (bersama tosca), border callout opsional, ikon aksen item non-primer. **Dilarang:** fill CTA utama, wash section full-width, error (error pakai rose), focus ring (selalu tosca), header login/admin.
- **Maksimal SATU sinyal pink per region viewport.** Kalau tosca sudah membawa aksi, skip pink.
- **Permukaan:** warm paper #F8F7F0, kartu #FDFCF6, ink #16211B.
- **Dark mode wajib didesain.** Anggap token netral flip otomatis antara tema — dalam spesifikasi, sebutkan **PERAN warna** (page / board / ink / ink-muted / rule / accent), bukan hex, untuk warna netral.
- **Error/required: rose** — light `#BE123C` (6.12:1 di atas kartu), bukan tosca/pink. Dark: rose-400.

## TIPOGRAFI & BENTUK

- Display: **Bricolage Grotesque**. Body: **Geist**.
- Hero H1: extra-bold, tight leading, skala mobile-aware.
- Section H2: bold, text-4xl → sm:text-5xl.
- **TANPA eyebrow di atas H2 landing** — H2 berdiri sendiri; label kategori dilebur ke heading bila perlu.
- Body: text-base, leading-7/8. Metadata/chips: text-sm. Teks yang harus dibaca minimal 12px; label kompak di samping nilai besar (pill kategori, tag status, label countdown) boleh 10–11px.
- **Radius:** kartu kampanye 2rem; kontrol form/produk 12px — **JANGAN radius kampanye di form**.
- **Shadow hangat** `rgba(22,33,27,…)` — bukan slate dingin.
- Layout: max-w-7xl untuk section lebar, max-w-5xl untuk konten padat/FAQ, padding mobile-first px-4 → sm:px-6, ritme vertikal py-16 → sm:py-24 → lg:py-32.

## KOMPONEN

- Semua kontrol memakai gaya **shadcn/ui**: button, input, select, textarea, label, dialog, badge, table, empty state, skeleton.
- Kartu pilihan berbentuk radio = **RadioGroup asli**, bukan div yang diklik.
- Ikon: lucide, ikon di dalam tombol ukuran 16px.

## NAVIGASI PUBLIK — STRUKTUR TERKUNCI, JANGAN MENGUBAH TUJUAN ATAU LABEL

- **Satu header bersama** untuk semua rute (kecuali survei anonim): bar 64px semua lebar, kontainer max-w-7xl konsisten antar halaman (**logo tidak boleh bergeser**), toggle tema, tombol "Menu" berlabel teks di bawah lg.
- **5 tujuan primer** (nav desktop): Jadwal Event (/events), Galeri (/gallery), Berita (/news), Kolaborasi (/kolaborasi), Tenant (/tenants).
- **Dropdown "Jelajahi"** (tujuan sekunder): Direktori komunitas (/community), Sponsor (/sponsor), Kolaborasi tenant (/kolaborasi-tenant), Booth dan voucher (/partisipasi-tenant), Ajukan event (/ajukan-event), Dokumentasi (/docs).
- **CTA header tunggal:** "Daftar event" → /daftar (disembunyikan di halaman pendaftaran).
- Rute turunan dipegang induknya dengan **tepat satu** penanda aktif: /events/:id → Jadwal Event, /gallery/:slug → Galeri, /news/:slug → Berita, /kolaborasi/:id → Kolaborasi. "/" ditangani logo, bukan link nav.
- Desain boleh menyegarkan **tampilan** header, tapi **JANGAN menambah, mengurangi, atau memindahkan tujuan** — struktur ini keputusan yang sudah dikunci.

## DAFTAR SURFACE (urut prioritas redesign)

1. **Landing "/"** — hero dua kolom (copy kiri, papan data komunitas realtime kanan; stack 1 kolom di bawah lg), section: agenda, keuntungan, sponsor, fasilitas, foto area event, cara daftar, FAQ, galeri, berita, kontak. **SATU intent konversi:** semua CTA "Daftar event" (hero, header, panel mobile, sticky bar mobile, footer — 5 tempat, 1 label) menuju /daftar. CTA sekunder hero = "Lihat Jadwal Event" ke section agenda. Satu pengecualian terdokumentasi: banner "Punya ide event?" tepat di atas form pendaftaran boleh menarget anchor #register. Sponsor adalah section sendiri tepat setelah keuntungan (keputusan 2026-11-29); `#areas` tetap sebelum cara daftar.
2. **Jadwal event** /events + detail /events/:id — filter, rail section, kartu event. Label status memakai kosakata: **Berlangsung / Mendatang / Selesai** (jangan "Live" atau "Segera Hadir").
3. **Galeri** /gallery + album /gallery/:slug.
4. **Berita** /news + artikel /news/:slug.
5. **Sponsor** /sponsor — landing sponsor dengan form lead.
6. **Tenant** /tenants — direktori tenant.
7. **Kolaborasi** /kolaborasi — landing kolaborasi + detail /kolaborasi/:id (/pameran/:id mengarah ke sini).
8. **Formulir tenant:** kolaborasi tenant /kolaborasi-tenant, partisipasi tenant /partisipasi-tenant (booth & voucher).
9. **Komunitas** /community — direktori komunitas + registrasi.
10. **Formulir:** pendaftaran event /daftar (form yang sama dengan section #register di landing), ajukan event /ajukan-event, dokumentasi /docs.
11. **Survei anonim** /survey/:eventId dan /tenant-survey(/:eventId) — **KHUSUS: sengaja TANPA header publik** agar responden tidak tergoda meninggalkan form. Pertahankan keputusan ini. /tenant-survey-results memakai chrome dashboard — **preservation-only, jangan dirancang**.
12. **Surat publik** /letter/:id, poster digital /digitalposter — halaman dokumen, minim chrome.

## URUTAN KERJA — berhenti di tiap checkpoint menunggu persetujuanku

1. Tampilkan daftar surface final dengan tujuan layar + aksi utama per halaman. **TUNGGU PERSETUJUAN.**
2. Usulkan nilai dial **ENERGY, RHYTHM, MOTION**, masing-masing satu baris alasan. Ingat: motion di situs publik = reveal saat scroll + hero entrance yang halus, bukan dekorasi terus-menerus. **TUNGGU PERSETUJUAN.**
3. Rancang header publik + pola section yang dipakai ulang (skala jarak, radius, ukuran heading, pola kartu). **TUNGGU PERSETUJUAN.**
4. Rancang surface per irisan, urut: Landing → Jadwal event → Galeri → Berita → Sponsor → Tenant → Kolaborasi → Formulir tenant → Komunitas → Formulir → Survei anonim → Dokumen. Satu irisan bisa ditinjau tanpa membuka irisan lain.

## ATURAN KERAS

- **Jangan karang** angka, tren, nama komunitas, atau aktivitas — placeholder data realistis, ditandai jelas sebagai contoh. Metrik komunitas: nol tampil sebagai **"0", BUKAN "0+"**.
- Setiap kontrol menunjuk aksi nyata; **tidak ada kontrol mati**.
- Kontras minimal **4,5:1** teks normal, **3:1** teks besar/ikon/teks di atas foto, di terang DAN gelap.
- Target sentuh minimal **44 px** di mobile.
- Fokus keyboard terlihat (ring tosca); nav, form, accordion, kartu pilihan semuanya bisa dioperasikan keyboard.
- Semua label, pesan error, status, CTA: **Bahasa Indonesia**. CTA pakai verba jelas — "Daftar Event", "Hubungi Kami", "Cara Daftar". Hindari "Contact Us", "Looking for Sponsor & Support", "Lihat Benefits", slang berlebihan di section formal. English hanya untuk istilah event yang sudah umum.
- Setiap layar data punya state: **berdata, memuat (skeleton), kosong, gagal memuat** (sebab + langkah lanjut).
- **Motion:** reveal saat scroll (fade + naik, stagger halus) dan hero entrance saja; hormati **prefers-reduced-motion** (end state langsung, tanpa tween); tanpa animasi kontinu besar di mobile; blur/glow dekoratif disembunyikan di layar kecil.
- Sticky CTA mobile tidak menabrak overlay: toast dan panel nav mobile harus tetap terjangkau.
- **Form:** label terlihat, error per field, aria-invalid saat salah, success state dengan langkah lanjut, tombol submit tidak di-disable kecuali sedang mengirim.
- Satu fokus per section; hierarki visual mengikuti keputusan utama section itu.
- Setiap keputusan visual utama diberi **alasan satu baris**.

## FORMAT OUTPUT PER IRISAN

- Tujuan layar + aksi utama.
- Deskripsi layout per breakpoint (**375 px dan 1280 px**) per state penting.
- Peta token/role warna per elemen utama.
- Komponen yang dipakai (istilah shadcn).
- Alasan satu baris untuk tiap keputusan visual utama.
- Pertanyaan terbuka yang menunggu keputusanku.

## MULAI

Baca seluruh file ini, lalu **langsung tampilkan hasil langkah 1** (daftar surface + tujuan + aksi utama) dan **berhenti menunggu persetujuanku**. Jangan mendesain apa pun sebelum disetujui.
