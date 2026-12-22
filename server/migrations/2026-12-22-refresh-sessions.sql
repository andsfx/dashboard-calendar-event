-- ─────────────────────────────────────────────────────────────────────────────
-- Refresh token reuse detection — tabel family sesi.
--
-- Setiap refresh JWT baru membawa claim `jti` + `fam` (family_id). Login
-- menyisipkan baris ke tabel ini; rotasi menandai `rotated_at` pada jti lama
-- lalu menerbitkan jti baru dalam family yang sama. Reuse jti lama di luar
-- grace window (default 10 detik, env REFRESH_REUSE_GRACE_MS) mencabut seluruh
-- family (`revoked_at`) dan menaikkan `users.token_version`.
--
-- Token legacy tanpa `jti` tetap diterima sampai diputar; rotasinya otomatis
-- membuat sesi baru di tabel ini.
--
-- Jalankan SEBELUM deploy kode terkait:
--   docker compose exec -T postgres psql -U metmal -d metmal < server/migrations/2026-12-22-refresh-sessions.sql
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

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

COMMIT;
