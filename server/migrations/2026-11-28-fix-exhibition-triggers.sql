-- ============================================================================
-- Perbaikan trigger Pameran & Aktivasi (2026-11-28)
--
-- F-13: recalculate_exhibition_slot_status() hanya menghitung ulang NEW.slot_id.
--       Saat lead approved/scheduled dipindah ke slot lain (atau dilepas),
--       slot asal (OLD.slot_id) tidak dihitung ulang sehingga status "full"
--       macet permanen. Sekarang kedua slot dihitung ulang; DISTINCT mencegah
--       hitung ganda ketika slot tidak berpindah.
--
-- F-23: enforce_exhibition_activation_period() memakai cast langsung
--       `date_str::date`. events.date_str adalah TEXT (drift prod) sehingga
--       teks tanggal legacy non-ISO memicu 22007. Sekarang tanggal hanya
--       diparse bila berbentuk ISO YYYY-MM-DD; selain itu enforcement
--       dilewati (RETURN NEW) alih-alih melempar error.
--
-- Idempoten: CREATE OR REPLACE FUNCTION aman dijalankan berulang.
-- ============================================================================

-- ── 1. F-13: hitung ulang slot asal dan slot tujuan ────────────────────────
CREATE OR REPLACE FUNCTION recalculate_exhibition_slot_status()
RETURNS TRIGGER AS $$
DECLARE
  v_new_slot_id TEXT;
  v_old_slot_id TEXT;
  v_slot_id TEXT;
  v_capacity INTEGER;
  v_count INTEGER;
  v_manual_status TEXT;
  v_next_status TEXT;
BEGIN
  v_new_slot_id := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.slot_id END;
  v_old_slot_id := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.slot_id END;

  -- Slot tujuan (NEW) dan slot asal (OLD); DISTINCT menghindari hitung ganda
  -- ketika slot_id tidak berubah. ORDER BY membuat urutan kunci deterministik.
  FOR v_slot_id IN
    SELECT slot FROM (VALUES (v_new_slot_id), (v_old_slot_id)) AS v(slot)
    WHERE slot IS NOT NULL
    GROUP BY slot
    ORDER BY slot
  LOOP
    SELECT capacity, slot_status INTO v_capacity, v_manual_status
    FROM exhibition_slots WHERE id = v_slot_id
    FOR UPDATE;
    CONTINUE WHEN NOT FOUND OR v_manual_status = 'closed';

    SELECT COUNT(*)::int INTO v_count
    FROM exhibition_leads
    WHERE slot_id = v_slot_id AND status IN ('approved', 'scheduled');

    v_next_status := CASE
      WHEN v_count >= v_capacity THEN 'full'
      WHEN v_capacity > 1 AND (v_capacity - v_count) = 1 THEN 'limited'
      ELSE 'open'
    END;

    UPDATE exhibition_slots
    SET slot_status = v_next_status, updated_at = NOW()
    WHERE id = v_slot_id;
  END LOOP;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- ── 2. F-23: cast date_str hanya untuk teks ISO YYYY-MM-DD ─────────────────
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
        SELECT CASE WHEN e.date_str ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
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
      CASE WHEN date_str ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
           THEN to_date(date_str, 'YYYY-MM-DD') END,
      CASE WHEN date_str ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
           THEN COALESCE(date_end, to_date(date_str, 'YYYY-MM-DD')) END
    INTO v_ev_start, v_ev_end
    FROM events WHERE id = NEW.event_id;
  ELSIF TG_TABLE_NAME = 'events' THEN
    SELECT exhibition_id INTO v_exhibition_id FROM exhibition_activations WHERE event_id = NEW.id;
    IF NOT FOUND THEN
      RETURN NEW;
    END IF;
    SELECT date_start, date_end INTO v_ex_start, v_ex_end FROM exhibitions WHERE id = v_exhibition_id;
    v_ev_start := CASE WHEN NEW.date_str ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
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
