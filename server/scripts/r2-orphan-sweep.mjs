/**
 * r2-orphan-sweep.mjs — bersihkan objek orphan di R2 `tenant-proposals/`.
 *
 *   node server/scripts/r2-orphan-sweep.mjs            # DRY-RUN (bawaan): daftar + total byte
 *   node server/scripts/r2-orphan-sweep.mjs --apply    # benar-benar menghapus
 *
 * Orphan = objek di prefix yang key-nya TIDAK muncul sebagai lampiran DB
 * (tenant_event_proposals.proposal_file_url) DAN lastModified-nya lebih tua
 * dari 24 jam. Batas umur melindungi unggahan yang masih dalam proses submit
 * (presign → PUT → POST pengajuan) dari sapuan yang berjalan bersamaan.
 *
 * Bawaan = lapor saja, mengikuti migrate-cdn-domain.mjs: kegagalan meneruskan
 * flag berakibat "tidak terjadi apa-apa", bukan penghapusan. Flag tak dikenal
 * justru ditolak (bukan diabaikan) supaya salah tulis seperti `--aply` tidak
 * diam-diam berjalan sebagai dry-run yang dilaporkan "sukses".
 *
 * Env: DATABASE_URL (wajib), R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 *      R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME (default metmal-gallery),
 *      R2_PUBLIC_URL (wajib — basis URL lampiran; tanpa ini semua URL DB
 *      tampak "bukan milik kita" dan SEMUA objek akan dianggap orphan).
 */
import pg from 'pg';

import { deleteR2Key, listR2Objects, R2_PUBLIC_URL, r2Ready } from '../src/r2.js';
import {
  DEFAULT_MIN_AGE_MS,
  formatBytes,
  referencedKeySet,
  selectOrphans,
} from '../src/lib/orphanSweep.js';

// `dotenv` hanya kenyamanan lokal; di container env sudah tersedia.
try {
  await import('dotenv/config');
} catch {
  /* env diambil apa adanya */
}

/** Prefix yang disapu. Sengaja satu konstanta eksplisit, bukan argumen bebas. */
const PREFIX = 'tenant-proposals/';

const KNOWN_FLAGS = new Set(['--apply', '--dry-run', '--help', '-h']);
const argv = process.argv.slice(2);

if (argv.includes('--help') || argv.includes('-h')) {
  console.log(`Pemakaian: node server/scripts/r2-orphan-sweep.mjs [--apply|--dry-run]

  (tanpa flag)  dry-run: tampilkan objek orphan + total byte
  --dry-run     sama dengan tanpa flag
  --apply       hapus objek orphan dari bucket

Env: DATABASE_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
     R2_BUCKET_NAME, R2_PUBLIC_URL`);
  process.exit(0);
}

const unknown = argv.filter((a) => !KNOWN_FLAGS.has(a));
if (unknown.length) {
  console.error(`✗ flag tidak dikenal: ${unknown.join(' ')}`);
  console.error('  pakai --apply untuk menghapus, atau tanpa flag untuk dry-run.');
  process.exit(2);
}
if (argv.includes('--apply') && argv.includes('--dry-run')) {
  console.error('✗ --apply dan --dry-run tidak bisa dipakai bersamaan.');
  process.exit(2);
}

const APPLY = argv.includes('--apply');
const MIN_AGE_MS = DEFAULT_MIN_AGE_MS;

// ─── Validasi env ────────────────────────────────────────────────
const DATABASE_URL = process.env.DATABASE_URL || '';
if (!DATABASE_URL) {
  console.error('✗ DATABASE_URL belum dikonfigurasi.');
  process.exit(1);
}
if (!r2Ready) {
  console.error('✗ R2 belum dikonfigurasi (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY).');
  process.exit(1);
}
if (!R2_PUBLIC_URL) {
  // Tanpa basis URL, URL lampiran di DB tidak bisa dipetakan ke key → semua
  // objek tampak orphan. Berhenti, jangan pernah menebak.
  console.error('✗ R2_PUBLIC_URL belum dikonfigurasi — referensi DB tidak bisa dipetakan ke key R2.');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 1 });

try {
  // 1) Referensi DB: semua lampiran proposal yang tercatat.
  const { rows } = await pool.query(
    `SELECT proposal_file_url FROM tenant_event_proposals
      WHERE proposal_file_url <> ''`,
  );
  const referenced = referencedKeySet(rows.map((r) => r.proposal_file_url), R2_PUBLIC_URL);
  console.log(`referensi DB : ${referenced.size} lampiran (${rows.length} baris)`);

  // 2) Daftar objek di prefix.
  const objects = await listR2Objects(PREFIX);
  const allBytes = objects.reduce((sum, o) => sum + (Number(o.size) || 0), 0);
  console.log(`objek R2     : ${objects.length} di ${PREFIX} (${formatBytes(allBytes)})`);

  // Pagar: bucket berisi objek tapi DB tidak mereferensikan satu pun biasanya
  // berarti DATABASE_URL menunjuk instance kosong/salah (bukan bucket penuh
  // sampah). Dengan --apply itu sama dengan menghapus SEMUA lampiran hidup.
  if (APPLY && objects.length > 0 && referenced.size === 0) {
    console.error('✗ dibatalkan: tidak ada satu pun referensi lampiran di DB, padahal bucket berisi objek.');
    console.error('  Periksa DATABASE_URL / R2_PUBLIC_URL. Jalankan dry-run dulu untuk melihat daftarnya.');
    process.exitCode = 1;
  } else {
    // 3) Saring orphan.
    const now = new Date();
    const { orphans, totalBytes } = selectOrphans(objects, referenced, now, MIN_AGE_MS);

    console.log(`orphan       : ${orphans.length} objek, ${formatBytes(totalBytes)} (lebih tua dari ${MIN_AGE_MS / 3_600_000} jam tanpa referensi)`);
    for (const o of orphans) {
      const umur = o.ageMs === null ? '?' : (o.ageMs / 3_600_000).toFixed(1);
      console.log(`  - ${o.key}  ${formatBytes(o.size)}  umur ${umur} jam  (${o.lastModified.toISOString()})`);
    }

    if (!orphans.length) {
      console.log('✓ tidak ada yang perlu dibersihkan.');
      process.exitCode = 0;
    } else if (!APPLY) {
      console.log(`\n[DRY-RUN] total ${orphans.length} objek / ${formatBytes(totalBytes)} akan dihapus dengan --apply.`);
    } else {
      // 4) Ringkasan SEBELUM eksekusi (wajib terlihat di log cron).
      console.log(`\n[APPLY] menghapus ${orphans.length} objek / ${formatBytes(totalBytes)} …`);
      let deleted = 0;
      let failed = 0;
      for (const o of orphans) {
        try {
          await deleteR2Key(o.key);
          deleted += 1;
          console.log(`  ✓ ${o.key}`);
        } catch (err) {
          failed += 1;
          console.error(`  ✗ ${o.key}: ${err.message}`);
        }
      }
      console.log(`\n${failed ? '⚠' : '✓'} selesai: ${deleted} dihapus, ${failed} gagal.`);
      if (failed) process.exitCode = 1;
    }
  }
} catch (err) {
  console.error(`✗ sweep gagal: ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
