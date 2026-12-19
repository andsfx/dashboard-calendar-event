#!/usr/bin/env bash
# release.sh — deploy server/src dari repo ke /opt/metmal + restart api + healthcheck.
#
# Menggantikan penyalinan manual per-file (`scp`) ke /opt/metmal. Kontraknya:
#   1. WAJIB dijalankan dari checkout repo yang bersih pada commit yang disengaja.
#   2. Backup server/src lama dulu (timestamp), lalu rsync.
#   3. Restart container api, lalu poll /healthz sampai jawabannya sehat.
#   4. Bila healthcheck gagal -> rollback otomatis ke backup dan restart lagi.
#
# Pemakaian (di VPS, sebagai user yang bisa sudo docker):
#   deploy/vps/release.sh                 # dari HEAD checkout saat ini
#   deploy/vps/release.sh --dry-run       # lihat apa yang akan disalin, tanpa aksi
#   deploy/vps/release.sh --allow-dirty   # paksa walau working tree kotor (tidak disarankan)
#
# Prasyarat di VPS: repo checkout ada (mis. /home/ubuntu/dashboard-calendar-event),
# /opt/metmal berisi deploy/vps/docker-compose.yml dan .env produksi (TIDAK disentuh).
set -euo pipefail

TARGET=/opt/metmal
COMPOSE_DIR="$TARGET/deploy/vps"
BACKUP_ROOT="$TARGET/_backups"
HEALTH_URL=${HEALTH_URL:-http://127.0.0.1:8080/healthz}
MAX_WAIT=${MAX_WAIT:-60}   # detik menunggu /healthz
DRY_RUN=0
ALLOW_DIRTY=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --allow-dirty) ALLOW_DIRTY=1 ;;
    *) echo "Argumen tidak dikenal: $arg" >&2; exit 2 ;;
  esac
done

cd "$(dirname "$0")/../.."   # akar repo

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "Bukan git checkout. Jalankan skrip ini dari repo dashboard-calendar-event." >&2
  exit 1
fi
if [[ $ALLOW_DIRTY -eq 0 ]] && [[ -n "$(git status --porcelain -- server/src src public)" ]]; then
  echo "Working tree kotor (server/src, src, public). Commit/stash dulu, atau pakai --allow-dirty." >&2
  git status --short -- server/src src public >&2
  exit 1
fi

COMMIT="$(git rev-parse --short HEAD)"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
echo "Release dari $BRANCH @ $COMMIT"

# 1. Sanity: gambar target harus ada.
if [[ ! -d "$TARGET/server/src" ]] || [[ ! -f "$COMPOSE_DIR/docker-compose.yml" ]]; then
  echo "Struktur /opt/metmal tidak lengkap (server/src atau deploy/vps/docker-compose.yml tidak ada)." >&2
  exit 1
fi

ts="$(date +%Y%m%d_%H%M%S)"
backup_dir="$BACKUP_ROOT/server-src-$ts-$COMMIT"

if [[ $DRY_RUN -eq 1 ]]; then
  echo "[dry-run] rsync server/src -> $TARGET/server/src"
  rsync -rltn --delete --no-owner --no-group --omit-dir-times --no-perms \
    "$PWD/server/src/" "$TARGET/server/src/" | sed -n '1,40p'
  echo "[dry-run] backup akan ditulis ke $backup_dir"
  echo "[dry-run] restart api + healthcheck $HEALTH_URL"
  exit 0
fi

# 2. Backup sebelum menimpa.
mkdir -p "$BACKUP_ROOT"
cp -a "$TARGET/server/src" "$backup_dir"
echo "Backup: $backup_dir"

# 3. Salin kode. --delete supaya file yang sudah dihapus di repo ikut hilang;
#    --no-perms/--omit-dir-times karena banyak entri /opt/metmal milik root.
rsync -rlt --delete --no-owner --no-group --omit-dir-times --no-perms \
  "$PWD/server/src/" "$TARGET/server/src/"

# 4. Restart + tunggu health.
sudo docker compose -f "$COMPOSE_DIR/docker-compose.yml" restart api
ok=0
for ((i = 0; i < MAX_WAIT; i += 2)); do
  if curl -fsS --max-time 3 "$HEALTH_URL" | grep -q '"status":"ok"'; then ok=1; break; fi
  sleep 2
done

if [[ $ok -eq 1 ]]; then
  echo "$(date -Is) release OK: $COMMIT ($backup_dir)"
  exit 0
fi

# 5. Rollback otomatis.
echo "Healthcheck GAGAL setelah ${MAX_WAIT}s. Rollback ke $backup_dir" >&2
rsync -rlt --delete --no-owner --no-group --omit-dir-times --no-perms \
  "$backup_dir/" "$TARGET/server/src/"
sudo docker compose -f "$COMPOSE_DIR/docker-compose.yml" restart api
echo "Rollback selesai. Periksa: sudo docker compose -f $COMPOSE_DIR/docker-compose.yml logs --tail=80 api" >&2
exit 1
