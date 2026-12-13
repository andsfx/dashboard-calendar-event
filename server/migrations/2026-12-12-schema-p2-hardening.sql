-- ============================================================================
-- Migrasi P2-5: Pengerasan Skema, Trigger updated_at, Indeks & FK (2026-12-12)
-- ----------------------------------------------------------------------------
-- Cakupan:
--   1. Trigger `update_updated_at()` untuk `news_articles`, `sponsor_leads`,
--      dan `exhibition_slots` (ketiganya sudah memiliki kolom `updated_at`).
--   2. Indeks unik email case-insensitive `idx_users_email_lower_unique` pada
--      `users (lower(email))` — dijaga pra-cek duplikat (`RAISE NOTICE`, tidak
--      crash di tengah skrip bila ada email beda kapitalisasi).
--   3. FK `events.organization_id`, `draft_events.organization_id`, dan
--      `users.created_by` diperbarui menjadi `ON DELETE SET NULL` (hanya bila
--      kolom terverifikasi nullable).
--   4. Tambah indeks parsial FK yang hilang (`idx_events_source_draft_id`,
--      `idx_exhibition_leads_synced_event_id`) dan hapus indeks duplikat hanya
--      bila katalog DB sudah memiliki indeks UNIQUE pengganti yang valid.
--   5. Perketat regex tanggal ISO di `enforce_exhibition_activation_period()`
--      dari `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` menjadi
--      `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$`.
--
-- Pra-cek duplikat email (jalankan read-only di VPS sebelum menerapkan migrasi):
--   SELECT lower(email) AS normalized_email, COUNT(*), array_agg(id) AS user_ids
--     FROM users
--    GROUP BY lower(email)
--   HAVING COUNT(*) > 1;
--
-- Terapkan (idempoten, sebelum deploy kode terkait):
--   docker compose exec -T postgres psql -U metmal -d metmal \
--     < server/migrations/2026-12-12-schema-p2-hardening.sql
-- ============================================================================

BEGIN;

-- ── 1. Trigger update_updated_at() yang tertinggal ──────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS news_articles_updated_at ON news_articles;
CREATE TRIGGER news_articles_updated_at BEFORE UPDATE ON news_articles FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS sponsor_leads_updated_at ON sponsor_leads;
CREATE TRIGGER sponsor_leads_updated_at BEFORE UPDATE ON sponsor_leads FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS exhibition_slots_updated_at ON exhibition_slots;
CREATE TRIGGER exhibition_slots_updated_at BEFORE UPDATE ON exhibition_slots FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── 2. Indeks unik email case-insensitive pada users (lower(email)) ─────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users GROUP BY lower(email) HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique ON users (lower(email));
  ELSE
    RAISE NOTICE 'Lewati pembuatan idx_users_email_lower_unique: ditemukan duplikat lower(email) di tabel users. Bersihkan duplikat terlebih dahulu lalu jalankan ulang migrasi.';
  END IF;
END $$;

-- ── 3. FK ON DELETE SET NULL (hanya jika kolom nullable) ────────────────────
DO $$
DECLARE
  v_con RECORD;
BEGIN
  -- 3a. events.organization_id -> community_registrations(id) ON DELETE SET NULL
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'events'
       AND column_name = 'organization_id'
       AND is_nullable = 'YES'
  ) THEN
    FOR v_con IN
      SELECT c.conname, c.confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'events'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'organization_id'
    LOOP
      IF v_con.confdeltype <> 'n' THEN
        EXECUTE format('ALTER TABLE events DROP CONSTRAINT %I', v_con.conname);
      END IF;
    END LOOP;

    IF NOT EXISTS (
      SELECT 1
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'events'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'organization_id'
         AND c.confdeltype = 'n'
    ) THEN
      ALTER TABLE events
        ADD CONSTRAINT events_organization_id_fkey
        FOREIGN KEY (organization_id) REFERENCES community_registrations(id) ON DELETE SET NULL;
    END IF;
  END IF;

  -- 3b. draft_events.organization_id -> community_registrations(id) ON DELETE SET NULL
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'draft_events'
       AND column_name = 'organization_id'
       AND is_nullable = 'YES'
  ) THEN
    FOR v_con IN
      SELECT c.conname, c.confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'draft_events'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'organization_id'
    LOOP
      IF v_con.confdeltype <> 'n' THEN
        EXECUTE format('ALTER TABLE draft_events DROP CONSTRAINT %I', v_con.conname);
      END IF;
    END LOOP;

    IF NOT EXISTS (
      SELECT 1
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'draft_events'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'organization_id'
         AND c.confdeltype = 'n'
    ) THEN
      ALTER TABLE draft_events
        ADD CONSTRAINT draft_events_organization_id_fkey
        FOREIGN KEY (organization_id) REFERENCES community_registrations(id) ON DELETE SET NULL;
    END IF;
  END IF;

  -- 3c. users.created_by -> users(id) ON DELETE SET NULL
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'users'
       AND column_name = 'created_by'
       AND is_nullable = 'YES'
  ) THEN
    FOR v_con IN
      SELECT c.conname, c.confdeltype
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'users'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'created_by'
    LOOP
      IF v_con.confdeltype <> 'n' THEN
        EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', v_con.conname);
      END IF;
    END LOOP;

    IF NOT EXISTS (
      SELECT 1
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
       WHERE c.conrelid = 'users'::regclass
         AND c.contype = 'f'
         AND array_length(c.conkey, 1) = 1
         AND a.attname = 'created_by'
         AND c.confdeltype = 'n'
    ) THEN
      ALTER TABLE users
        ADD CONSTRAINT users_created_by_fkey
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
  END IF;
