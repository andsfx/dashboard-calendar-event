/**
 * Kontrak DDL pengerasan skema Postgres (P2-5):
 *   1. Trigger `update_updated_at()` terpasang di `news_articles`, `sponsor_leads`,
 *      dan `exhibition_slots` (ketiganya memiliki kolom `updated_at`).
 *   2. Indeks unik email case-insensitive `idx_users_email_lower_unique` pada
 *      `users (lower(email))` — dengan guard pra-cek duplikat di migrasi.
 *   3. FK `events.organization_id`, `draft_events.organization_id`, dan
 *      `users.created_by` memakai `ON DELETE SET NULL`.
 *   4. Indeks parsial FK hilang ditambahkan (`idx_events_source_draft_id`,
 *      `idx_exhibition_leads_synced_event_id`) & 4 indeks duplikat single-column
 *      `UNIQUE` dihapus dari `schema.sql`, sedangkan migrasi hanya men-drop-nya
 *      bila katalog sudah memiliki indeks UNIQUE pengganti yang valid.
 *   5. Regex tanggal ISO ketat `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$`
 *      pada `enforce_exhibition_activation_period()`.
 *
 * @vitest-environment node
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../..');
const SCHEMA_PATH = resolve(ROOT, 'server/schema.sql');
const MIGRATION_PATH = resolve(ROOT, 'server/migrations/2026-12-12-schema-p2-hardening.sql');

function readSchema() {
  return readFileSync(SCHEMA_PATH, 'utf8');
}

function readMigration() {
  expect(existsSync(MIGRATION_PATH)).toBe(true);
  return readFileSync(MIGRATION_PATH, 'utf8');
}

function extractCreateTableBlock(sql, tableName) {
  const re = new RegExp(`CREATE TABLE IF NOT EXISTS\\s+${tableName}\\s*\\([\\s\\S]*?\\n\\);`, 'i');
  return sql.match(re)?.[0] || '';
}

describe('P2-5 (1) — trigger update_updated_at() untuk news_articles, sponsor_leads, exhibition_slots', () => {
  it('memverifikasi ketiga tabel memiliki kolom updated_at lalu memasang trigger di schema.sql & migrasi', () => {
    const schema = readSchema();
    const migration = readMigration();

    for (const table of ['news_articles', 'sponsor_leads', 'exhibition_slots']) {
      const tableBlock = extractCreateTableBlock(schema, table);
      expect(tableBlock, `CREATE TABLE ${table} harus ada`).not.toBe('');
      expect(tableBlock, `${table} wajib memiliki kolom updated_at`).toMatch(/\bupdated_at\s+TIMESTAMPTZ\b/i);

      const triggerDropRe = new RegExp(`DROP TRIGGER IF EXISTS\\s+${table}_updated_at\\s+ON\\s+${table}\\s*;`, 'i');
      const triggerCreateRe = new RegExp(
        `CREATE TRIGGER\\s+${table}_updated_at\\s+BEFORE UPDATE ON\\s+${table}\\s+FOR EACH ROW EXECUTE FUNCTION\\s+update_updated_at\\(\\)\\s*;`,
        'i',
      );
      expect(schema).toMatch(triggerDropRe);
      expect(schema).toMatch(triggerCreateRe);
      expect(migration).toMatch(triggerDropRe);
      expect(migration).toMatch(triggerCreateRe);
    }
  });
});

describe('P2-5 (2) — indeks unik case-insensitive pada users (lower(email))', () => {
  it('mendefinisikan idx_users_email_lower_unique di schema.sql dan guard pra-cek duplikat di migrasi', () => {
    const schema = readSchema();
    const migration = readMigration();

    expect(schema).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS\s+idx_users_email_lower_unique\s+ON\s+users\s*\(\s*lower\(email\)\s*\)\s*;/i,
    );

    // Migrasi wajib mendokumentasikan SQL pra-cek & membungkus pembuatan indeks
    // dengan pengecekan HAVING COUNT(*) > 1 + RAISE NOTICE agar deploy prod aman.
    expect(migration).toMatch(/GROUP BY\s+lower\(email\)\s+HAVING\s+COUNT\(\*\)\s*>\s*1/i);
    expect(migration).toMatch(/RAISE\s+NOTICE/i);
    expect(migration).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS\s+idx_users_email_lower_unique\s+ON\s+users\s*\(\s*lower\(email\)\s*\)\s*;/i,
    );
  });
});

describe('P2-5 (3) — FK ON DELETE SET NULL pada events.organization_id, draft_events.organization_id, users.created_by', () => {
  it('memasang ON DELETE SET NULL di schema.sql dan mengganti FK secara idempoten (cek is_nullable) di migrasi', () => {
    const schema = readSchema();
    const migration = readMigration();

    const eventsBlock = extractCreateTableBlock(schema, 'events');
    const draftEventsBlock = extractCreateTableBlock(schema, 'draft_events');
    const usersBlock = extractCreateTableBlock(schema, 'users');

    expect(eventsBlock).toMatch(/organization_id\s+TEXT\s+REFERENCES\s+community_registrations\(id\)\s+ON DELETE SET NULL/i);
    expect(draftEventsBlock).toMatch(/organization_id\s+TEXT\s+REFERENCES\s+community_registrations\(id\)\s+ON DELETE SET NULL/i);
    expect(usersBlock).toMatch(/created_by\s+UUID\s+REFERENCES\s+users\(id\)\s+ON DELETE SET NULL/i);

    // Ketiga kolom tidak boleh NOT NULL di schema.sql
    expect(eventsBlock).not.toMatch(/organization_id\s+TEXT\s+NOT NULL/i);
    expect(draftEventsBlock).not.toMatch(/organization_id\s+TEXT\s+NOT NULL/i);
    expect(usersBlock).not.toMatch(/created_by\s+UUID\s+NOT NULL/i);

    // Migrasi mengganti constraint hanya bila kolom nullable
    expect(migration).toMatch(/is_nullable\s*=\s*'YES'|\bNOT\s+attnotnull\b/i);
    expect(migration).toMatch(/events_organization_id_fkey/i);
    expect(migration).toMatch(/draft_events_organization_id_fkey/i);
    expect(migration).toMatch(/users_created_by_fkey/i);
    expect(migration).toMatch(/REFERENCES\s+community_registrations\(id\)\s+ON DELETE SET NULL/i);
    expect(migration).toMatch(/REFERENCES\s+users\(id\)\s+ON DELETE SET NULL/i);
  });
});

describe('P2-5 (4) — indeks parsial FK yang hilang & pembersihan indeks duplikat', () => {
  it('menambahkan idx_events_source_draft_id dan idx_exhibition_leads_synced_event_id', () => {
    const schema = readSchema();
    const migration = readMigration();

    const sourceDraftIdx =
      /CREATE INDEX IF NOT EXISTS\s+idx_events_source_draft_id\s+ON\s+events\s*\(\s*source_draft_id\s*\)\s*WHERE\s+source_draft_id\s+IS NOT NULL(?:\s+AND\s+source_draft_id\s*(?:<>|!=)\s*'')?\s*;/i;
    const syncedEventIdx =
      /CREATE INDEX IF NOT EXISTS\s+idx_exhibition_leads_synced_event_id\s+ON\s+exhibition_leads\s*\(\s*synced_event_id\s*\)\s*WHERE\s+synced_event_id\s+IS NOT NULL\s*;/i;

    expect(schema).toMatch(sourceDraftIdx);
    expect(schema).toMatch(syncedEventIdx);
    expect(migration).toMatch(sourceDraftIdx);
    expect(migration).toMatch(syncedEventIdx);
  });

  it('menghapus indeks duplikat hanya bila ada indeks UNIQUE pengganti yang valid', () => {
    const schema = readSchema();
    const migration = readMigration();

    const redundantIndexes = [
      'idx_news_articles_slug',
      'idx_photo_albums_slug',
      'idx_event_proposals_event_id',
      'uq_exhibitions_slug',
    ];

    // Guard katalog: drop hanya dieksekusi bila pengganti unik, valid, siap,
    // single-column, dan tanpa predikat parsial. Tanpa ini, DB lama yang belum
    // punya constraint UNIQUE pengganti kehilangan proteksi terakhirnya.
    expect(migration).toMatch(/replacement_index\.indisunique/);
    expect(migration).toMatch(/replacement_index\.indisvalid/);
    expect(migration).toMatch(/replacement_index\.indisready/);
    expect(migration).toMatch(/replacement_index\.indnkeyatts = 1/);
    expect(migration).toMatch(/replacement_index\.indpred IS NULL/);

    for (const idxName of redundantIndexes) {
      expect(schema, `${idxName} harus dihapus dari schema.sql`).not.toContain(idxName);
      expect(migration, `${idxName} harus masuk daftar drop ter-guard`).toContain(`'${idxName}'`);
      expect(migration, `${idxName} tidak boleh di-DROP tanpa guard`).not.toMatch(
        new RegExp(`DROP INDEX IF EXISTS\\s+${idxName}\\s*;`, 'i'),
      );
    }

    // Konservatif: indeks komposit / urutan kolom berbeda / predikat parsial tetap dipertahankan
    expect(schema).toContain('idx_activity_logs_action');
    expect(schema).toContain('idx_activity_logs_resource_type');
    expect(schema).toContain('idx_exhibition_leads_exhibition');
    expect(schema).toContain('idx_exhibition_slots_program_date');
  });
});

describe('P2-5 (5) — regex tanggal ISO ketat pada enforce_exhibition_activation_period()', () => {
  it('mengganti regex longgar \\d{4}-\\d{2}-\\d{2} dengan regex bulan/hari valid di schema.sql & migrasi', () => {
    const schema = readSchema();
    const migration = readMigration();

    const fnBlockRe = /CREATE OR REPLACE FUNCTION\s+enforce_exhibition_activation_period\(\)[\s\S]*?\$\$\s*LANGUAGE\s+plpgsql\s*;/i;
    const schemaFn = schema.match(fnBlockRe)?.[0] || '';
    const migrationFn = migration.match(fnBlockRe)?.[0] || '';

    expect(schemaFn).not.toBe('');
    expect(migrationFn).not.toBe('');

    const strictPattern = '^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$';
    expect(schemaFn).toContain(strictPattern);
    expect(migrationFn).toContain(strictPattern);

    // Pastikan tidak tersisa pola longgar lama di dalam fungsi tersebut
    expect(schemaFn).not.toContain('^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
    expect(schemaFn).not.toContain('^\\d{4}-\\d{2}-\\d{2}$');
    expect(migrationFn).not.toContain('^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
    expect(migrationFn).not.toContain('^\\d{4}-\\d{2}-\\d{2}$');
  });
});
