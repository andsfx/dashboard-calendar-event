-- ============================================================================
-- Migrasi: perluas indeks unik parsial tenant_event_surveys mencakup 'reviewed'
-- ----------------------------------------------------------------------------
-- Sebelumnya kedua indeks parsial (`idx_tes_event_tenant_unique` dan
-- `idx_tes_event_fingerprint_unique`) hanya memfilter `WHERE status = 'submitted'`.
-- Begitu baris ditinjau (`status = 'reviewed'`), baris tersebut keluar dari
-- cakupan indeks unik sehingga submit kedua atau race `/reopen` bisa membentuk
-- baris duplikat pada (event_id, tenant_user_id) atau (event_id, device_fingerprint).
--
-- Jalankan pra-cek duplikat dulu di VPS sebelum menerapkan migrasi:
--   SELECT event_id, tenant_user_id, count(*)
--     FROM tenant_event_surveys
--    WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NOT NULL
--    GROUP BY 1, 2 HAVING count(*) > 1;
--
--   SELECT event_id, device_fingerprint, count(*)
--     FROM tenant_event_surveys
--    WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NULL AND device_fingerprint != ''
--    GROUP BY 1, 2 HAVING count(*) > 1;
--
-- Terapkan (idempoten, sebelum deploy kode terkait):
--   docker compose exec -T postgres psql -U metmal -d metmal \
--     < server/migrations/2026-12-12-tenant-survey-unique-reviewed.sql
-- ============================================================================

BEGIN;

DO $$
DECLARE
  idx_def TEXT;
BEGIN
  SELECT indexdef INTO idx_def
    FROM pg_indexes
   WHERE schemaname = current_schema()
     AND tablename = 'tenant_event_surveys'
     AND indexname = 'idx_tes_event_tenant_unique';

  IF idx_def IS NULL OR position('reviewed' in idx_def) = 0 THEN
    DROP INDEX IF EXISTS idx_tes_event_tenant_unique;
    CREATE UNIQUE INDEX idx_tes_event_tenant_unique
      ON tenant_event_surveys (event_id, tenant_user_id)
      WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NOT NULL;
  END IF;

  SELECT indexdef INTO idx_def
    FROM pg_indexes
   WHERE schemaname = current_schema()
     AND tablename = 'tenant_event_surveys'
     AND indexname = 'idx_tes_event_fingerprint_unique';

  IF idx_def IS NULL OR position('reviewed' in idx_def) = 0 THEN
    DROP INDEX IF EXISTS idx_tes_event_fingerprint_unique;
    CREATE UNIQUE INDEX idx_tes_event_fingerprint_unique
      ON tenant_event_surveys (event_id, device_fingerprint)
      WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NULL AND device_fingerprint != '';
  END IF;
END $$;

COMMIT;
