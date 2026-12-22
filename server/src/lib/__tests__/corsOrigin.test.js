import { describe, expect, it } from 'vitest';

import { buildOriginMatcher, corsOptions, mutationOriginGuard } from '../corsOrigin.js';

// Whitelist produksi 2026-10-16 (lihat deploy/vps/README-DEPLOY.md §3).
const PROD = [
  'https://www.metmalcommunityspace.web.id',
  'https://metmalcommunityspace.web.id',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://localhost:5198',
  'https://metmal-community-*-andy-safiis-projects.vercel.app',
].join(',');

describe('buildOriginMatcher — origin produksi', () => {
  const allowed = buildOriginMatcher(PROD);

  it('meloloskan request tanpa Origin (same-origin, curl, healthcheck docker)', () => {
    // Compose healthcheck menembak /api/v1/events tanpa Origin — regresi di sini
    // membuat container api sehat-terlihat-sakit.
    expect(allowed(undefined)).toBe(true);
    expect(allowed('')).toBe(true);
  });

  it('mencocokkan entri daftar secara persis', () => {
    expect(allowed('https://www.metmalcommunityspace.web.id')).toBe(true);
    expect(allowed('https://metmalcommunityspace.web.id')).toBe(true);
    expect(allowed('http://localhost:5173')).toBe(true);
    expect(allowed('http://127.0.0.1:5173')).toBe(true);
    // `localhost` dan `127.0.0.1` adalah origin BERBEDA bagi browser.
    expect(allowed('http://localhost:5173.evil.com')).toBe(false);
    expect(allowed('http://localhost:51730')).toBe(false);
  });

  it('mencocokkan pola glob beranchor untuk hostname deployment Vercel', () => {
    expect(allowed('https://metmal-community-h2ba13egn-andy-safiis-projects.vercel.app')).toBe(true);
    expect(allowed('https://metmal-community-main-andy-safiis-projects.vercel.app')).toBe(true);
  });

  it('menolak host yang hanya mirip dengan pola', () => {
    // Tanpa slug tim: project `vercel.app` milik akun lain.
    expect(allowed('https://metmal-community-evil.vercel.app')).toBe(false);
    // Slug tim dipakai sebagai awalan domain asing / tanpa prefix project.
    expect(allowed('https://metmal-community-x-andy-safiis-projects.vercel.app.evil.com')).toBe(false);
    expect(allowed('https://evil-andy-safiis-projects.vercel.app')).toBe(false);
    expect(allowed('https://xmetmal-community-x-andy-safiis-projects.vercel.app')).toBe(false);
    expect(allowed('https://evil.example.com')).toBe(false);
  });

  it('menerima lebih dari satu pola dan entri eksak bercampur', () => {
    const mixed = buildOriginMatcher('https://a.example.com,https://*-slug.vercel.app,http://localhost:3000');
    expect(mixed('https://a.example.com')).toBe(true);
    expect(mixed('https://pr-7-slug.vercel.app')).toBe(true);
    expect(mixed('http://localhost:3000')).toBe(true);
    expect(mixed('https://b.example.com')).toBe(false);
  });
});

describe('buildOriginMatcher — tanpa konfigurasi', () => {
  it('default-deny untuk request lintas-origin ber-browser', () => {
    const empty = buildOriginMatcher('');
    const blank = buildOriginMatcher('   ,  ,');

    expect(empty('https://www.metmalcommunityspace.web.id')).toBe(false);
    expect(blank('https://www.metmalcommunityspace.web.id')).toBe(false);
    // Tanpa Origin tetap lolos supaya nginx/curl/healthcheck tidak ikut kena.
    expect(empty(undefined)).toBe(true);
  });
});