END $$;

-- ── 4. Indeks parsial FK yang hilang & pembersihan indeks duplikat ─────────────
CREATE INDEX IF NOT EXISTS idx_events_source_draft_id ON events (source_draft_id) WHERE source_draft_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exhibition_leads_synced_event_id ON exhibition_leads (synced_event_id) WHERE synced_event_id IS NOT NULL;

-- Hapus indeks legacy hanya bila constraint/index UNIQUE pengganti yang valid
-- sudah ada. Ini mencegah migrasi lama menghapus satu-satunya proteksi slug.
DO $$
DECLARE
  target RECORD;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('news_articles', 'slug', 'idx_news_articles_slug'),
      ('photo_albums', 'slug', 'idx_photo_albums_slug'),
      ('event_proposals', 'event_id', 'idx_event_proposals_event_id'),
      ('exhibitions', 'slug', 'uq_exhibitions_slug')
    ) AS targets(table_name, column_name, legacy_index_name)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_class legacy_class
      JOIN pg_index legacy_index ON legacy_index.indexrelid = legacy_class.oid
      LEFT JOIN pg_constraint legacy_constraint
        ON legacy_constraint.conindid = legacy_class.oid
       AND legacy_constraint.conrelid = legacy_index.indrelid
      WHERE legacy_class.oid = to_regclass(format('public.%I', target.legacy_index_name))
        AND legacy_index.indrelid = to_regclass(format('public.%I', target.table_name))
        AND legacy_constraint.oid IS NULL
        AND EXISTS (
          SELECT 1
          FROM pg_index replacement_index
          JOIN pg_attribute replacement_attribute
            ON replacement_attribute.attrelid = replacement_index.indrelid
           AND replacement_attribute.attnum = replacement_index.indkey[0]
          WHERE replacement_index.indrelid = legacy_index.indrelid
            AND replacement_index.indexrelid <> legacy_index.indexrelid
            AND replacement_index.indisunique
            AND replacement_index.indisvalid
            AND replacement_index.indisready
            AND replacement_index.indpred IS NULL
            AND replacement_index.indnkeyatts = 1
            AND replacement_attribute.attname = target.column_name
        )
    ) THEN
      EXECUTE format('DROP INDEX IF EXISTS public.%I', target.legacy_index_name);
    END IF;
  END LOOP;
END $$;

-- ── 5. Perketat regex tanggal ISO di enforce_exhibition_activation_period() ─
CREATE OR REPLACE FUNCTION enforce_exhibition_activation_period()
RETURNS TRIGGER AS $$
DECLARE
  v_exhibition_id TEXT;
  v_ex_start DATE;
  v_ex_end DATE;
  v_ev_start DATE;
  v_ev_end DATE;
BEGIN
  IF TG_TABLE_NAME = 'exhibitions' THEN
    IF EXISTS (
      SELECT 1
      FROM exhibition_activations ea
      JOIN events e ON e.id = ea.event_id
      CROSS JOIN LATERAL (
        SELECT CASE WHEN e.date_str ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
                    THEN to_date(e.date_str, 'YYYY-MM-DD') END AS ev_start
      ) d
      WHERE ea.exhibition_id = NEW.id
        AND d.ev_start IS NOT NULL
        AND (d.ev_start < NEW.date_start
          OR COALESCE(e.date_end, d.ev_start) > NEW.date_end)
    ) THEN
      RAISE EXCEPTION 'Periode baru membuat event aktivasi berada di luar pameran. Lepas atau ubah jadwal aktivasi terlebih dahulu.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'exhibition_activations' THEN
    v_exhibition_id := NEW.exhibition_id;
    SELECT date_start, date_end INTO v_ex_start, v_ex_end FROM exhibitions WHERE id = NEW.exhibition_id;
    SELECT
      CASE WHEN date_str ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
           THEN to_date(date_str, 'YYYY-MM-DD') END,
      CASE WHEN date_str ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
           THEN COALESCE(date_end, to_date(date_str, 'YYYY-MM-DD')) END
    INTO v_ev_start, v_ev_end
    FROM events WHERE id = NEW.event_id;
  ELSIF TG_TABLE_NAME = 'events' THEN
    SELECT exhibition_id INTO v_exhibition_id FROM exhibition_activations WHERE event_id = NEW.id;
    IF NOT FOUND THEN
      RETURN NEW;
    END IF;
    SELECT date_start, date_end INTO v_ex_start, v_ex_end FROM exhibitions WHERE id = v_exhibition_id;
    v_ev_start := CASE WHEN NEW.date_str ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
                       THEN to_date(NEW.date_str, 'YYYY-MM-DD') END;
    v_ev_end := COALESCE(NEW.date_end, v_ev_start);
  ELSE
    RETURN NEW;
  END IF;

  -- date_str legacy non-ISO: parsing menghasilkan NULL, enforcement dilewati
  -- agar tidak melempar 22007 dari cast tanggal.
  IF v_ex_start IS NULL OR v_ev_start IS NULL THEN
    RETURN NEW;
  END IF;
  IF v_ev_start < v_ex_start OR v_ev_end > v_ex_end THEN
    RAISE EXCEPTION 'Tanggal event berada di luar periode pameran' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMIT;
