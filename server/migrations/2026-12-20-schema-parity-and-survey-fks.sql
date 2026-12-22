-- ─────────────────────────────────────────────────────────────────────────────
-- Paritas schema.sql untuk DB yang di-upgrade lewat jalur migrasi + FK tabel
-- survey ke `events`.
--
-- Latar (audit 2026-12-20): beberapa objek hanya pernah masuk lewat
-- `schema.sql` (dipakai untuk DB baru), tanpa file migrasi:
--   - idx_event_areas_name         (commit 00019b7)
--   - trigger event_areas_updated_at (commit 00019b7)
--   - blok pameran exhibitions/exhibition_leads/exhibition_activations
--     beserta trigger periode (commit 48f308a)
-- DB hasil upgrade karenanya bisa kehilangan indeks/trigger itu. Di produksi
-- saat ini objek tersebut SUDAH ada (dicek read-only 2026-12-20), jadi semua
-- pernyataan di bawah idempoten dan no-op di sana.
--
-- FK survey → events: penghapusan event sekarang membersihkan keempat tabel
-- survey lewat CASCADE (survey_responses, survey_config, tenant_survey_config,
-- tenant_event_surveys). Sebelum memasang FK, baris yatim dibersihkan dulu;
-- bila ada data yatim di produksi, hapus dulu setelah diekspor.
--
-- Jalankan SEBELUM deploy kode terkait:
--   docker compose exec -T postgres psql -U metmal -d metmal < server/migrations/2026-12-20-schema-parity-and-survey-fks.sql
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── 1. Event areas: indeks unik nama + trigger updated_at ──────────────────
-- Fungsi bersama dibuat ulang di sini (idempoten) agar migrasi ini tidak
-- bergantung pada urutan dijalankan relatif ke migrasi lain.
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Bila ada area bernama sama, indeks unik gagal dengan jelas (bukan dilewati
-- diam-diam) supaya admin bisa menggabungkannya dulu.
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_areas_name ON event_areas (lower(trim(name)));

DROP TRIGGER IF EXISTS event_areas_updated_at ON event_areas;
CREATE TRIGGER event_areas_updated_at BEFORE UPDATE ON event_areas
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ── 2. Pameran: trigger periode aktivasi ───────────────────────────────────
-- Tabel/fungsi pameran sudah ada di produksi; ini hanya memastikan trigger
-- penjaga periode terpasang di DB yang di-upgrade. Fungsi dibuat ulang dari
-- definisi schema.sql terbaru (server/schema.sql).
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

  -- date_str legacy non-ISO: parsing menghasilkan NULL, enforcement dilewati.
  IF v_ex_start IS NULL OR v_ev_start IS NULL THEN
    RETURN NEW;
  END IF;
  IF v_ev_start < v_ex_start OR v_ev_end > v_ex_end THEN
    RAISE EXCEPTION 'Tanggal event berada di luar periode pameran' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Guard to_regclass: pada DB hasil upgrade dari baseline pra-48f308a tabel
-- pameran bisa belum ada (tabelnya dulu hanya dibuat lewat schema.sql), dan
-- DROP TRIGGER ... ON exhibitions akan gagal "relation does not exist".
DO $$
BEGIN
  IF to_regclass('public.events') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_events_activation_period ON events;
    CREATE TRIGGER trg_events_activation_period
      BEFORE UPDATE ON events
      FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();
  END IF;

  IF to_regclass('public.exhibitions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_exhibitions_period_guard ON exhibitions;
    CREATE TRIGGER trg_exhibitions_period_guard
      BEFORE UPDATE ON exhibitions
      FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();
  END IF;

  IF to_regclass('public.exhibition_activations') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_exhibition_activations_period ON exhibition_activations;
    CREATE TRIGGER trg_exhibition_activations_period
      BEFORE INSERT OR UPDATE ON exhibition_activations
      FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();
  END IF;
END;
$$;

-- ── 3. FK survey → events (CASCADE) ────────────────────────────────────────
-- Bersihkan baris yatim lebih dulu. DO $$ ... $$ dipakai agar pesan jelas bila
-- ada data yatim yang perlu diekspor admin sebelum dipasang.
DO $$
DECLARE
  v_orphans INTEGER;
BEGIN
  SELECT
    (SELECT count(*) FROM survey_responses r WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.id = r.event_id))
  + (SELECT count(*) FROM survey_config c WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.id = c.event_id))
  + (SELECT count(*) FROM tenant_survey_config c WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.id = c.event_id))
  + (SELECT count(*) FROM tenant_event_surveys s WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.id = s.event_id))
  INTO v_orphans;
  IF v_orphans > 0 THEN
    RAISE EXCEPTION 'Ada % baris survey tanpa event induk. Ekspor/bersihkan dulu, lalu jalankan ulang migrasi ini.', v_orphans;
  END IF;
END;
$$;

ALTER TABLE survey_responses
  DROP CONSTRAINT IF EXISTS survey_responses_event_id_fkey,
  ADD CONSTRAINT survey_responses_event_id_fkey
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;

ALTER TABLE survey_config
  DROP CONSTRAINT IF EXISTS survey_config_event_id_fkey,
  ADD CONSTRAINT survey_config_event_id_fkey
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;

ALTER TABLE tenant_survey_config
  DROP CONSTRAINT IF EXISTS tenant_survey_config_event_id_fkey,
  ADD CONSTRAINT tenant_survey_config_event_id_fkey
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;

ALTER TABLE tenant_event_surveys
  DROP CONSTRAINT IF EXISTS tenant_event_surveys_event_id_fkey,
  ADD CONSTRAINT tenant_event_surveys_event_id_fkey
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;

COMMIT;
