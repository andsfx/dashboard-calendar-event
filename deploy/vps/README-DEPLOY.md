# Schedule Event V2 — Deploy VPS (Opsi B: lepas Supabase → Postgres mandiri)

Dokumen operasional singkat. Prasyarat: repo ini di VPS (Linux, Docker Engine +
Compose plugin), domain sudah menunjuk ke IP VPS.

**Status 2026-09-19:** live di `metmal.metmalcommunityspace.web.id` (SPA di Vercel
`www.metmalcommunityspace.web.id`). Supabase project INACTIVE, dibiarkan
auto-delete; VPS = source of truth.

## Arsitektur (aktual)

```
Cloudflare ──> Caddy host (:80/:443, ACME HTTP-01) ──> nginx container
              (bind 127.0.0.1:8080) ──> api (node:20-alpine, :3001) ──> postgres:16
```

- **TLS + ingress dipegang Caddy di host**, bukan nginx container. nginx HANYA
  bind `127.0.0.1:8080` (lihat komentar di `docker-compose.yml`) — jangan
  kembalikan ke `80:80`/`443:443` tanpa memindahkan TLS (konflik bind).
- Media **tetap di Cloudflare R2** — backend hanya membuat URL presign (S3 SDK),
  tidak ada volume media di VPS.
- `api` = bind-mount repo (read-only) + `node_modules` volume; `npm ci
  --omit=dev` otomatis saat boot pertama. Bila nanti ada `Dockerfile` khusus,
  ganti service `api` ke `build: .`.
- Cookie `sb-access-token`/`sb-refresh-token` diteruskan nginx → api apa adanya.

## 10 Langkah

### 1. VPS target (terkunci)
`vm-2-245-ubuntu` (100.69.24.32) via Tailscale, SSH root OK. Ubuntu 24.04,
Docker 29 + Compose v2, Node 22, nginx 1.24. **Shared box**: venue-prod-app:3000,
caddy, 4x cloudflared, hindsight-api:8888 sudah jalan; RAM available ~1.0Gi,
disk 20G free. **Port 80/443 DIPEGANG Caddy host** (ACME + ingress) → compose
nginx HANYA bind `127.0.0.1:8080`; blok Caddy di host mem-proxy ke situ. Postgres
NATIVE sudah LISTEN 127.0.0.1:5432 (jangan bentrok — compose TIDAK map port host).
VPS kedua `tencent-sg-kw2d` (100.93.220.0) tidak terjangkau SSH — abaikan.

### 2. Docker (sudah ada — lewati bila versi cocok)
Docker 29 + Compose v2.38 sudah terpasang di target. Bila VPS lain:
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # re-login setelah ini
```

### 3. Siapkan repo + konfigurasi
```bash
git clone <url-repo> schedule-event-v2 && cd schedule-event-v2
cd deploy/vps
cp .env.example .env
nano .env        # isi DATABASE_URL, JWT_SECRET, R2_* (lihat komentar di file)
```

> **Produksi wajib** (SPA Vercel cross-site → API domain lain):
> `COOKIE_SAMESITE=none` (cookie harus dikirim lintas situs; tanpa ini login
> gagal senyap), `CORS_ORIGIN` (whitelist origin; origin lain → 403), dan
> `COOKIE_DOMAIN` hanya bila cookie perlu lintas-subdomain.
> `JWT_SECRET` + `POSTGRES_PASSWORD` dari `openssl rand -hex 32`.
>
> **Kenapa SameSite=None, bukan Lax:** `www.metmalcommunityspace.web.id`
> (Vercel) dan `metmal.metmalcommunityspace.web.id` (API VPS) adalah dua
> **site** berbeda. `Lax` tidak mengirim cookie pada fetch/XHR lintas situs →
> login sukses tetapi semua request berikutnya 401. `None` hanya sah bersama
> `Secure` (otomatis true di produksi). Nilai `COOKIE_SAMESITE` yang tidak
> dikenal **jatuh ke `lax`** (`normalizeSameSite`, `server/src/auth.js`) —
> salah ketik tidak pernah diteruskan mentah ke browser. Pakai `lax` hanya
> untuk stack satu origin (nginx mem-proxy `/api/v1`).
>
> **Guard mutasi:** selain CORS, server memverifikasi `Origin` (atau `Referer`
> bila Origin tidak ada) untuk POST/PUT/PATCH/DELETE dan membalas **403** bila
> originnya di luar allowlist (`mutationOriginGuard`). Request tanpa keduanya
> (curl, healthcheck, cron) tetap lolos.
>
> `CORS_ORIGIN` = daftar dipisah koma; entri ber-`*` adalah pola beranchor
> (`server/src/lib/corsOrigin.js`). **Setiap origin yang dipakai SPA harus
> terdaftar** — kalau tidak, browser menolak responsnya (403) dan gejalanya di
> UI: "Gagal memuat data event. Periksa koneksi, lalu coba lagi." plus dashboard
> tak bisa login. Isi produksi (2026-10-16) — hanya origin https sungguhan,
> tanpa `localhost`/`127.0.0.1`:
> `https://www.metmalcommunityspace.web.id,https://metmalcommunityspace.web.id,https://metmal-community-*-andy-safiis-projects.vercel.app`.
> Origin dev (`http://localhost:5173` dst.) hanya untuk stack lokal, jangan
> pernah dimasukkan ke produksi. Dua jebakan yang sudah memakan korban:
> `localhost` ≠ `127.0.0.1`, dan Vite memindahkan port (5174, 5175, …) saat
> 5173 terpakai. Pola deployment
> **wajib** memuat slug tim (`-andy-safiis-projects`) — pola selebar
> `https://*.vercel.app` membuka API ke project milik akun lain.

