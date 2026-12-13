#!/usr/bin/env bash
# backup.sh — pg_dump metmal harian → gzip, retensi 14 hari.
# Dipanggil cron di host VPS:
#   0 3 * * * /opt/metmal/deploy/vps/backup.sh >> /var/log/metmal-backup.log 2>&1
# Restore: gunzip -c <file>.sql.gz | docker compose exec -T postgres psql -U metmal -d metmal
set -euo pipefail
# Dump Postgres berisi hash bcrypt dan PII — batasi izin file hanya untuk root.
umask 077

BACKUP_DIR=/opt/metmal/backups
COMPOSE_DIR=/opt/metmal/deploy/vps
KEEP=14

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
ts="$(date +%Y%m%d_%H%M%S)"
out="$BACKUP_DIR/metmal_${ts}.sql.gz"
# pg_dump/gzip/validasi gagal di tengah jalan tidak boleh meninggalkan file parsial
# atau menggusur arsip sehat saat rotasi.
trap 'rm -f "$out.tmp.gz"' ERR

docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres \
  pg_dump -U metmal -d metmal --no-owner --no-privileges \
  | gzip -9 > "$out.tmp.gz"

# Validitas arsip WAJIB sebelum dipindahkan menjadi arsip final (gzip rusak → hapus tmp & gagal).
gunzip -t "$out.tmp.gz"
mv "$out.tmp.gz" "$out"
# Arsip sudah terverifikasi & final; kegagalan rotasi di bawah tak perlu menghapusnya.
trap - ERR

size=$(du -h "$out" | cut -f1)
echo "$(date -Is) backup OK: $out ($size)"

# Rotasi: sisakan $KEEP terbaru
ls -1t "$BACKUP_DIR"/metmal_*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
