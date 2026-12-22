-- ─────────────────────────────────────────────────────────────────────────────
-- Dedupe pendaftaran komunitas: indeks (email, phone) menjadi UNIQUE.
--
-- Latar (audit 2026-12-20): `server/src/routes/extra.js` membalas 409 "sudah
-- pernah dikirim" saat 23505, tetapi indeks lama hanya non-unique sehingga
-- pesan itu tidak pernah bisa terjadi. Produksi 2026-12-20 punya 2 grup
-- duplikat (karerinagallery14@gmail.com/081328828688 ×3,
-- deramartatiani3925@gmail.com/085888019019 ×2) yang harus dibereskan admin
-- DULU (ekspor/gabung datanya) sebelum migrasi ini bisa memasang indeks unik.
--
-- Jalankan SEBELUM deploy kode terkait:
--   docker compose exec -T postgres psql -U metmal -d metmal < server/migrations/2026-12-20-registrations-dedupe-unique.sql
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- Indeks unik menggantikan indeks non-unique lama dengan definisi yang sama.
DROP INDEX IF EXISTS idx_registrations_email_phone;
CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_email_phone
  ON community_registrations (email, phone)
  WHERE email != '' AND phone != '';

COMMIT;
