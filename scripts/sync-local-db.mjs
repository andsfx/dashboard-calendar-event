#!/usr/bin/env node
/**
 * Sinkronisasi SATU ARAH: snapshot database produksi (VPS) -> Postgres lokal.
 *
 * Kenapa satu arah: aplikasi lokal tidak pernah menulis ke produksi. Membaca
 * produksi aman (pg_dump hanya SELECT); semua tulis tetap di container lokal.
 *
 * Pakai:
 *   node scripts/sync-local-db.mjs
 *
 * Prasyarat (lihat docs/agents/vps-db-access.md):
 *   - alias SSH `medprom` aktif, stack `metmal` jalan di VPS
 *   - container lokal `metmal-local-postgres` (port 55432) sudah dibuat
 *   - `.env.development.local` berisi DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD
 *
 * Hasil: schema + data lokal identik dengan produksi saat dump dibuat, lalu
 * akun development (`ADMIN_EMAIL`) dipastikan ada dengan password lokal.
 */
import 'dotenv/config';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Kredensial lokal dibaca langsung dari file ini, bukan dari presedensi env
// proses: `.env` root juga punya ADMIN_PASSWORD (legacy) dan nilainya bisa
// menang tergantung lingkungan shell. File ini adalah sumber kebenaran.
const LOCAL_ENV = resolve(process.cwd(), '.env.development.local');
const localEnv = parseEnvFile(LOCAL_ENV);

const DATABASE_URL = localEnv.DATABASE_URL || process.env.DATABASE_URL || '';
const ADMIN_EMAIL = localEnv.ADMIN_EMAIL || process.env.ADMIN_EMAIL || '';
const ADMIN_PASSWORD = localEnv.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '';
const ADMIN_NAME = localEnv.ADMIN_NAME || process.env.ADMIN_NAME || 'MetmalLocalDev';
const CONTAINER = process.env.LOCAL_PG_CONTAINER || 'metmal-local-postgres';
const SSH_HOST = process.env.PROD_SSH_HOST || 'medprom';
const REMOTE_DIR = process.env.PROD_DIR || '/opt/metmal/deploy/vps';
const DUMP_PATH = resolve(process.cwd(), '.deploy/prod-snapshot.dump');

function parseEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;
    const eq = text.indexOf('=');
    if (eq < 0) continue;
    out[text.slice(0, eq).trim()] = text.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

/** Tolak apa pun yang bukan database lokal — mencegah restore ke produksi. */
function assertLocalDatabase(url) {
  if (!url) fail('DATABASE_URL kosong. Isi .env.development.local lebih dulu.');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    fail('DATABASE_URL tidak bisa dibaca sebagai URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || parsed.search || parsed.hash) {
    fail('DATABASE_URL harus berupa URL Postgres lokal tanpa parameter query atau fragmen.');
  }
  const host = parsed.hostname === '[::1]' ? '::1' : parsed.hostname;
  if (host === '::1') {
    fail('DATABASE_URL IPv6 belum didukung untuk akun development. Gunakan 127.0.0.1.');
  }
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    fail(`DATABASE_URL menunjuk "${host}", bukan database lokal. Sync dibatalkan.`);
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const user = decodeURIComponent(parsed.username);
  if (database !== 'metmal_local' || user !== 'metmal_local') {
    fail('DATABASE_URL harus memakai database dan user metmal_local sesuai target restore.');
  }
  parsed.port ||= '5432';
  return { host, port: parsed.port, database, user, url: parsed.href };
}

function withoutEnvKeys(env, keys) {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !keys.includes(key.toUpperCase())));
}

function inspectDocker(args, env, label) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('docker', args, { env });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk.toString(); });
    child.stderr.on('data', () => {});
    const failed = () => reject(new Error(label + ' tidak bisa diperiksa.'));
    child.on('error', failed);
    child.on('close', (code) => code === 0 ? resolvePromise(out) : failed());
  });
}

