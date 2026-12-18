/**
 * Tiket #37 — rate limit pada endpoint yang sebelumnya tidak dibatasi.
 *
 * Kontrak:
 *   - GET /instagram       → bucket 'instagram-read' 60/menit
 *   - POST /instagram-sync → bucket 'instagram-sync' 10/15 menit (ketat:
 *                            setiap hit memicu run-sync Apify berbayar)
 *   - /instagram-sync tetap butuh sesi admin (requireRole) — dibuktikan dengan
 *     layer chain, bukan dengan asumsi.
 *
 * Sengaja TIDAK ada limit di /event-og: rewrite `vercel.json` mengubah
 * /events/:id menjadi request server-side dari egress Vercel, jadi semua
 * pembaca sharing link akan berbagi satu bucket IP — rate limit di sana
 * akan mem-blok preview orang banyak (lihat catatan di tiket #37).
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const dbState = vi.hoisted(() => ({ rows: [], queries: [], error: null }));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql: String(sql), params: params || [] });
      if (dbState.error) throw dbState.error;
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
  },
}));

const RATE = vi.hoisted(() => ({ calls: [], block: false }));

vi.mock('../../lib/rateLimit.js', () => ({
  enforceRateLimit: vi.fn((req, res, bucket) => {
    RATE.calls.push(bucket);
    if (RATE.block) {
      res.status(429).json({ success: false, error: 'rate limited' });
      return false;
    }
    return true;
  }),
  clientIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: () => (_req, _res, next) => next(),
  };
});

const { default: router } = await import('../extra.js');

function layerFor(path, method) {
  const layer = router.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method],
  );
  if (!layer) throw new Error(`route ${method} ${path} tidak ditemukan`);
  return layer;
}

function makeReqRes(method, url, body) {
  const req = {
    method, url, body: body || {}, headers: {}, ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' }, params: {}, query: {},
    auth: { user: { id: 'u_admin', email: 'admin@example.com', role: 'admin' } },
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200, _body: null, _headers: {},
    status(code) { this.statusCode = code; return this; },
    json(p) { this._body = p; settle.resolve(); return this; },
    send(p) { this._body = p; settle.resolve(); return this; },
    setHeader(n, v) { this._headers[String(n).toLowerCase()] = v; return this; },
    getHeader(n) { return this._headers[String(n).toLowerCase()]; },
  };
  return { req, res, finished, settle };
}

async function dispatch(path, method, body) {
  const layer = layerFor(path, method);
  const { req, res, finished, settle } = makeReqRes(method, path, body);
  const chain = layer.route.stack.map((s) => s.handle);
  let i = 0;
  const step = (err) => {
    if (err) {
      // Emulasi error handler pusat (server/src/index.js): route kini menyerahkan
      // kegagalan DB ke `next(err)`, jadi harness harus meneruskannya seperti Express.
      const status = err?.code === 'DB_UNAVAILABLE' ? 503 : 500;
      res.status(status).json({ success: false, error: 'Terjadi kesalahan server. Coba lagi.' });
      return settle.resolve();
    }
    const fn = chain[i++];
    if (!fn) return settle.resolve();
    const out = fn(req, res, step);
    if (out && typeof out.then === 'function') out.then(() => {}, settle.reject);
  };
  step();
  await finished;
  return res;
}

describe('rate limit pada /instagram dan /instagram-sync', () => {
  it('GET /instagram memanggil enforceRateLimit dengan bucket instagram-read', async () => {
    RATE.calls.length = 0;
    const res = await dispatch('/instagram', 'get');
    expect(RATE.calls).toContain('instagram-read');
    expect(res.statusCode).toBe(200);
  });

  it('POST /instagram-sync: rate limit ketat dipanggil, route tetap ber-role-guard admin', async () => {
    RATE.calls.length = 0;
    RATE.block = true;
    const res = await dispatch('/instagram-sync', 'post', { urls: ['https://instagram.com/p/x/'] });
    expect(RATE.calls).toContain('instagram-sync');
    expect(res.statusCode).toBe(429);
    RATE.block = false;
    // Sesi admin tetap wajib: dalam source, route diawali requireRole sebelum
    // middleware rate limit (mock di file ini mengganti guard jadi passthrough,
    // jadi bukti diambil dari source, bukan dari handle hasil mock).
    const layer = layerFor('/instagram-sync', 'post');
    expect(layer.route.stack.length).toBeGreaterThan(1);
    const source = readFileSync(new URL('../extra.js', import.meta.url), 'utf8');
    expect(source).toMatch(/router\.post\('\/instagram-sync',\s*requireRole\(\['superadmin',\s*'admin'\]\)/);
  });

  it('429 dari rate limit menghentikan handler (Apify tidak dipanggil)', async () => {
    RATE.calls.length = 0;
    RATE.block = true;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await dispatch('/instagram-sync', 'post', { urls: ['https://instagram.com/p/x/'] });
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    RATE.block = false;
  });

  it('/event-og tidak dibatasi per-IP (egress Vercel bersama)', () => {
    const layer = layerFor('/event-og', 'get');
    expect(layer.route.stack).toHaveLength(1); // handler async, tanpa middleware
  });
});

describe('P1-3 & P1-10c — /directory Cache-Control & /sponsor-leads guard event publik', () => {
  afterEach(() => {
    RATE.block = false;
    dbState.error = null;
  });
  it('GET /directory TIDAK memasang Cache-Control public saat 429 atau 500', async () => {
    RATE.block = true;
    const r429 = await dispatch('/directory', 'get');
    expect(r429.statusCode).toBe(429);
    expect(r429._headers['cache-control']).toBeUndefined();
    RATE.block = false;

    dbState.error = new Error('db down');
    const r500 = await dispatch('/directory', 'get');
    expect(r500.statusCode).toBe(500);
    expect(r500._headers['cache-control']).toBeUndefined();
    dbState.error = null;

    dbState.rows = [];
    const r200 = await dispatch('/directory', 'get');
    expect(r200.statusCode).toBe(200);
    expect(r200._headers['cache-control']).toContain('s-maxage=60');
  });

  it('POST /sponsor-leads menolak event draft atau sudah berlalu tanpa INSERT', async () => {
    dbState.queries.length = 0;
    dbState.rows = [];
    const res = await dispatch('/sponsor-leads', 'post', {
      eventId: 'evt_draft',
      companyName: 'PT Sponsor Uji',
      contactName: 'Andi',
      phone: '081234567890',
    });
    expect(res.statusCode).toBe(400);
    expect(res._body.success).toBe(false);
    expect(dbState.queries.some((q) => q.sql.includes("status <> 'draft'"))).toBe(true);
    expect(dbState.queries.some((q) => q.sql.includes('INSERT INTO sponsor_leads'))).toBe(false);
  });
});
