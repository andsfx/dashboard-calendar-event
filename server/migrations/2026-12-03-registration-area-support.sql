-- Preferensi area dan kebutuhan dukungan pada pendaftaran komunitas.
-- Jalankan sebelum deploy API/SPA; aman dijalankan ulang.

ALTER TABLE community_registrations
  ADD COLUMN IF NOT EXISTS preferred_area_id TEXT,
  ADD COLUMN IF NOT EXISTS support_needs TEXT[] NOT NULL DEFAULT '{}';

UPDATE community_registrations
SET support_needs = '{}'
WHERE support_needs IS NULL;

ALTER TABLE community_registrations
  ALTER COLUMN support_needs SET DEFAULT '{}',
  ALTER COLUMN support_needs SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'community_registrations_preferred_area_id_fkey'
      AND conrelid = 'community_registrations'::regclass
  ) THEN
    ALTER TABLE community_registrations
      ADD CONSTRAINT community_registrations_preferred_area_id_fkey
      FOREIGN KEY (preferred_area_id) REFERENCES event_areas(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'community_registrations_support_needs_check'
      AND conrelid = 'community_registrations'::regclass
  ) THEN
    ALTER TABLE community_registrations
      ADD CONSTRAINT community_registrations_support_needs_check
      CHECK (
        cardinality(support_needs) <= 3
        AND array_position(support_needs, NULL) IS NULL
        AND COALESCE(array_ndims(support_needs), 1) = 1
        AND support_needs <@ ARRAY['promotion', 'tenant_collaboration', 'sponsor_connection']::TEXT[]
        AND cardinality(array_positions(support_needs, 'promotion')) <= 1
        AND cardinality(array_positions(support_needs, 'tenant_collaboration')) <= 1
        AND cardinality(array_positions(support_needs, 'sponsor_connection')) <= 1
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_community_registrations_preferred_area_id
  ON community_registrations (preferred_area_id);
