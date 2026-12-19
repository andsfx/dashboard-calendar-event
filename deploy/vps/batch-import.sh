#!/usr/bin/env bash
# batch-import.sh — impor massal CSV ke Postgres dengan SOP single-writer.
#
# Aturan single-writer: hanya SATU proses yang boleh menulis ke database
# produksi pada satu waktu (import massal, migrasi, atau seed). Skrip ini
# menegakkannya lewat advisory lock transaksional Postgres, sehingga import
# kedua menunggu sampai import pertama selesai (commit/rollback melepas lock
# otomatis) alih-alih saling menimpa.
#
# Urutan yang dijalankan:
#   1. Validasi skema: setiap kolom tujuan harus ada di tabel target.
#   2. Backup pre-write (pg_dump) ke /opt/metmal/backups.
#   3. Impor di SATU transaksi: pg_advisory_xact_lock + tabel staging
#      (TEMP ... ON COMMIT DROP) + INSERT ... SELECT, lalu activity_logs.
#      Baris rusak membatalkan semuanya (all-or-nothing).
#   4. Google Sheets HANYA downstream mirror: dikirim setelah commit sukses
#      oleh proses terpisah (lihat "Mirror Sheets" di README-DEPLOY.md).
#
# Pemakaian:
#   deploy/vps/batch-import.sh --table tenants --file tenants.csv [opsi]
# Opsi:
#   --table NAMA      tabel target (wajib)
#   --file PATH       CSV ber-header (wajib, UTF-8, pemisah koma)
#   --columns a,b,c   kolom yang diisi (default: header CSV)
#   --actor EMAIL     aktor untuk activity_logs (default: $USER@host)
#   --dry-run         validasi + tampilkan skrip SQL, tanpa backup/menulis
#   --skip-backup     lewati pg_dump (untuk uji di database non-produksi)
#
# Prasyarat: stack produksi di /opt/metmal/deploy/vps bisa diakses user ini.
set -euo pipefail

COMPOSE_DIR=${COMPOSE_DIR:-/opt/metmal/deploy/vps}
BACKUP_DIR=${BACKUP_DIR:-/opt/metmal/backups}
DB_USER=${DB_USER:-metmal}
DB_NAME=${DB_NAME:-metmal}
# Konstanta aplikasi (lihat activity_logs.lock): jangan diubah selagi import berjalan.
LOCK_KEY=${LOCK_KEY:-72623859790382856}
TABLE=""; FILE=""; COLUMNS=""; ACTOR=""; DRY_RUN=0; SKIP_BACKUP=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --table) TABLE=${2:?}; shift 2 ;;
    --file) FILE=${2:?}; shift 2 ;;
    --columns) COLUMNS=${2:?}; shift 2 ;;
    --actor) ACTOR=${2:?}; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --skip-backup) SKIP_BACKUP=1; shift ;;
    *) echo "Argumen tidak dikenal: $1" >&2; exit 2 ;;
  esac
done

[[ -n "$TABLE" && -n "$FILE" ]] || { echo "Wajib: --table dan --file" >&2; exit 2; }
[[ -r "$FILE" ]] || { echo "File tidak bisa dibaca: $FILE" >&2; exit 1; }
# Nama tabel/kolom masuk ke SQL, jadi dibatasi ke identifier aman.
[[ "$TABLE" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "Nama tabel tidak valid: $TABLE" >&2; exit 2; }

ACTOR=${ACTOR:-"$USER@$(hostname)"}
psqlq() { docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres psql -v ON_ERROR_STOP=1 -qtA -U "$DB_USER" -d "$DB_NAME" "$@"; }

header="$(head -1 "$FILE" | tr -d '\r')"
IFS=',' read -r -a csv_cols <<< "$header"
for c in "${csv_cols[@]}"; do
  [[ "$c" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "Kolom CSV tidak valid: '$c'" >&2; exit 2; }
done
cols=${COLUMNS:-$header}
rows=$(( $(wc -l < "$FILE") - 1 ))
[[ $rows -ge 0 ]] || { echo "CSV kosong/tanpa header" >&2; exit 1; }
echo "Import $rows baris -> tabel $TABLE kolom: $cols"

# 1. Validasi skema: semua kolom tujuan harus ada di tabel target.
missing="$(psqlq -c "SELECT c FROM unnest(string_to_array('$cols', ',')) c
  WHERE c NOT IN (SELECT column_name FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='$TABLE');")"
[[ -z "$missing" ]] || { echo "Kolom tidak ada di tabel $TABLE: $missing" >&2; exit 1; }

# 3. Skrip SQL. CSV disalin ke container dulu (langkah di bawah) supaya \copy
#    membaca path yang sama.
CONTAINER_CSV="/tmp/batch-import-$(date +%Y%m%d_%H%M%S).csv"
{
  echo "BEGIN;"
  echo "SELECT pg_advisory_xact_lock($LOCK_KEY);"
  echo "CREATE TEMP TABLE _import_stage (LIKE public.\"$TABLE\") ON COMMIT DROP;"
  echo "\\copy _import_stage ($cols) FROM '$CONTAINER_CSV' WITH (FORMAT csv, HEADER true)"
  echo "INSERT INTO public.\"$TABLE\" ($cols) SELECT $cols FROM _import_stage;"
  echo "INSERT INTO activity_logs (user_email, action, resource_type, details)
        VALUES ('$ACTOR', 'batch_import', '$TABLE',
                jsonb_build_object('file', '$FILE', 'rows', $rows));"
  echo "COMMIT;"
} > /tmp/batch-import.sql

if [[ $DRY_RUN -eq 1 ]]; then
  echo "[dry-run] Skema SQL yang akan dijalankan:"
  sed -n '1,40p' /tmp/batch-import.sql
  exit 0
fi

# 2. Backup pre-write.
if [[ $SKIP_BACKUP -eq 0 ]]; then
  mkdir -p "$BACKUP_DIR"; chmod 700 "$BACKUP_DIR"
  out="$BACKUP_DIR/metmal_preimport_$(date +%Y%m%d_%H%M%S).sql.gz"
  docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres \
    pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges | gzip -9 > "$out.tmp.gz"
  gunzip -t "$out.tmp.gz"; mv "$out.tmp.gz" "$out"
  echo "Backup pre-write: $out"
fi

# CSV harus ada DI DALAM container untuk \copy.
docker compose -f "$COMPOSE_DIR/docker-compose.yml" cp "$FILE" "postgres:$CONTAINER_CSV"
trap 'docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres rm -f "$CONTAINER_CSV" >/dev/null 2>&1 || true' EXIT

docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres \
  psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" < /tmp/batch-import.sql
echo "$(date -Is) import OK: $rows baris ke $TABLE; mirror Sheets dikirim oleh proses downstream."
