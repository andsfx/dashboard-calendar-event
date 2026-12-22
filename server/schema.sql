-- ============================================================================
-- VPS Postgres Schema — Opsi B (Supabase dilepas, backend Express/Postgres VPS)
-- Metropolitan Mall Bekasi
-- ----------------------------------------------------------------------------
-- SUMBER KOLOM: dump aktual prod (information_schema + pg_constraint + pg_indexes
-- via Management API, 2026-09-08) — BUKAN asumsi dari migrate/*.sql lama.
--
-- Aturan:
--   * events.date_str = TEXT (drift prod; migrate lama memakai DATE).
--   * events.id = TEXT (campuran 189 'evt_...' + 61 UUID polos di prod).
--   * users: TIDAK ada auth.users di VPS — tabel users mandiri (uuid PK),
--     password_hash TEXT baru utk bcrypt compare (login Opsi B).
--   * FK ke auth.users dihilangkan (auth.users tidak ada di VPS); FK penerima
--     diganti ke public.users(id).
--   * Tanpa RLS / realtime publication (bukan Supabase) — akses via API layer.
--   * Tanpa enum business_category_enum — dipakai tenant_event_surveys
--     persis seperti prod (USER-DEFINED enum 'business_category_enum').
--
-- Tabel "deferred" (ada di prod tapi TIDAK direferensi kode):
--   batches, batch_slots, join_requests, venue_feedback, admin_credentials,
--   admin_settings — lihat komentar di akhir file. Tidak dimigrasi.
-- ============================================================================

-- ============================================================================
-- 0. ENUM
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'business_category_enum') THEN
    CREATE TYPE business_category_enum AS ENUM ('fnb', 'retail', 'jasa', 'other');
  END IF;
END $$;

-- ============================================================================
-- 1. EVENT AREAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS event_areas (
  id TEXT PRIMARY KEY DEFAULT ('era_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  cover_photo_url TEXT DEFAULT '',
  sort_order INT DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  capacity INTEGER CONSTRAINT event_areas_capacity_positive_check
    CHECK (capacity IS NULL OR capacity > 0),
  space_type TEXT CONSTRAINT event_areas_space_type_check
    CHECK (space_type IS NULL OR space_type IN ('indoor', 'outdoor')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_areas_sort ON event_areas (sort_order);

-- Canonical master lokasi — unique name (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS idx_event_areas_name ON event_areas (lower(trim(name)));

-- Normalize existing area record (canonical name per user decision)
UPDATE event_areas SET name = 'Panggung Funworld Lt. 3' WHERE lower(trim(name)) = 'panggung lt. 3';

-- Seed canonical area (idempotent — skip bila nama sudah ada)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('Panggung Funworld Lt. 3', 0),
      ('Panggung Lt. Dasar', 1),
      ('Musholla Lt. 3', 2),
      ('Atrium 2 Lt. Dasar', 3),
      ('Foodventure Lt. 2', 4),
      ('Parkir Timur', 5),
      ('Gedung Parkir Mobil P7', 6),
      ('Keliling Mall', 7)
    ) AS t(name, sort_order)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM event_areas WHERE lower(trim(name)) = lower(trim(rec.name))) THEN
      INSERT INTO event_areas (name, sort_order, is_active) VALUES (rec.name, rec.sort_order, true);
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 2. COMMUNITY REGISTRATIONS (target FK events.organization_id)
-- ============================================================================

CREATE TABLE IF NOT EXISTS community_registrations (
  id TEXT PRIMARY KEY DEFAULT ('crg_' || replace(gen_random_uuid()::text, '-', '')),
  community_name TEXT NOT NULL,
  community_type TEXT NOT NULL,
  pic TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  instagram TEXT DEFAULT '',
  description TEXT DEFAULT '',
  preferred_date TEXT DEFAULT '',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'approved', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  admin_note TEXT DEFAULT '',
  organization_type TEXT DEFAULT 'komunitas',
  type_specific_data JSONB DEFAULT '{}',
  organization_name TEXT,
  proposal_file_url TEXT DEFAULT '',
  proposal_file_name TEXT DEFAULT '',
  proposal_file_size INTEGER DEFAULT 0,
  preferred_area_id TEXT CONSTRAINT community_registrations_preferred_area_id_fkey
    REFERENCES event_areas(id) ON DELETE SET NULL,
  support_needs TEXT[] NOT NULL DEFAULT '{}' CONSTRAINT community_registrations_support_needs_check
    CHECK (
      cardinality(support_needs) <= 3
      AND array_position(support_needs, NULL) IS NULL
      AND COALESCE(array_ndims(support_needs), 1) = 1
      AND support_needs <@ ARRAY['promotion', 'tenant_collaboration', 'sponsor_connection']::TEXT[]
      AND cardinality(array_positions(support_needs, 'promotion')) <= 1
      AND cardinality(array_positions(support_needs, 'tenant_collaboration')) <= 1
      AND cardinality(array_positions(support_needs, 'sponsor_connection')) <= 1
    )
);

-- CHECK constraint organization_type: 8-value canonical + legacy (prod aktual)
ALTER TABLE community_registrations
  DROP CONSTRAINT IF EXISTS chk_organization_type;
ALTER TABLE community_registrations
  ADD CONSTRAINT chk_organization_type CHECK (
    organization_type IS NULL OR organization_type IN (
      'community', 'school', 'company', 'eo', 'campus', 'government', 'ngo', 'other',
      'komunitas', 'umkm', 'organisasi', 'lainnya'
    )
  );

-- Length constraints (prod aktual)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_community_name_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_community_name_length
      CHECK (length(trim(community_name)) >= 3 AND length(trim(community_name)) <= 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_organization_name_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_organization_name_length
      CHECK (organization_name IS NULL OR (length(trim(organization_name)) >= 3 AND length(trim(organization_name)) <= 200));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_pic_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_pic_length
      CHECK (length(trim(pic)) >= 3 AND length(trim(pic)) <= 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_phone_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_phone_length
      CHECK (length(phone) >= 10 AND length(phone) <= 15);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_email_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_email_length
      CHECK (email = '' OR length(email) <= 255);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_instagram_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_instagram_length
      CHECK (instagram = '' OR length(instagram) <= 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_description_length' AND conrelid = 'community_registrations'::regclass) THEN
    ALTER TABLE community_registrations ADD CONSTRAINT chk_description_length
      CHECK (description = '' OR length(description) <= 2000);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_registrations_org_type ON community_registrations (organization_type);
CREATE INDEX IF NOT EXISTS idx_registrations_org_name ON community_registrations (organization_name);
-- UNIQUE: handler POST /registrations membalas 409 pada 23505 untuk dedupe
-- (migrasi 2026-12-20-registrations-dedupe-unique.sql untuk DB yang sudah ada).
-- Kunci = (email lowercase, nomor telepon kanonik 62…, tanggal acara) supaya
-- organisasi yang sama tetap bisa mengajukan acara di tanggal berbeda.
CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_email_phone
  ON community_registrations (
    lower(trim(email)),
    (CASE
      WHEN regexp_replace(trim(phone), '[^0-9]', '', 'g') LIKE '0%'
        THEN '62' || substr(regexp_replace(trim(phone), '[^0-9]', '', 'g'), 2)
      ELSE regexp_replace(trim(phone), '[^0-9]', '', 'g')
    END),
    trim(preferred_date)
  )
  WHERE lower(trim(email)) <> '' AND trim(phone) <> '' AND trim(preferred_date) <> '';
CREATE INDEX IF NOT EXISTS idx_community_registrations_created_at ON community_registrations (created_at);
CREATE INDEX IF NOT EXISTS idx_community_registrations_status ON community_registrations (status);
CREATE INDEX IF NOT EXISTS idx_community_registrations_preferred_area_id
  ON community_registrations (preferred_area_id);

-- ============================================================================
-- 3. EVENTS (33 kolom prod; date_str TEXT)
-- ============================================================================

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),  -- prod: campuran evt_... + UUID polos; default prod = gen_random_uuid()
  sheet_row INTEGER,
  row_index INTEGER DEFAULT 0,
  tanggal TEXT NOT NULL,
  date_str TEXT NOT NULL,                          -- prod drift: TEXT (migrate lama DATE)
  day TEXT,
  jam TEXT,
  acara TEXT NOT NULL,
  lokasi TEXT NOT NULL,
  eo TEXT,
  keterangan TEXT,
  month TEXT,
  -- Fresh-DB: constraint inline aman karena tabel yang baru dibuat belum punya baris.
  -- DB yang sudah ada upgrading lewat migrations/2026-10-04-normalize-event-status.sql
  -- (backfill → constraint), bukan lewat CREATE TABLE IF NOT EXISTS di sini.
  status TEXT DEFAULT 'published' CONSTRAINT chk_events_status_lifecycle
    CHECK (status IN ('draft', 'published')),  -- HANYA flag lifecycle. Nilai temporal (upcoming/ongoing/past) TIDAK disimpan — diturunkan dari date_str/date_end (ADR 002).
  category TEXT DEFAULT 'Umum',
  priority TEXT DEFAULT 'medium',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  date_end DATE,
  pic TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  categories TEXT[] DEFAULT '{}',
  event_model TEXT DEFAULT '',
  event_nominal TEXT DEFAULT '',
  event_model_notes TEXT DEFAULT '',
  source_draft_id TEXT DEFAULT '',
  is_multi_day BOOLEAN DEFAULT false,
  day_time_slots JSONB,
  event_type TEXT DEFAULT 'single',
  recurrence_group_id TEXT DEFAULT '',
  is_recurring BOOLEAN DEFAULT false,
  poster_url TEXT,
  organization_id TEXT REFERENCES community_registrations(id) ON DELETE SET NULL,
  area_id TEXT REFERENCES event_areas(id) ON DELETE SET NULL
);


-- CATATAN: constraint `chk_events_status_lifecycle` TIDAK dipasang di sini.
-- `CREATE TABLE IF NOT EXISTS` tidak menyentuh tabel yang sudah ada, tapi
-- `ADD CONSTRAINT` berikut akan tetap dievaluasi — dan gagal pada DB yang
-- masih punya baris legacy ('upcoming'/'past'/'ongoing'). Satu-satunya jalur
-- yang aman adalah migrasi terurut: normalisasi data dulu, baru pasang
-- constraint (server/migrations/2026-10-04-normalize-event-status.sql).

CREATE INDEX IF NOT EXISTS idx_events_date_str ON events (date_str);
-- Indeks status lama (idx_events_status) di-drop: tak ada lagi filter temporal.
CREATE INDEX IF NOT EXISTS idx_events_draft ON events (id) WHERE status = 'draft';
CREATE INDEX IF NOT EXISTS idx_events_category ON events (category);
CREATE INDEX IF NOT EXISTS idx_events_event_type ON events (event_type);
CREATE INDEX IF NOT EXISTS idx_events_priority ON events (priority);
CREATE INDEX IF NOT EXISTS idx_events_date_end ON events (date_end) WHERE date_end IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_recurrence_group ON events (recurrence_group_id) WHERE recurrence_group_id != '';
CREATE INDEX IF NOT EXISTS idx_events_organization_id ON events (organization_id);
CREATE INDEX IF NOT EXISTS idx_events_source_draft_id ON events (source_draft_id) WHERE source_draft_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_events_area_date ON events (area_id, date_str) WHERE area_id IS NOT NULL;

-- ============================================================================
-- 4. DRAFT EVENTS (prod: date_str DATE; 33 kolom)
-- ============================================================================

CREATE TABLE IF NOT EXISTS draft_events (
  id TEXT PRIMARY KEY DEFAULT ('drf_' || replace(gen_random_uuid()::text, '-', '')),
  date_str DATE NOT NULL,
  date_end DATE,
  day TEXT NOT NULL DEFAULT '',
  tanggal TEXT NOT NULL DEFAULT '',
  jam TEXT DEFAULT '',
  acara TEXT NOT NULL,
  lokasi TEXT DEFAULT '',
  area_id TEXT REFERENCES event_areas(id) ON DELETE SET NULL,
  eo TEXT DEFAULT '',
  pic TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  keterangan TEXT DEFAULT '',
  internal_note TEXT DEFAULT '',
  month TEXT NOT NULL DEFAULT '',
  category TEXT DEFAULT 'Umum',
  categories TEXT[] DEFAULT '{}',
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  event_model TEXT DEFAULT '' CHECK (event_model IN ('', 'free', 'bayar', 'support')),
  event_nominal TEXT DEFAULT '',
  event_model_notes TEXT DEFAULT '',
  progress TEXT DEFAULT 'draft' CHECK (progress IN ('draft', 'confirm', 'cancel')),
  published BOOLEAN DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  is_multi_day BOOLEAN DEFAULT FALSE,
  day_time_slots JSONB,
  event_type TEXT DEFAULT 'single' CHECK (event_type IN ('single', 'multi_day', 'recurring')),
  recurrence_group_id TEXT DEFAULT '',
  is_recurring BOOLEAN DEFAULT FALSE,
  -- Asal Draft bila dibuat dari pendaftaran komunitas. Disalin ke
  -- events.organization_id oleh publishDraft (migrasi 2026-11-21).
  organization_id TEXT REFERENCES community_registrations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_draft_events_date_str ON draft_events (date_str);
CREATE INDEX IF NOT EXISTS idx_draft_events_organization_id
  ON draft_events (organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_draft_events_progress ON draft_events (progress);
CREATE INDEX IF NOT EXISTS idx_draft_events_deleted ON draft_events (deleted);
CREATE INDEX IF NOT EXISTS idx_draft_events_published ON draft_events (published);
CREATE INDEX IF NOT EXISTS idx_draft_events_category ON draft_events (category);
CREATE INDEX IF NOT EXISTS idx_draft_events_area_date ON draft_events (area_id, date_str) WHERE area_id IS NOT NULL;

-- ============================================================================
-- 5. USERS (tanpa auth.users; password_hash baru utk bcrypt)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('superadmin', 'admin', 'demo', 'viewer', 'eo_tenant', 'tenant_relation')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  password_hash TEXT,                              -- bcrypt; NULL utk user legacy sampai di-seed
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  -- Versi token: dinaikkan saat logout / reset password untuk mencabut SEMUA
  -- access+refresh token yang sudah beredar (stolen token tak lagi sah).
  -- Access & refresh JWT membawa claim `ver`; `authenticate` membandingkannya
  -- dengan kolom ini di kedua jalur (access fast-path dan refresh-rotation).
  token_version INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  eo_organization TEXT DEFAULT '',
  assigned_events TEXT[] DEFAULT '{}',
  avatar_url TEXT DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users (is_active);
CREATE INDEX IF NOT EXISTS idx_users_eo_org ON users (eo_organization) WHERE eo_organization != '';

-- Sesi refresh token: setiap refresh JWT membawa jti + fam (family_id).
-- Rotasi menandai rotated_at; reuse jti lama di luar grace window mencabut
-- seluruh family (revoked_at) + menaikkan users.token_version.
CREATE TABLE IF NOT EXISTS refresh_sessions (
  jti TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_family ON refresh_sessions (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user ON refresh_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user_active
  ON refresh_sessions (user_id) WHERE revoked_at IS NULL;

-- ============================================================================
-- 6. ANNUAL THEMES
-- ============================================================================

CREATE TABLE IF NOT EXISTS annual_themes (
  id TEXT PRIMARY KEY DEFAULT ('thm_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  date_start DATE NOT NULL,
  date_end DATE NOT NULL,
  color TEXT DEFAULT '#6366f1',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 7. HOLIDAYS (prod tanpa CHECK type)
-- ============================================================================

CREATE TABLE IF NOT EXISTS holidays (
  id TEXT PRIMARY KEY DEFAULT ('hdy_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  date_str DATE,
  tanggal TEXT DEFAULT '',
  day TEXT DEFAULT '',
  month TEXT DEFAULT '',
  description TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_holidays_date_str ON holidays (date_str);

-- ============================================================================
-- 8. NEWS ARTICLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS news_articles (
  id TEXT PRIMARY KEY DEFAULT ('news_' || replace(gen_random_uuid()::text, '-', '')),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  excerpt TEXT DEFAULT '',
  content TEXT DEFAULT '',
  cover_image_url TEXT DEFAULT '',
  author TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- slug sudah memiliki indeks unik bawaan dari `slug TEXT UNIQUE NOT NULL`
CREATE INDEX IF NOT EXISTS idx_news_articles_published ON news_articles (published_at DESC);

-- ============================================================================
-- 9. PHOTO ALBUMS
-- ============================================================================

CREATE TABLE IF NOT EXISTS photo_albums (
  id TEXT PRIMARY KEY DEFAULT ('alb_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT DEFAULT '',
  event_date TEXT DEFAULT '',
  cover_photo_url TEXT DEFAULT '',
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  event_id TEXT DEFAULT '',
  lokasi TEXT DEFAULT '',
  theme_id TEXT DEFAULT ''
);

-- slug sudah memiliki indeks unik bawaan dari `slug TEXT UNIQUE NOT NULL`
CREATE INDEX IF NOT EXISTS idx_photo_albums_sort ON photo_albums (sort_order);
CREATE INDEX IF NOT EXISTS idx_photo_albums_event ON photo_albums (event_id) WHERE event_id != '';
CREATE INDEX IF NOT EXISTS idx_photo_albums_theme ON photo_albums (theme_id) WHERE theme_id != '';
-- (prod juga punya dup idx_photo_albums_sort_order — sengaja tidak direplikasi)

-- ============================================================================
-- 10. EVENT PHOTOS (tanpa FK — prod: plain text album_id/event_id)
-- ============================================================================

CREATE TABLE IF NOT EXISTS event_photos (
  id TEXT PRIMARY KEY DEFAULT ('eph_' || replace(gen_random_uuid()::text, '-', '')),
  url TEXT NOT NULL,
  caption TEXT NOT NULL,
  event_date TEXT DEFAULT '',
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  album_id TEXT,
  event_id TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_event_photos_sort ON event_photos (sort_order);
CREATE INDEX IF NOT EXISTS idx_event_photos_album ON event_photos (album_id);
CREATE INDEX IF NOT EXISTS idx_event_photos_event_id ON event_photos (event_id) WHERE event_id != '';
CREATE INDEX IF NOT EXISTS idx_event_photos_created_at ON event_photos (created_at);

-- ============================================================================
-- 11. AREA PHOTOS
-- ============================================================================

CREATE TABLE IF NOT EXISTS area_photos (
  id TEXT PRIMARY KEY DEFAULT ('aph_' || replace(gen_random_uuid()::text, '-', '')),
  area_id TEXT NOT NULL REFERENCES event_areas(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT DEFAULT '',
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_area_photos_area ON area_photos (area_id);
CREATE INDEX IF NOT EXISTS idx_area_photos_sort ON area_photos (sort_order);

-- ============================================================================
-- 12. SITE SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 13. SURVEY CONFIG (kepuasan pelanggan)
-- ============================================================================

CREATE TABLE IF NOT EXISTS survey_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  -- FK CASCADE: event yang dihapus tidak boleh meninggalkan config/survey yatim
  -- (migrasi 2026-12-20-schema-parity-and-survey-fks.sql untuk DB yang sudah ada).
  event_id TEXT NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT FALSE,
  auto_activate_after_event BOOLEAN DEFAULT TRUE,
  activated_at TIMESTAMPTZ,
  deactivated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_survey_config_active ON survey_config (is_active) WHERE is_active = true;

-- ============================================================================
-- 14. SURVEY RESPONSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS survey_responses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  survey_type TEXT NOT NULL CHECK (survey_type IN ('organizer', 'public')),
  respondent_name TEXT DEFAULT '',
  respondent_email TEXT DEFAULT '',
  respondent_phone TEXT DEFAULT '',
  respondent_organization TEXT DEFAULT '',
  mall_cleanliness INTEGER NOT NULL CHECK (mall_cleanliness BETWEEN 1 AND 10),
  mall_staff_service INTEGER NOT NULL CHECK (mall_staff_service BETWEEN 1 AND 10),
  mall_coordination INTEGER NOT NULL CHECK (mall_coordination BETWEEN 1 AND 10),
  mall_security INTEGER NOT NULL CHECK (mall_security BETWEEN 1 AND 10),
  eo_event_quality INTEGER CHECK (eo_event_quality IS NULL OR eo_event_quality BETWEEN 1 AND 10),
  eo_organization INTEGER CHECK (eo_organization IS NULL OR eo_organization BETWEEN 1 AND 10),
  eo_committee_service INTEGER CHECK (eo_committee_service IS NULL OR eo_committee_service BETWEEN 1 AND 10),
  eo_promotion_accuracy INTEGER CHECK (eo_promotion_accuracy IS NULL OR eo_promotion_accuracy BETWEEN 1 AND 10),
  eo_recommendation INTEGER CHECK (eo_recommendation IS NULL OR eo_recommendation BETWEEN 1 AND 10),
  mall_comment TEXT DEFAULT '',
  eo_comment TEXT DEFAULT '',
  general_comment TEXT DEFAULT '',
  device_fingerprint TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_survey_resp_event_id ON survey_responses (event_id);
CREATE INDEX IF NOT EXISTS idx_survey_resp_type ON survey_responses (survey_type);
CREATE INDEX IF NOT EXISTS idx_survey_resp_fingerprint ON survey_responses (device_fingerprint, event_id) WHERE device_fingerprint != '';
CREATE INDEX IF NOT EXISTS idx_survey_resp_created ON survey_responses (created_at DESC);

-- ============================================================================
-- 15. TENANT SURVEY CONFIG
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenant_survey_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT true,
  activated_at TIMESTAMPTZ,
  deactivated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tsc_is_active ON tenant_survey_config (is_active) WHERE is_active = true;

-- ============================================================================
-- 16. TENANT EVENT SURVEYS (37 kolom prod)
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenant_event_surveys (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tenant_user_id UUID REFERENCES users(id) ON DELETE SET NULL,   -- VPS: public.users (bukan auth.users)
  tenant_name TEXT DEFAULT '',
  tenant_organization TEXT DEFAULT '',
  tenant_email TEXT DEFAULT '',
  tenant_phone TEXT DEFAULT '',

  venue_rating INTEGER CHECK (venue_rating IS NULL OR venue_rating BETWEEN 1 AND 5),
  management_rating INTEGER CHECK (management_rating IS NULL OR management_rating BETWEEN 1 AND 5),
  event_organization_rating INTEGER CHECK (event_organization_rating IS NULL OR event_organization_rating BETWEEN 1 AND 5),
  booth_facility_rating INTEGER CHECK (booth_facility_rating IS NULL OR booth_facility_rating BETWEEN 1 AND 5),
  overall_rating INTEGER CHECK (overall_rating IS NULL OR overall_rating BETWEEN 1 AND 5),

  feedback_comment TEXT DEFAULT '',
  improvement_suggestion TEXT DEFAULT '',

  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed')),
  submitted_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,      -- VPS: public.users
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT DEFAULT '',

  device_fingerprint TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  business_category business_category_enum,                      -- prod: USER-DEFINED enum
  business_subcategory TEXT,
  sales_lift_pct NUMERIC(5,2) CHECK (sales_lift_pct IS NULL OR (sales_lift_pct >= -100 AND sales_lift_pct <= 1000)),
  traffic_lift_pct NUMERIC(5,2) CHECK (traffic_lift_pct IS NULL OR (traffic_lift_pct >= -100 AND traffic_lift_pct <= 1000)),
  nama_gerai VARCHAR(100),
  lokasi_zona VARCHAR(50),
  kategori VARCHAR(50),
  kenaikan_traffic VARCHAR(50),
  kenaikan_sales VARCHAR(50),
  feedback_teks TEXT,
  tenant_id VARCHAR(100),
  pic_name VARCHAR(100),
  pic_phone VARCHAR(20)
);

-- Constraint business_subcategory length (prod aktual; CHECK terpisah supaya
-- idempotent terpisah dari CREATE TABLE)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenant_event_surveys_business_subcategory_length' AND conrelid = 'tenant_event_surveys'::regclass) THEN
    ALTER TABLE tenant_event_surveys ADD CONSTRAINT tenant_event_surveys_business_subcategory_length
      CHECK (business_subcategory IS NULL OR (char_length(business_subcategory) >= 1 AND char_length(business_subcategory) <= 50));
  END IF;
END $$;

-- Anti-duplikat: maksimal satu survey SUBMITTED atau REVIEWED per tenant per event
CREATE UNIQUE INDEX IF NOT EXISTS idx_tes_event_tenant_unique
  ON tenant_event_surveys (event_id, tenant_user_id)
  WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tes_event_fingerprint_unique
  ON tenant_event_surveys (event_id, device_fingerprint)
  WHERE status IN ('submitted', 'reviewed') AND tenant_user_id IS NULL AND device_fingerprint != '';

CREATE INDEX IF NOT EXISTS idx_tes_event_id ON tenant_event_surveys (event_id);
CREATE INDEX IF NOT EXISTS idx_tes_tenant_user ON tenant_event_surveys (tenant_user_id) WHERE tenant_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tes_fingerprint ON tenant_event_surveys (device_fingerprint, event_id) WHERE device_fingerprint != '';
CREATE INDEX IF NOT EXISTS idx_tes_status ON tenant_event_surveys (status);
CREATE INDEX IF NOT EXISTS idx_tes_created ON tenant_event_surveys (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_surveys_business_category ON tenant_event_surveys (business_category);
CREATE INDEX IF NOT EXISTS idx_tenant_surveys_event_lift ON tenant_event_surveys (event_id, sales_lift_pct, traffic_lift_pct);
CREATE INDEX IF NOT EXISTS idx_tenant_surveys_business_category_lift ON tenant_event_surveys (business_category, sales_lift_pct, traffic_lift_pct);

-- ============================================================================
-- 17. ACTIVITY LOGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,          -- VPS: public.users
  user_email TEXT,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_resource ON activity_logs (resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs (action);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action_created_at ON activity_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_resource_type ON activity_logs (resource_type);

-- ============================================================================
-- 18. SPONSOR LEADS
-- ============================================================================

CREATE TABLE IF NOT EXISTS sponsor_leads (
  id TEXT PRIMARY KEY DEFAULT ('sld_' || replace(gen_random_uuid()::text, '-', '')),
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'agreed', 'declined')),
  internal_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sponsor_leads_event_id ON sponsor_leads (event_id);
CREATE INDEX IF NOT EXISTS idx_sponsor_leads_status ON sponsor_leads (status);

-- ============================================================================
-- 19. EVENT PROPOSALS (1-to-1 per event)
-- ============================================================================

CREATE TABLE IF NOT EXISTS event_proposals (
  id TEXT PRIMARY KEY DEFAULT ('prp_' || replace(gen_random_uuid()::text, '-', '')),
  event_id TEXT UNIQUE NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- event_id sudah memiliki indeks unik bawaan dari `event_id TEXT UNIQUE NOT NULL`

-- ============================================================================
-- 20. GENERATED LETTERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS generated_letters (
  id TEXT PRIMARY KEY DEFAULT ('ltr_' || replace(gen_random_uuid()::text, '-', '')),
  event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
  draft_event_id TEXT REFERENCES draft_events(id) ON DELETE SET NULL,
  letter_data JSONB NOT NULL,
  pdf_url TEXT,
  pdf_base64 TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted'))
);

CREATE INDEX IF NOT EXISTS idx_generated_letters_event_id ON generated_letters (event_id);
CREATE INDEX IF NOT EXISTS idx_generated_letters_draft_event_id ON generated_letters (draft_event_id);
CREATE INDEX IF NOT EXISTS idx_generated_letters_created_at ON generated_letters (created_at DESC);

-- ============================================================================
-- 21. PAMERAN (Casual Leasing) + LEAD KOLABORASI + AKTIVASI
-- ----------------------------------------------------------------------------
-- Pameran = program induk (mis. Beauty Fair). Aktivasi = event resmi yang
-- ditautkan ke pameran (bukan salinan jadwal). Lead = minat brand/EO.
-- Approve lead TIDAK membuat event (sejalan ADR 003).
-- ============================================================================

CREATE TABLE IF NOT EXISTS exhibitions (
  id TEXT PRIMARY KEY DEFAULT ('exh_' || replace(gen_random_uuid()::text, '-', '')),
  slug TEXT UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  program_type TEXT NOT NULL DEFAULT 'pameran' CHECK (program_type IN ('pameran', 'aktivasi_marcomm')),
  theme TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  date_start DATE NOT NULL,
  date_end DATE NOT NULL,
  schedule_note TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT 'Terbuka untuk umum (semua usia)',
  looking_for_summary TEXT NOT NULL DEFAULT '',
  looking_for_tags TEXT[] NOT NULL DEFAULT '{}',
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_image_url TEXT NOT NULL DEFAULT '',
  collaboration_brief TEXT NOT NULL DEFAULT '',
  leasing_pic TEXT NOT NULL DEFAULT '',
  marcomm_pic TEXT NOT NULL DEFAULT '',
  publication TEXT NOT NULL DEFAULT 'draft' CHECK (publication IN ('draft', 'published', 'archived')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'full', 'ongoing', 'completed', 'archived')),
  is_featured BOOLEAN NOT NULL DEFAULT false,
  accepting_applications BOOLEAN NOT NULL DEFAULT false,
  default_organization_type TEXT NOT NULL DEFAULT 'komunitas'
    CHECK (default_organization_type IN (
      'komunitas', 'umkm_brand', 'event_organizer', 'kampus_sekolah', 'instansi_ngo', 'lainnya'
    )),
  form_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT chk_exhibitions_period CHECK (date_end >= date_start),
  CONSTRAINT chk_exhibitions_title CHECK (length(trim(title)) BETWEEN 3 AND 200)
);

-- slug sudah memiliki indeks unik bawaan dari `slug TEXT UNIQUE`
CREATE INDEX IF NOT EXISTS idx_exhibitions_publication ON exhibitions (publication);
CREATE INDEX IF NOT EXISTS idx_exhibitions_period ON exhibitions (date_start, date_end);

-- Slot tanggal/sesi agenda aktivasi. Kapasitas dikelola trigger
-- recalculate_exhibition_slot_status (lihat migrasi 2026-11-23).
CREATE TABLE IF NOT EXISTS exhibition_slots (
  id TEXT PRIMARY KEY DEFAULT ('slot_' || replace(gen_random_uuid()::text, '-', '')),
  exhibition_id TEXT NOT NULL REFERENCES exhibitions(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL DEFAULT '06:30',
  end_time TIME NOT NULL DEFAULT '10:00',
  zone_name TEXT NOT NULL DEFAULT 'Area Utama',
  capacity INTEGER NOT NULL DEFAULT 3 CHECK (capacity >= 1),
  slot_status TEXT NOT NULL DEFAULT 'open'
    CHECK (slot_status IN ('open', 'limited', 'full', 'closed')),
  public_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exhibition_slots_time CHECK (end_time > start_time)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_exhibition_slots_slot
  ON exhibition_slots (exhibition_id, slot_date, start_time);
CREATE INDEX IF NOT EXISTS idx_exhibition_slots_program_date
  ON exhibition_slots (exhibition_id, slot_date);

CREATE TABLE IF NOT EXISTS exhibition_leads (
  id TEXT PRIMARY KEY DEFAULT ('exl_' || replace(gen_random_uuid()::text, '-', '')),
  reference_code TEXT UNIQUE,
  exhibition_id TEXT NOT NULL REFERENCES exhibitions(id) ON DELETE CASCADE,
  slot_id TEXT REFERENCES exhibition_slots(id) ON DELETE SET NULL,
  organization_name TEXT NOT NULL,
  organization_type TEXT NOT NULL CHECK (organization_type IN (
    'komunitas', 'umkm_brand', 'event_organizer', 'kampus_sekolah', 'instansi_ngo', 'lainnya',
    'brand', 'eo'
  )),
  participation TEXT NOT NULL CHECK (participation IN ('booth', 'activation', 'both')),
  contribution_type TEXT NOT NULL DEFAULT 'pengisi_aktivasi'
    CHECK (contribution_type IN (
      'pengisi_aktivasi', 'booth_umkm', 'sponsor_hadiah', 'media_partner', 'lainnya'
    )),
  social_media_handle TEXT NOT NULL DEFAULT '',
  preferred_date_note TEXT NOT NULL DEFAULT '',
  estimated_participants TEXT
    CHECK (estimated_participants IS NULL OR estimated_participants IN (
      'under_15', '15_to_30', '30_to_50', 'over_50', 'unsure'
    )),
  technical_needs TEXT[] NOT NULL DEFAULT '{}',
  technical_needs_note TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  proposal TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN (
      'submitted', 'in_review', 'need_info', 'approved', 'scheduled', 'completed', 'rejected', 'cancelled'
    )),
  public_activity_title TEXT NOT NULL DEFAULT '',
  public_activity_summary TEXT NOT NULL DEFAULT '',
  is_public_agenda BOOLEAN NOT NULL DEFAULT false,
  synced_event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
  internal_notes TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT chk_exhibition_leads_org CHECK (length(trim(organization_name)) BETWEEN 3 AND 200),
  CONSTRAINT chk_exhibition_leads_contact CHECK (length(trim(contact_name)) BETWEEN 3 AND 100),
  CONSTRAINT chk_exhibition_leads_phone CHECK (length(phone) BETWEEN 10 AND 15)
);

CREATE INDEX IF NOT EXISTS idx_exhibition_leads_exhibition ON exhibition_leads (exhibition_id);
CREATE INDEX IF NOT EXISTS idx_exhibition_leads_status ON exhibition_leads (status);
CREATE INDEX IF NOT EXISTS idx_exhibition_leads_program_status ON exhibition_leads (exhibition_id, status);
CREATE INDEX IF NOT EXISTS idx_exhibition_leads_slot ON exhibition_leads (slot_id);
CREATE INDEX IF NOT EXISTS idx_exhibition_leads_synced_event_id ON exhibition_leads (synced_event_id) WHERE synced_event_id IS NOT NULL;

-- View agenda publik: hanya kolom aman, tanpa PIC/admin notes.
CREATE OR REPLACE VIEW public_program_agenda AS
SELECT id, exhibition_id AS program_id, slot_id, organization_name, organization_type,
       contribution_type, public_activity_title, public_activity_summary, status
FROM exhibition_leads
WHERE is_public_agenda = true AND status IN ('approved', 'scheduled', 'completed');

-- Kode referensi pengajuan: KOL-YYMM-XXXX.
CREATE OR REPLACE FUNCTION generate_collaboration_reference_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.reference_code IS NULL OR NEW.reference_code = '' THEN
    NEW.reference_code := 'KOL-' || to_char(COALESCE(NEW.created_at, NOW()), 'YYMM') || '-'
                       || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_exhibition_leads_reference_code ON exhibition_leads;
CREATE TRIGGER trg_exhibition_leads_reference_code
  BEFORE INSERT ON exhibition_leads
  FOR EACH ROW EXECUTE FUNCTION generate_collaboration_reference_code();

-- Kapasitas slot mengikuti jumlah kolaborasi approved/scheduled; `closed` manual dihormati.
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

DROP TRIGGER IF EXISTS trg_exhibition_leads_slot_insert ON exhibition_leads;
CREATE TRIGGER trg_exhibition_leads_slot_insert
  AFTER INSERT ON exhibition_leads
  FOR EACH ROW EXECUTE FUNCTION recalculate_exhibition_slot_status();

DROP TRIGGER IF EXISTS trg_exhibition_leads_slot_update ON exhibition_leads;
CREATE TRIGGER trg_exhibition_leads_slot_update
  AFTER UPDATE OF slot_id, status ON exhibition_leads
  FOR EACH ROW EXECUTE FUNCTION recalculate_exhibition_slot_status();

DROP TRIGGER IF EXISTS trg_exhibition_leads_slot_delete ON exhibition_leads;
CREATE TRIGGER trg_exhibition_leads_slot_delete
  AFTER DELETE ON exhibition_leads
  FOR EACH ROW EXECUTE FUNCTION recalculate_exhibition_slot_status();

-- Satu event hanya boleh jadi aktivasi satu pameran (PK event_id).
CREATE TABLE IF NOT EXISTS exhibition_activations (
  event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  exhibition_id TEXT NOT NULL REFERENCES exhibitions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exhibition_activations_exhibition ON exhibition_activations (exhibition_id);

-- Invarian periode aktivasi (defense in depth, melengkapi cek API):
-- event yang tertaut TIDAK boleh keluar periode pameran lewat jalur apapun
-- (link langsung, edit tanggal legacy updateEvent, maupun penyusutan periode
-- exhibitions). Trigger memakai ERRCODE 23514 agar admin.js memetakan jadi 409
-- ramah pengguna. DELETE event sengaja TIDAK diblokir — FK ON DELETE CASCADE
-- menghapus tautan aktivasi bersama eventnya.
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

DROP TRIGGER IF EXISTS trg_exhibition_activations_period ON exhibition_activations;
CREATE TRIGGER trg_exhibition_activations_period
  BEFORE INSERT OR UPDATE ON exhibition_activations
  FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();

DROP TRIGGER IF EXISTS trg_events_activation_period ON events;
CREATE TRIGGER trg_events_activation_period
  BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();

DROP TRIGGER IF EXISTS trg_exhibitions_period_guard ON exhibitions;
CREATE TRIGGER trg_exhibitions_period_guard
  BEFORE UPDATE ON exhibitions
  FOR EACH ROW EXECUTE FUNCTION enforce_exhibition_activation_period();

-- ============================================================================
-- KOLABORASI TENANT (pengajuan event/kerja sama dari tenant)
-- ============================================================================
-- Antrean privat: ditulis form publik /kolaborasi-tenant, dibaca hanya lewat
-- adminAction ber-guard. Status review: pending -> contacted -> approved/rejected
-- (vocab sama dengan sponsor_leads/exhibition_leads). Tanpa endpoint baca publik.

CREATE TABLE IF NOT EXISTS tenant_event_proposals (
  id TEXT PRIMARY KEY DEFAULT ('tep_' || replace(gen_random_uuid()::text, '-', '')),
  tenant_id TEXT NOT NULL DEFAULT '',   -- TENANT_ID master MID; '' = diisi manual
  tenant_name TEXT NOT NULL,
  unit_number TEXT NOT NULL DEFAULT '',
  tenant_category TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  event_title TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'other'
    CONSTRAINT chk_tenant_proposals_event_type
    CHECK (event_type IN ('promo', 'workshop', 'exhibition', 'performance', 'launching', 'other')),
  event_description TEXT NOT NULL,
  proposed_start DATE NOT NULL,
  proposed_end DATE,
  preferred_area TEXT NOT NULL DEFAULT '',
  expected_visitors TEXT NOT NULL DEFAULT '',
  needs TEXT NOT NULL DEFAULT '',
  proposal_file_url TEXT NOT NULL DEFAULT '',
  proposal_file_name TEXT NOT NULL DEFAULT '',
  proposal_mime_type TEXT NOT NULL DEFAULT '',
  proposal_file_size BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CONSTRAINT chk_tenant_proposals_status
    CHECK (status IN ('pending', 'contacted', 'approved', 'rejected')),
  internal_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_event_proposals_status ON tenant_event_proposals (status);
CREATE INDEX IF NOT EXISTS idx_tenant_event_proposals_created_at ON tenant_event_proposals (created_at DESC);

-- ============================================================================
-- 21. PARTISIPASI TENANT (open booth & voucher per event)
-- ============================================================================
-- Satu baris = satu pengajuan partisipasi tenant pada SATU event existing.
-- `code` unik (TPR-XXXXXX) dibuat server dan dipakai tenant cek status bersama
-- nomor telepon. `event_id` boleh NULL bila event dihapus; judul/tanggal
-- didenormalisasi agar antrean admin tetap terbaca. Cutoff H-1 ditegakkan di
-- route publik (server/src/routes/tenantParticipations.js), bukan constraint.

CREATE TABLE IF NOT EXISTS tenant_participations (
  id TEXT PRIMARY KEY DEFAULT ('tpr_' || replace(gen_random_uuid()::text, '-', '')),
  code TEXT NOT NULL UNIQUE,
  tenant_id TEXT NOT NULL DEFAULT '',
  tenant_name TEXT NOT NULL,
  unit_number TEXT NOT NULL DEFAULT '',
  tenant_category TEXT NOT NULL DEFAULT '',
  tenant_logo TEXT NOT NULL DEFAULT '',
  contact_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
  event_title TEXT NOT NULL,
  event_date DATE,
  kind TEXT NOT NULL DEFAULT 'both'
    CONSTRAINT chk_tenant_participations_kind CHECK (kind IN ('booth','voucher','both')),
  booth_area TEXT NOT NULL DEFAULT '',
  booth_start DATE,
  booth_end DATE,
  booth_size TEXT NOT NULL DEFAULT '',
  booth_products TEXT NOT NULL DEFAULT '',
  booth_scheme TEXT NOT NULL DEFAULT 'solo'
    CONSTRAINT chk_tenant_participations_scheme CHECK (booth_scheme IN ('solo','joint','mall_support')),
  booth_needs TEXT NOT NULL DEFAULT '',
  voucher_type TEXT NOT NULL DEFAULT 'other'
    CONSTRAINT chk_tenant_participations_voucher_type
    CHECK (voucher_type IN ('discount_percent','discount_amount','buy1get1','free_item','min_spend','other')),
  voucher_terms TEXT NOT NULL DEFAULT '',
  voucher_quota INTEGER CHECK (voucher_quota IS NULL OR voucher_quota >= 0),
  voucher_format TEXT NOT NULL DEFAULT 'both'
    CONSTRAINT chk_tenant_participations_voucher_format CHECK (voucher_format IN ('digital','fisik','both')),
  status TEXT NOT NULL DEFAULT 'pending'
    CONSTRAINT chk_tenant_participations_status CHECK (status IN ('pending','contacted','approved','rejected')),
  internal_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Opsi form partisipasi (skema booth, ukuran, jenis voucher, format voucher)
-- dikelola admin: tambah/ubah label/matiikan via dashboard. `value` = slug
-- yang disimpan di tenant_participations. is_active=false menyembunyikan dari
-- form publik dan menolaknya di submit; data pengajuan lama tidak tersentuh.
CREATE TABLE IF NOT EXISTS tenant_participation_options (
  id TEXT PRIMARY KEY DEFAULT ('tpo_' || replace(gen_random_uuid()::text, '-', '')),
  "group" TEXT NOT NULL
    CONSTRAINT chk_tpo_group CHECK ("group" IN ('booth_scheme','booth_size','voucher_type','voucher_format')),
  value TEXT NOT NULL,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_tenant_participation_options_group_value UNIQUE ("group", value),
  CONSTRAINT chk_tenant_participation_options_value CHECK (value <> '' AND length(value) <= 50),
  CONSTRAINT chk_tenant_participation_options_label CHECK (label <> '' AND length(label) <= 100)
);

CREATE INDEX IF NOT EXISTS idx_tenant_participation_options_group
  ON tenant_participation_options ("group", sort_order);

-- Seed 16 opsi bawaan form partisipasi (selaras migrasi 2026-10-15-tenant-participation-options.sql;
-- idempoten agar bootstrap DB baru langsung bisa menerima POST /tenant-participations).
INSERT INTO tenant_participation_options ("group", value, label, sort_order) VALUES
  ('booth_scheme', 'solo', 'Booth sendiri', 10),
  ('booth_scheme', 'joint', 'Gabungan beberapa tenant', 20),
  ('booth_scheme', 'mall_support', 'Butuh dukungan mall (meja, listrik, dsb.)', 30),
  ('voucher_type', 'discount_percent', 'Diskon persentase (mis. 20%)', 10),
  ('voucher_type', 'discount_amount', 'Potongan harga tetap (mis. Rp20.000)', 20),
  ('voucher_type', 'buy1get1', 'Beli 1 gratis 1', 30),
  ('voucher_type', 'free_item', 'Gratis item atau tambahan', 40),
  ('voucher_type', 'min_spend', 'Diskon minimum belanja', 50),
  ('voucher_type', 'other', 'Lainnya', 60),
  ('voucher_format', 'digital', 'Digital (kode atau QR dari tenant)', 10),
  ('voucher_format', 'fisik', 'Fisik (kupon cetak)', 20),
  ('voucher_format', 'both', 'Digital dan fisik', 30),
  ('booth_size', '2x2', '2 × 2 m', 10),
  ('booth_size', '3x3', '3 × 3 m', 20),
  ('booth_size', '4x4', '4 × 4 m', 30),
  ('booth_size', 'custom', 'Ukuran lain (ditulis di catatan)', 40)
ON CONFLICT ("group", value) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_tenant_participations_event ON tenant_participations (event_id, status);
CREATE INDEX IF NOT EXISTS idx_tenant_participations_status ON tenant_participations (status);
CREATE INDEX IF NOT EXISTS idx_tenant_participations_created_at ON tenant_participations (created_at DESC);

-- ============================================================================
-- AUTO-UPDATE updated_at TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tenant_participation_options_updated_at ON tenant_participation_options;
CREATE TRIGGER trg_tenant_participation_options_updated_at
  BEFORE UPDATE ON tenant_participation_options
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS events_updated_at ON events;
CREATE TRIGGER events_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS draft_events_updated_at ON draft_events;
CREATE TRIGGER draft_events_updated_at BEFORE UPDATE ON draft_events FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS users_updated_at ON users;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS survey_config_updated_at ON survey_config;
CREATE TRIGGER survey_config_updated_at BEFORE UPDATE ON survey_config FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS tenant_survey_config_updated_at ON tenant_survey_config;
CREATE TRIGGER tenant_survey_config_updated_at BEFORE UPDATE ON tenant_survey_config FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_tenant_survey_updated_at ON tenant_event_surveys;
CREATE TRIGGER trg_tenant_survey_updated_at BEFORE UPDATE ON tenant_event_surveys FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS exhibitions_updated_at ON exhibitions;
CREATE TRIGGER exhibitions_updated_at BEFORE UPDATE ON exhibitions FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS exhibition_leads_updated_at ON exhibition_leads;
CREATE TRIGGER exhibition_leads_updated_at BEFORE UPDATE ON exhibition_leads FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS event_areas_updated_at ON event_areas;
CREATE TRIGGER event_areas_updated_at BEFORE UPDATE ON event_areas FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS tenant_event_proposals_updated_at ON tenant_event_proposals;
CREATE TRIGGER tenant_event_proposals_updated_at BEFORE UPDATE ON tenant_event_proposals FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS tenant_participations_updated_at ON tenant_participations;
CREATE TRIGGER tenant_participations_updated_at BEFORE UPDATE ON tenant_participations FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS news_articles_updated_at ON news_articles;
CREATE TRIGGER news_articles_updated_at BEFORE UPDATE ON news_articles FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS sponsor_leads_updated_at ON sponsor_leads;
CREATE TRIGGER sponsor_leads_updated_at BEFORE UPDATE ON sponsor_leads FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS exhibition_slots_updated_at ON exhibition_slots;
CREATE TRIGGER exhibition_slots_updated_at BEFORE UPDATE ON exhibition_slots FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================================
-- TABEL DEFERRED (ada di prod, TIDAK direferensi kode — tidak dimigrasi)
-- ============================================================================
-- -- deferred: batches
-- -- deferred: batch_slots
-- -- deferred: join_requests
-- -- deferred: venue_feedback
-- -- deferred: admin_credentials
-- -- deferred: admin_settings
--
-- Jika suatu saat dibutuhkan, salin DDL prod dari:
--   SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns WHERE table_schema='public'
--   AND table_name IN ('batches','batch_slots','join_requests','venue_feedback','admin_credentials','admin_settings');