-- Metadata ruang pada Foto Area Event.
--
-- Menambah dua kolom opsional ke `event_areas`:
--   * capacity   — jumlah orang yang sudah dipastikan admin (NULL = belum diisi)
--   * space_type — 'indoor' | 'outdoor' (NULL = belum ditentukan)
--
-- Tidak ada backfill: nilai lama dibiarkan NULL supaya halaman publik tidak
-- mengarang kapasitas/tipe ruang yang belum pernah dikurasi admin.
--
-- Idempoten — aman dijalankan ulang. Jalankan SEBELUM deploy API/SPA:
--   docker compose exec -T postgres psql -U metmal -d metmal \
--     < server/migrations/2026-12-03-event-area-metadata.sql

ALTER TABLE event_areas
  ADD COLUMN IF NOT EXISTS capacity INTEGER,
  ADD COLUMN IF NOT EXISTS space_type TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'event_areas_capacity_positive_check'
      AND conrelid = 'event_areas'::regclass
  ) THEN
    ALTER TABLE event_areas
      ADD CONSTRAINT event_areas_capacity_positive_check
      CHECK (capacity IS NULL OR capacity > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'event_areas_space_type_check'
      AND conrelid = 'event_areas'::regclass
  ) THEN
    ALTER TABLE event_areas
      ADD CONSTRAINT event_areas_space_type_check
      CHECK (space_type IS NULL OR space_type IN ('indoor', 'outdoor'));
  END IF;
END $$;
