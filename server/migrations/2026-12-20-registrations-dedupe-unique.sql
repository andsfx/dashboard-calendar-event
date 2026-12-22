-- ─────────────────────────────────────────────────────────────────────────────
-- Dedupe pendaftaran komunitas: indeks unik per (email, nomor telepon, tanggal acara).
--
-- Latar: `server/src/routes/extra.js` membalas 409 saat 23505. Kunci lama
-- `(email, phone)` bentrok dengan domain: organisasi yang sama sah mengajukan
-- beberapa acara di tanggal berbeda (produksi 2026-12-20: 2 grup berisi 5 baris
-- dengan `preferred_date` berbeda). Kunci baru:
--   (lower(trim(email)), nomor telepon kanonik 62…, trim(preferred_date))
-- dengan predikat ketiga kolom tidak kosong; baris lama tanpa tanggal tidak
-- ikut dikunci. Normalisasi telepon menangani format 08…, 62…, dan +62….
--
-- Pre-check duplikat (harus 0 baris sebelum indeks dibuat):
--   SELECT lower(trim(email)),
--          CASE WHEN regexp_replace(trim(phone), '[^0-9]', '', 'g') LIKE '0%'
--               THEN '62' || substr(regexp_replace(trim(phone), '[^0-9]', '', 'g'), 2)
--               ELSE regexp_replace(trim(phone), '[^0-9]', '', 'g') END,
--          trim(preferred_date), count(*)
--   FROM community_registrations
--   WHERE lower(trim(email)) <> '' AND trim(phone) <> ''
--     AND trim(coalesce(preferred_date, '')) <> ''
--   GROUP BY 1,2,3 HAVING count(*) > 1;
--
-- Jalankan SEBELUM deploy kode terkait:
--   docker compose exec -T postgres psql -U metmal -d metmal < server/migrations/2026-12-20-registrations-dedupe-unique.sql
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- Indeks unik menggantikan indeks non-unique lama dengan kunci baru.
DROP INDEX IF EXISTS idx_registrations_email_phone;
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

COMMIT;
