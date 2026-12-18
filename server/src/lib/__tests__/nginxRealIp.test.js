/**
 * Kontrak nginx.conf — real_ip_header WAJIB membaca X-Real-IP (kiriman
 * Caddy yang sudah dimurnikan dari Cloudflare), BUKAN X-Forwarded-For.
 *
 * Regresi 2026-11-07: `real_ip_header X-Forwarded-For` dengan daftar trusted
 * [loopback, 172.19.0.1] membuat $remote_addr = IP edge Cloudflare yang
 * berotasi (~178 unik), sehingga rate-limit per-IP di backend (rateLimit.js)
 * terpecah jadi banyak bucket — satu penyerang lolos throttle brute-force,
 * DAN pengunjung sah dari edge yang sama berbagi satu bucket (429 acak).
 *
 * Test ini gagal lebih dulu bila seseorang mengembalikan header ke XFF.
 *
 * @vitest-environment node
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../..');
const CONF = resolve(ROOT, 'deploy/vps/nginx.conf');
const conf = readFileSync(CONF, 'utf8');

describe('nginx.conf — real_ip_header harus membaca X-Real-IP dari Caddy', () => {
  it('memakai real_ip_header X-Real-IP, bukan X-Forwarded-For', () => {
    expect(conf).toMatch(/^\s*real_ip_header\s+X-Real-IP\s*;/m);
    expect(conf).not.toMatch(/^\s*real_ip_header\s+X-Forwarded-For\s*;/m);
  });

  it('tetap membatasi trust ke loopback + gateway compose saja', () => {
    // Caddy adalah satu-satunya hop yang meneruskan header X-Real-IP yang
    // sudah murni; memperluas trust (mis. 172.16/12) akan membuka spoof.
    expect(conf).toMatch(/set_real_ip_from\s+127\.0\.0\.1\/32/);
    expect(conf).toMatch(/set_real_ip_from\s+172\.19\.0\.1\/32/);
    expect(conf).not.toMatch(/set_real_ip_from\s+172\.16\/12/);
  });
});

describe('kontrak keamanan & operasional deploy + schema (Gelombang 2)', () => {
  it('nginx.conf tidak menimpa 404 /event-og jadi 200, memasang server_tokens off, CSP, dan header keamanan /api/v1/', () => {
    expect(conf).toMatch(/^\s*server_tokens\s+off\s*;/m);
    expect(conf).toMatch(/Content-Security-Policy/);
    const ogBlock = conf.match(/location ~ \^\/events\/\(\[\^\/\]\+\)\/\?\$ \{[\s\S]*?\n\s*\}/)?.[0] || '';
    expect(ogBlock).toContain('proxy_set_header X-Real-IP $remote_addr;');
    expect(ogBlock).not.toMatch(/error_page\s+404\b/);
    const apiBlock = conf.match(/location \/api\/v1\/ \{[\s\S]*?\n\s*\}/)?.[0] || '';
    expect(apiBlock).toContain('X-Content-Type-Options');
    expect(apiBlock).toContain('Strict-Transport-Security');
  });

  it('docker-compose.yml memakai hash package-lock.json, healthcheck /healthz, dan meneruskan 3 env runtime', () => {
    const compose = readFileSync(resolve(ROOT, 'deploy/vps/docker-compose.yml'), 'utf8');
    expect(compose).toContain('package-lock.json');
    expect(compose).toContain('.lock-hash');
    expect(compose).toContain('http://127.0.0.1:3001/healthz');
    expect(compose).not.toContain('http://127.0.0.1:3001/api/v1/events');
    expect(compose).toContain('DB_POOL_MAX:');
    expect(compose).toContain('TRUSTED_PROXY_CIDRS:');
    expect(compose).toContain('SPA_SHELL_URL:');
  });

  it('vercel.json tidak punya cache 1 tahun /dist/(.*), memakai /events/:id tunggal, dan memasang CSP', () => {
    const vercel = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8'));
    expect(vercel.rewrites.some((r) => r.source === '/events/:id')).toBe(true);
    expect(vercel.rewrites.some((r) => r.source === '/events/:id+')).toBe(false);
    expect(vercel.headers.some((h) => h.source === '/dist/(.*)')).toBe(false);
    const rootHeaders = vercel.headers.find((h) => h.source === '/(.*)')?.headers || [];
    expect(rootHeaders.some((h) => h.key === 'Content-Security-Policy')).toBe(true);
  });

  it('backup.sh memakai umask 077, chmod 700, dan memvalidasi gunzip -t sebelum mv', () => {
    const backup = readFileSync(resolve(ROOT, 'deploy/vps/backup.sh'), 'utf8');
    expect(backup).toMatch(/^\s*umask\s+077\b/m);
    expect(backup).toContain('chmod 700 "$BACKUP_DIR"');
    const gunzipIdx = backup.indexOf('gunzip -t "$out.tmp.gz"');
    const mvIdx = backup.indexOf('mv "$out.tmp.gz" "$out"');
    expect(gunzipIdx).toBeGreaterThan(-1);
    expect(mvIdx).toBeGreaterThan(gunzipIdx);
  });

  it('schema.sql menyertakan 16 seed tenant_participation_options dan repair draft mengecualikan publish_draft', () => {
    const schema = readFileSync(resolve(ROOT, 'server/schema.sql'), 'utf8');
    expect(schema).toContain('INSERT INTO tenant_participation_options');
    expect(schema).toContain("'booth_scheme', 'solo'");
    expect(schema).toContain("'booth_size', 'custom'");
    const repair = readFileSync(resolve(ROOT, 'server/migrations/2026-10-31-draft-lifecycle-repair.sql'), 'utf8');
    expect(repair).toContain("al.action = 'publish_draft'");
  });

  it('public/screenshots/ tidak ada lagi di webroot publik (dipindah ke docs/screenshots/)', () => {
    expect(existsSync(resolve(ROOT, 'public/screenshots'))).toBe(false);
    expect(existsSync(resolve(ROOT, 'docs/screenshots/landing-hero.png'))).toBe(true);
  });
});