// ─── corsOptions: tidak pernah ACAO '*' saat credentials ──────────────
describe('corsOptions', () => {
  const allowed = buildOriginMatcher(PROD);

  it('meloloskan origin allowlist (dipantulkan, bukan *)', () => {
    let result;
    corsOptions(allowed).origin('https://www.metmalcommunityspace.web.id', (err, value) => {
      result = { err, value };
    });
    expect(result.err).toBeNull();
    expect(result.value).toBe(true);
  });

  it('origin asing → error 403, bukan ACAO *', () => {
    let result;
    corsOptions(allowed).origin('https://evil.example.com', (err, value) => {
      result = { err, value };
    });
    expect(result.err).toBeInstanceOf(Error);
    expect(result.err.status).toBe(403);
    expect(result.value).toBeFalsy();
  });

  it('credentials true dan tidak memakai origin "*" statis', () => {
    expect(corsOptions(allowed).credentials).toBe(true);
    expect(corsOptions(allowed).origin).not.toBe('*');
  });
});

// ─── mutationOriginGuard: Origin/Referer wajib cocok untuk MUTASI ──────
describe('mutationOriginGuard', () => {
  const guard = mutationOriginGuard(buildOriginMatcher(PROD));

  function run(method, headers) {
    const req = { method, headers };
    const res = {
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
    let nextCalled = false;
    guard(req, res, () => { nextCalled = true; });
    return { nextCalled, status: res.statusCode, body: res.body };
  }

  it('POST dengan Origin allowlist → lanjut', () => {
    const out = run('POST', { origin: 'https://www.metmalcommunityspace.web.id' });
    expect(out.nextCalled).toBe(true);
    expect(out.status).toBe(200);
  });

  it('POST dengan Origin pola Vercel yang cocok → lanjut', () => {
    const out = run('POST', { origin: 'https://metmal-community-h2ba13egn-andy-safiis-projects.vercel.app' });
    expect(out.nextCalled).toBe(true);
  });

  it('POST dengan Origin asing → 403 tanpa lanjut', () => {
    const out = run('POST', { origin: 'https://evil.example.com' });
    expect(out.nextCalled).toBe(false);
    expect(out.status).toBe(403);
    expect(out.body.success).toBe(false);
  });

  it('POST dengan Origin "null" → 403 (sandbox/file:// bukan origin allowlist)', () => {
    const out = run('POST', { origin: 'null' });
    expect(out.nextCalled).toBe(false);
    expect(out.status).toBe(403);
  });

  it('Origin tidak ada + Referer asing → 403', () => {
    const out = run('POST', { referer: 'https://evil.example.com/halaman' });
    expect(out.nextCalled).toBe(false);
    expect(out.status).toBe(403);
  });

  it('Origin tidak ada + Referer allowlist → lanjut', () => {
    const out = run('POST', { referer: 'https://www.metmalcommunityspace.web.id/dashboard' });
    expect(out.nextCalled).toBe(true);
  });

  it('Origin tidak ada + Referer tidak bisa diparse → 403', () => {
    const out = run('POST', { referer: 'bukan url' });
    expect(out.nextCalled).toBe(false);
    expect(out.status).toBe(403);
  });

  it('tanpa Origin dan Referer (curl, healthcheck) → lanjut', () => {
    expect(run('POST', {}).nextCalled).toBe(true);
    expect(run('POST', {}).status).toBe(200);
  });

  it('Origin menang atas Referer: Origin asing + Referer allowlist → 403', () => {
    const out = run('POST', {
      origin: 'https://evil.example.com',
      referer: 'https://www.metmalcommunityspace.web.id/x',
    });
    expect(out.nextCalled).toBe(false);
    expect(out.status).toBe(403);
  });

  it('request GET tidak diperiksa (hanya mutasi)', () => {
    const out = run('GET', { origin: 'https://evil.example.com' });
    expect(out.nextCalled).toBe(true);
  });

  it('PUT/PATCH/DELETE juga diperiksa', () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const out = run(method, { origin: 'https://evil.example.com' });
      expect(out.nextCalled, method).toBe(false);
      expect(out.status, method).toBe(403);
    }
  });
});