> **Opsional — narasi AI panel Insight Cerdas** (`AI_BASE_URL`, `AI_API_KEY`,
> `AI_MODEL`; lihat komentar di `.env.example`). Bila ketiganya kosong, panel
> tetap jalan dari insight deterministik dan blok "Ringkasan AI" tidak tampil —
> tidak ada yang rusak. Endpoint harus OpenAI-compatible
> (`POST {base}/chat/completions`). `AI_MODEL` **wajib** diisi id model yang
> benar-benar ada di gateway Anda — tanpa default, karena model yang salah akan
> mematikan fitur diam-diam. Ketiga var harus ikut didaftarkan di
> `docker-compose.yml` (`environment:` api) supaya diteruskan ke container.

> **Opsional — sync Instagram modul Halaman Landing** (`APIFY_API_TOKEN`,
> token dari https://console.apify.com/account/integrations). Tanpa ini tombol
> "Sync & Cache Instagram Posts" membalas 500 `APIFY_API_TOKEN belum
> dikonfigurasi`. Sama seperti var AI: **harus terdaftar di `environment:`
> service `api`** pada `docker-compose.yml` — menaruhnya hanya di `.env` tidak
> cukup, karena compose tidak meneruskan env host secara otomatis. Setelah
> menambah/mengubah nilai: `docker compose up -d --force-recreate api`
> (restart biasa tidak memuat ulang env).

### 4. Build frontend (dist/)
```bash
cd ../..
npm ci
npm run build   # menghasilkan dist/ yang di-mount nginx
```
> `VITE_API_URL` di-inline Vite saat build. **Produksi:** SPA dibangun di Vercel
> dengan `VITE_API_URL=https://metmal.metmalcommunityspace.web.id` (set di env Vercel).
> **Satu origin** (SPA + API di host yang sama, mis. stack ini tanpa Vercel)
> atau lokal: biarkan KOSONG — reverse proxy sudah meneruskan `/api/v1`.
> Jangan sertakan suffix `/api/v1`; `rest.ts` menambahkannya sendiri.
>
> ⚠️ **Vercel menandai env Production sebagai *sensitive* secara default.** Nilai
> var sensitive TIDAK dikembalikan `vercel env pull` (muncul sebagai `""`), jadi
> `VITE_API_URL=""` hasil pull **bukan** bukti env kosong. Agar bisa diaudit,
> set ulang dengan `--no-sensitive`:
> `vercel env add VITE_API_URL production --value https://metmal.metmalcommunityspace.web.id --force --no-sensitive`.
> Kalau benar-benar kosong, SPA menembak same-origin `/api/v1` → Vercel balas
> 404 dan seluruh app rusak. Verifikasi: grep bundle live harus memuat
> `metmal.metmalcommunityspace.web.id".replace(/\/+$/,"")+"/api/v1"`.
>
> **Env Vercel berlaku per-environment** — `VITE_API_URL` untuk **Preview**
> didaftarkan terpisah. Bila hanya Production yang terisi, build preview
> memanggang `API_V1_BASE = '/api/v1'`; SPA menembak
> `<preview>.vercel.app/api/v1/*` yang tidak di-rewrite (`vercel.json`
> mengecualikan `api`) → 404 di semua panggilan, jadwal gagal, dashboard tak
> bisa login. Set dan pastikan:
> `vercel env add VITE_API_URL preview --value https://metmal.metmalcommunityspace.web.id --force --no-sensitive`
> → `vercel env ls` harus memuat var di **Production dan Preview**.

> 🚨 **JANGAN `scp` hasil `npm run build` lokal ke `dist/` VPS bila SPA juga
> dilayani Vercel.** `vercel.json` me-rewrite `www/events/:id` ke VPS, dan shell
> yang dikembalikan VPS (`readShellHtml()` membaca `dist/index.html`)
> mereferensikan `/assets/*` **relatif** → browser memuatnya dari **www
> (Vercel)**, bukan dari VPS. Hash build lokal dan hash build Vercel **tidak
> selalu sama** untuk sumber yang sama (beda environment/minifier), sehingga
> hash milik VPS tidak ada di Vercel → **halaman detail blank** (404 aset).
> Insiden 2026-10-01: `index-DxquOWQF.js` (lokal) vs `index-VPVS5j21.js` (Vercel).
>
> Isi `dist/` VPS dari **artifact deployment Vercel yang sebenarnya**, bukan dari
> build lokal. Pakai skrip yang sudah ada (idempoten, memverifikasi seluruh
> asset graph sebelum menulis, dan mem-backup `dist/` lama lebih dulu):
>
> ```bash
> # unduh + verifikasi ke .deploy/dist-sync (dry run; exit != 0 bila ada aset hilang)
> node deploy/vps/sync-dist-from-live.mjs
> # kirim & tulis in-place di VPS (jangan ganti inode direktori — nginx menahan mount lama)
> node deploy/vps/sync-dist-from-live.mjs --apply --ssh root@100.69.24.32 --remote-dist /opt/metmal/dist
> ```
>
> Cara paling aman: biarkan Git auto-deploy Vercel selesai lebih dulu, baru
> sinkronkan VPS dari `www` yang sudah live. (Commit yang hanya menyentuh
> komentar/dokumen tidak mengubah hash — terser membuang komentar — jadi jangan
> heran bila hash tetap sama; verifikasi lewat output skrip, bukan asumsi.)
>
> **Perangkap cache (terbukti 2026-10-03).** Skrip mengambil `${BASE}/index.html`,
> sedangkan `vercel.json` memberi header cache pada HTML (`s-maxage` +
> `stale-while-revalidate`) dan itu cache key yang **berbeda** dari `/`. Beberapa
> saat setelah deploy, `/index.html` masih bisa menyajikan HTML **build
> sebelumnya** — skrip tetap melaporkan "semua referensi terunduh (200) dan
> konsisten" (aset lama memang masih ada di Vercel) lalu menulis dist **lama** ke
> VPS tanpa error. Jadi: poll sampai hash berubah sebelum menyinkronkan —
> `curl -s https://www.metmalcommunityspace.web.id/index.html | grep -o 'assets/index-[A-Za-z0-9_-]*\.js'`
> — dan selalu cek baris `entry bundle :` di keluaran skrip cocok dengan hash
> build Vercel terbaru.

### 5. Jalankan stack
```bash
cd deploy/vps
docker compose up -d          # pertama kali: postgres → api (npm ci) → nginx
docker compose ps             # semua healthy/running
```

### 6. Seed database — ✅ SUDAH DIJALANKAN (2026-09-08, 811 baris; parity 20/20 terverifikasi 2026-09-10)
Langkah ini **hanya riwayat** — jangan dijalankan lagi kecuali membangun VPS baru
dari nol. Skripnya idempoten (`ON CONFLICT DO NOTHING`), jadi aman diulang bila
memang perlu, tapi `scripts/migrate/dump-prod.mjs` butuh PAT Supabase yang sudah
dihapus (lihat banner di file itu).

```bash
docker compose exec -T postgres psql -U metmal -d metmal -c "select 1"  # cek hidup
docker compose exec -e DATABASE_URL="postgres://metmal:PASSWORD@postgres:5432/metmal" \
  api node scripts/migrate/seed-vps.mjs --apply
```
Verifikasi cepat: `curl -s localhost/api/v1/events | head`.

### 6b. Akun admin — ✅ SUDAH DIJALANKAN (2026-09-08: 4 akun berfungsi login)
Riwayat langkah (ulangi hanya untuk akun baru / reset password). **Password
selalu lewat env, JANGAN argv** — argv bocor ke shell history + `ps`:
```bash
# Superadmin baru (arg ke-2 = password lama, kosongkan; password dari env):
ADMIN_PASSWORD='Ganti-Password-Kuat-Min-8' docker compose exec -e ADMIN_PASSWORD \
  api node server/scripts/create-admin.mjs admin@domain.com '' 'Admin Utama'
# Reset password akun legacy (role tetap; password lama diganti):
ADMIN_PASSWORD='Password-Baru-Kuat' docker compose exec -e ADMIN_PASSWORD \
  api node server/scripts/create-admin.mjs andotherstori@gmail.com '' --reset
```
Uji login (harus 200 + cookie `sb-access-token`):
```bash
curl -s -X POST https://metmal.metmalcommunityspace.web.id/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@domain.com","password":"Ganti-Password-Kuat-Min-8"}' | head -c 200
```
Cek cepat publik/OG:
```bash
curl -I https://metmal.metmalcommunityspace.web.id/                      # 200 index.html
curl -s https://metmal.metmalcommunityspace.web.id/api/v1/events | head -c 200  # JSON {success,data}
curl -s https://metmal.metmalcommunityspace.web.id/events/<id> | grep -o 'og:title[^>]*'
```
(nginx container hanya bind `127.0.0.1:8080` — dari host pakai
`curl -I http://127.0.0.1:8080/`, dari luar lewat Caddy/domain.)

### 8. TLS — sudah ditangani Caddy host (bukan certbot)
Caddy di host memegang :80/:443 dengan **ACME HTTP-01** (tls-alpn-01 gagal di
belakang Cloudflare → error 525, karena itu HTTP-01). Sertifikat dipegang Caddy;
tidak ada certbot, tidak ada blok `listen 443 ssl` di `nginx.conf`.

Kalau perlu mengubah domain/upstream, edit Caddyfile host lalu:
```bash
sudo systemctl reload caddy
```
Blok `location` certbot di `nginx.conf` sudah tidak dipakai (dipertahankan hanya
untuk referensi historis).

### 9. Perpanjangan sertifikat
Otomatis oleh Caddy (renewal ACME bawaan) — tidak ada cron certbot.

### 10. Verifikasi final
```bash
curl -I https://metmal.metmalcommunityspace.web.id/          # 200, HSTS + cache header
curl -s https://metmal.metmalcommunityspace.web.id/api/v1/events | head -c 200   # {success,data}
curl -s https://metmal.metmalcommunityspace.web.id/events/<id> | grep -o 'og:title[^>]*'
docker compose ps                                    # postgres + api healthy
```
Catatan: `/healthz` TIDAK diproxy nginx (jatuh ke SPA fallback → HTML 200).
Healthcheck nyata: healthcheck container (`/api/v1/events`) atau
`docker inspect --format '{{.State.Health.Status}}' metmal-api`.

## Estimasi RAM (target: shared box ~1.0Gi available)

| Komponen | Perkiraan |
|---|---|
| postgres:16-alpine | ~300–500 MB |
| api (node:20-alpine) | ~150–250 MB |
| nginx | < 50 MB |
| **Total idle** | **~0.6–0.8 GB** |

Target VM-2-245 memiliki sisa ~1.0Gi — stack ini muat, tetapi TIDAK ada ruang
untuk beban tambahan. Pantau dengan `docker stats`, dan jangan tambah service
berat di box ini.

## Operasional sehari-hari

```bash
docker compose logs -f api          # log backend
docker compose restart api          # restart backend
docker compose down                 # stop (volume pgdata TETAP tersimpan)
docker compose up -d                # start lagi
docker compose down -v              # ⚠️ HAPUS volume pgdata — data hilang!
```

## Deploy rilis (release.sh) — pengganti scp manual

`/opt/metmal` dulu diperbarui dengan menyalin file satuan via `scp`, sehingga isinya bisa
menyimpang diam-diam dari repo. Sekarang deploy memakai `deploy/vps/release.sh`, dijalankan
dari checkout repo yang bersih di VPS:

```bash
cd /home/ubuntu/dashboard-calendar-event && git fetch && git checkout <commit rilis>
./deploy/vps/release.sh --dry-run   # lihat file yang akan berubah, tanpa aksi
./deploy/vps/release.sh             # backup -> rsync -> restart api -> healthcheck -> rollback otomatis bila gagal
```

Kontraknya: working tree harus bersih (kecuali `--allow-dirty`), `server/src` lama dibackup
ke `/opt/metmal/_backups/server-src-<ts>-<commit>`, lalu `metmal-api` di-restart dan
`/healthz` dipoll sampai `status: ok`. Bila healthcheck gagal, backup dipulihkan dan api
di-restart lagi. `deploy/vps/.env` dan `docker-compose.yml` tidak pernah disentuh.

Frontend (`dist/`) tetap disinkronkan dari artifact Vercel live dengan
`node deploy/vps/sync-dist-from-live.mjs` (lihat alasan hash-identik di header skrip itu).

## SOP single-writer Postgres (batch import & migrasi)

Hanya SATU proses yang boleh menulis ke database produksi pada satu waktu. Untuk impor
massal CSV pakai `deploy/vps/batch-import.sh`:

```bash
./deploy/vps/batch-import.sh --table tenants --file tenants.csv --dry-run  # validasi kolom + tampilkan SQL
./deploy/vps/batch-import.sh --table tenants --file tenants.csv            # backup pre-write -> import transaksional
```

Yang dijalankan skrip: validasi kolom terhadap `information_schema`, `pg_dump` pre-write ke
`/opt/metmal/backups`, lalu satu transaksi berisi `pg_advisory_xact_lock` (mengunci penulis
lain), staging `TEMP ... ON COMMIT DROP`, `INSERT ... SELECT`, dan baris `activity_logs`.
Baris rusak = seluruh import rollback. **Google Sheets adalah mirror downstream**, bukan
sumber kebenaran: kirim data ke Sheets hanya setelah skrip sukses, dan jangan pernah
menjadikan Sheets input langsung ke sql (selalu lewat CSV tervalidasi ini).

Larangan selama import/migrasi: jangan menjalankan admin dashboard yang menulis ke tabel yang
sama, jangan `docker compose down -v`, dan jangan memulai import kedua sebelum yang pertama
selesai (lock akan menahannya, tapi lebih jelas tidak antre).

## Sweep orphan R2 `tenant-proposals/` (cron)

Lampiran pengajuan tenant disimpan di R2 `tenant-proposals/` dan dirujuk
`tenant_event_proposals.proposal_file_url`. Unggahan yang tidak jadi disubmit
(presign → PUT → batal) atau file yang ditinggal saat pengajuan dihapus tidak
punya referensi DB dan menumpuk. `server/scripts/r2-orphan-sweep.mjs` menyapu
prefix itu: objek dianggap **orphan** bila key-nya tidak direferensikan DB **dan**
`lastModified` lebih tua dari 24 jam (batas umur melindungi submit yang sedang
berjalan).

```bash
# dari /opt/metmal (dry-run = bawaan: daftar objek + total byte, tidak menghapus)
docker compose -f deploy/vps/docker-compose.yml exec -T api \
  node server/scripts/r2-orphan-sweep.mjs

# baru menghapus (keputusan operator setelah membaca hasil dry-run)
docker compose -f deploy/vps/docker-compose.yml exec -T api \
  node server/scripts/r2-orphan-sweep.mjs --apply
```

Env yang dibutuhkan: `DATABASE_URL` + `R2_*` (`R2_PUBLIC_URL` wajib — tanpa itu
referensi DB tidak bisa dipetakan ke key dan skrip berhenti). Semuanya sudah
ada di container `api`.

Pagar bawaan:

- Tanpa flag = dry-run. Flag tak dikenal (mis. `--aply`) **ditolak** (exit 2),
  bukan diabaikan.
- `--apply` dibatalkan (exit 1) bila bucket berisi objek tetapi DB tidak
  mereferensikan satu pun lampiran — tanda `DATABASE_URL` salah instance.
- Objek tanpa `lastModified` valid dipertahankan.

Contoh crontab host (dry-run mingguan dulu; `--apply` hanya setelah beberapa
kali laporan bersih):

```cron
# Sweep orphan R2 tenant-proposals/ — laporan mingguan, Minggu 03:30
30 3 * * 0 cd /opt/metmal && docker compose -f deploy/vps/docker-compose.yml exec -T api \
  node server/scripts/r2-orphan-sweep.mjs >> /var/log/metmal-r2-sweep.log 2>&1

# Setelah hasil dry-run dipercaya, ganti baris di atas dengan --apply:
# 30 3 * * 0 cd /opt/metmal && docker compose -f deploy/vps/docker-compose.yml exec -T api \
#   node server/scripts/r2-orphan-sweep.mjs --apply >> /var/log/metmal-r2-sweep.log 2>&1
```

Log ditulis ke `/var/log/metmal-r2-sweep.log` (cron tidak memutar log sendiri);
tambahkan entri logrotate bila volume log mulai besar. Setiap baris orphan
dicetak dengan ukuran dan umurnya, diikuti total byte, sehingga penyimpanan
yang dibebaskan terlihat di log.

## Troubleshooting singkat

| Gejala | Cek |
|---|---|
| api crash saat boot | `docker compose logs api` — `DATABASE_URL`/`JWT_SECRET` wajib terisi |
| 503 dari api | postgres belum healthy; seed belum jalan; `docker compose ps` |
| 404 semua route SPA | `dist/` belum di-build (langkah 4) atau mount `../../dist` salah |
| 429 login padahal wajar | limit **backend** `enforceRateLimit` — 20 percobaan/15 mnt per IP (`server/src/routes/auth.js`); nginx sengaja TIDAK rate-limit agar 429 JSON Indonesia tetap konsisten |
| Media rusak/404 | cek `R2_*` di `.env` + status bucket `metmal-gallery` (Cloudflare) |

## Keamanan singkat

- `POSTGRES_PASSWORD`/`JWT_SECRET` kuat & unik (`openssl rand -hex 32`).
- Port publik hanya 80/443; postgres container TIDAK di-map ke host — akses via
  `docker compose exec` saja (Postgres native host di 127.0.0.1:5432 milik box,
  tidak tersentuh).
- Update image rutin: `docker compose pull && docker compose up -d`.
- Backup DB: `deploy/vps/backup.sh` (pg_dump gzip, rotasi 14, `gunzip -t` validasi)
  lewat cron host 03:00 → `/opt/metmal/backups`. Restore:
  `gunzip -c <file> | docker compose exec -T postgres psql -U metmal -d metmal`.
  Volume `pgdata` bukan replikasi — backup tetap wajib.
  Cron menjalankan skrip ini langsung. Setelah checkout atau penyalinan, periksa
  `test -x /opt/metmal/deploy/vps/backup.sh`. Jika gagal, jalankan
  `chmod +x /opt/metmal/deploy/vps/backup.sh` di VPS. Untuk menyimpan mode
  `100755` di Git dari Windows, jalankan `git update-index --chmod=+x deploy/vps/backup.sh`
  dari akar repositori sebelum commit.