async function localDocker() {
  const env = { ...process.env };
  const context = process.env.DOCKER_CONTEXT;
  let endpoint = process.env.DOCKER_HOST;
  if (context || !endpoint) {
    const args = ['context', 'inspect', ...(context ? [context] : []), '--format', '{{json .Endpoints.docker.Host}}'];
    const raw = await inspectDocker(args, env, 'Context Docker');
    try {
      endpoint = JSON.parse(raw);
    } catch {
      fail('Endpoint Docker lokal tidak bisa dibaca. Sync dibatalkan.');
    }
  }

  const unixSocket = typeof endpoint === 'string' && /^unix:\/\/\/(?!\/)[^?#\u0000]+$/.test(endpoint);
  const namedPipe = typeof endpoint === 'string' && /^npipe:\/{4}\.\/pipe\/[^/\\?#\u0000]+$/.test(endpoint);
  if (!unixSocket && !namedPipe) {
    fail('Endpoint Docker harus berupa socket Unix atau named pipe lokal. SSH/TCP ditolak.');
  }

  // Endpoint yang diperiksa tetap dipakai meski context aktif berubah saat dump berjalan.
  const pinnedEnv = withoutEnvKeys(env, ['DOCKER_CONTEXT', 'DOCKER_HOST']);
  return (args, options = {}) => spawn('docker', ['--host', endpoint, ...args], { ...options, env: pinnedEnv });
}

/**
 * Restore berjalan lewat `docker exec` ke ID container yang diperiksa.
 * Tanpa pemeriksaan ini, guard URL hanya menjamin niat, bukan target tulis.
 * Cocokkan label, binding port, dan database/user container dengan URL lokal.
 */
async function assertLocalContainer(docker, container, target) {
  const raw = await new Promise((resolvePromise, reject) => {
    const child = docker(['inspect', '--format', '{{json .}}', container]);
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => { out += chunk.toString(); });
    child.stderr.on('data', (chunk) => { err += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) return resolvePromise(out);
      reject(new Error(`container "${container}" tidak bisa diperiksa${err ? `: ${err.trim()}` : ''}`));
    });
  });

  const info = JSON.parse(raw);
  if (!/^[a-f0-9]{64}$/.test(info.Id ?? '') || (/^[a-f0-9]{64}$/.test(container) && info.Id !== container)) {
    fail('ID container lokal tidak sah atau berubah. Sync dibatalkan.');
  }
  const labels = info.Config?.Labels ?? {};
  if (labels.app !== 'metmal-local') {
    fail(`container "${container}" bukan objek lokal (label app=metmal-local tidak ada). Sync dibatalkan.`);
  }

  const bindings = info.NetworkSettings?.Ports?.['5432/tcp'] ?? [];
  if (bindings.some((b) => !['127.0.0.1', '::1'].includes(b.HostIp))) {
    fail('Container Postgres memiliki binding di luar loopback. Sync dibatalkan.');
  }
  const localBinding = bindings.find((b) => (
    b.HostIp === '127.0.0.1' && String(b.HostPort) === target.port
  ));
  if (!localBinding) {
    fail(`container "${container}" tidak memetakan port ${target.port} ke host loopback IPv4. Sync dibatalkan.`);
  }

  const env = Object.fromEntries((info.Config?.Env ?? []).map((line) => {
    const i = line.indexOf('=');
    return i < 0 ? [line, ''] : [line.slice(0, i), line.slice(i + 1)];
  }));
  if (env.POSTGRES_DB !== target.database || env.POSTGRES_USER !== target.user) {
    fail(
      `container "${container}" memakai database/user "${env.POSTGRES_DB}/${env.POSTGRES_USER}", `
      + `bukan "${target.database}/${target.user}" dari DATABASE_URL. Sync dibatalkan.`,
    );
  }
  const adminUrl = new URL(target.url);
  adminUrl.hostname = localBinding.HostIp;
  return { id: info.Id, adminUrl: adminUrl.href };
}

function fail(message) {
  throw new Error(message);
}

function run(command, args, { pipeTo = null, label }) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args);
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    const finished = pipeTo
      ? new Promise((done) => {
          child.stdout.pipe(pipeTo);
          pipeTo.on('finish', done);
          pipeTo.on('error', reject);
        })
      : Promise.resolve();
    child.stdout.on('data', () => {}); // keep the pipe flowing even if unused
    child.on('close', async (code) => {
      await finished;
      if (code === 0) return resolvePromise();
      reject(new Error(`${label} keluar dengan kode ${code}${stderr ? `: ${stderr.trim()}` : ''}`));
    });
  });
}

function localPostgresArgs(container, command, args) {
  // Hapus PGHOSTADDR/PGSERVICE dan env lain agar libpq tetap memakai socket ini.
  return [
    'exec', '-i', container, 'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin',
    command, '-h', '/var/run/postgresql', '-p', '5432', '-U', 'metmal_local', '-d', 'metmal_local', ...args,
  ];
}

function queryLocal(docker, container, sql) {
  const child = docker(localPostgresArgs(container, 'psql', ['-X', '-Atc', sql]));
  let out = '';
  child.stdout.on('data', (chunk) => { out += chunk.toString(); });
  return new Promise((resolvePromise, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolvePromise(out.trim()) : reject(new Error(`psql lokal keluar ${code}`))));
  });
}

export async function main() {
  const target = assertLocalDatabase(DATABASE_URL);
  const docker = await localDocker();
  const container = await assertLocalContainer(docker, CONTAINER, target);
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    fail('ADMIN_EMAIL / ADMIN_PASSWORD belum ada di .env.development.local.');
  }

  mkdirSync(resolve(process.cwd(), '.deploy'), { recursive: true });

  console.log('[1/4] Mengambil snapshot produksi (read-only)...');
  const dumpStream = createWriteStream(DUMP_PATH);
  const remote = `cd ${REMOTE_DIR} && docker compose exec -T postgres pg_dump -U metmal -d metmal -Fc --no-owner --no-privileges`;
  await run('ssh', ['-o', 'BatchMode=yes', SSH_HOST, remote], { pipeTo: dumpStream, label: 'pg_dump produksi' });
  const size = statSync(DUMP_PATH).size;
  if (size === 0) fail('dump kosong.');
  console.log(`      ${(size / 1024).toFixed(0)} KB -> .deploy/prod-snapshot.dump`);

  console.log('[2/4] Memutus koneksi aplikasi lokal (jika ada)...');
  await queryLocal(docker, container.id, "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'metmal_local' AND pid <> pg_backend_pid()").catch(() => {});

  console.log('[3/4] Restore ke Postgres lokal (--clean --if-exists)...');
  const log = [];
  const restore = docker(localPostgresArgs(container.id, 'pg_restore', ['--clean', '--if-exists', '--no-owner', '--no-privileges']), { stdio: ['pipe', 'pipe', 'pipe'] });
  createReadStream(DUMP_PATH).pipe(restore.stdin);
  restore.stdout.on('data', (chunk) => log.push(chunk.toString()));
  restore.stderr.on('data', (chunk) => log.push(chunk.toString()));
  const code = await new Promise((r) => restore.on('close', r));
  const notices = log.join('').trim();
  // pg_restore membalas 0; peringatan "does not exist, skipping" normal untuk restore bersih.
  if (code !== 0) fail(`pg_restore keluar ${code}\n${notices}`);
  console.log('      selesai');

  console.log('[4/4] Memastikan akun development punya password lokal...');
  // Snapshot produksi tidak punya akun dev → buat; kalau sudah ada → reset.
  const createAdmin = async (extraArgs) => {
    await assertLocalContainer(docker, container.id, target);
    return new Promise((resolvePromise, reject) => {
      const child = spawn(process.execPath, ['server/scripts/create-admin.mjs', ADMIN_EMAIL, '', ADMIN_NAME, ...extraArgs], {
        stdio: ['ignore', 'ignore', 'ignore'],
        env: {
          ...withoutEnvKeys(process.env, ['DOTENV_CONFIG_PATH', 'DOTENV_CONFIG_OVERRIDE', 'DATABASE_URL', 'ADMIN_PASSWORD']),
          DOTENV_CONFIG_PATH: LOCAL_ENV, DOTENV_CONFIG_OVERRIDE: '',
          DATABASE_URL: container.adminUrl, ADMIN_PASSWORD,
        },
      });
      child.on('error', reject);
      child.on('close', (c) => resolvePromise(c === 0));
    });
  };
  if (!(await createAdmin([])) && !(await createAdmin(['--reset']))) {
    fail(`create-admin gagal untuk ${ADMIN_EMAIL}`);
  }

  const counts = await queryLocal(docker, container.id,
    "SELECT 'events=' || (SELECT count(*) FROM events) || ' users=' || (SELECT count(*) FROM users) || ' surveys=' || (SELECT count(*) FROM tenant_event_surveys) || ' registrations=' || (SELECT count(*) FROM community_registrations)",
  );
  console.log(`OK: database lokal sinkron dengan snapshot produksi — ${counts}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`GAGAL: ${err.message}`);
    process.exitCode = 1;
  });
}
