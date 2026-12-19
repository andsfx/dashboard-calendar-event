/**
 * `POST /drafts` (pensiun, A-001) dan `GET /settings/:key`.
 *
 * Yang dikunci di sini:
 *   1. `POST /drafts` publik sudah ditutup: selalu 410 Gone tanpa menyentuh DB.
 *   2. `GET /settings/:key` hanya membuka key yang dikonsumsi halaman publik,
 *      bukan pembaca JSONB generik untuk SELURUH isi `site_settings`.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], queries: [] };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
  },
}));

/** Dispatch ke chain route Express; `path` + method menentukan layer. */
async function call(method, path, body = undefined, query = {}, params = {}) {
  const { default: router } = await import('../public.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method.toLowerCase()],
  );
  if (!layer) throw new Error(`route ${method} ${path} tidak ditemukan`);

  const req = {
    method,
    url: path,
    body: method === 'POST' ? body : undefined,
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params,
    query,
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    send(payload) { this._body = payload; settle.resolve(); return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
  };

  const chain = layer.route.stack.map((s) => s.handle);
  let i = 0;
  const step = (err) => {
    if (err) return settle.reject(err);
    const fn = chain[i++];
    if (!fn) return settle.resolve();
    const out = fn(req, res, step);
    if (out && typeof out.then === 'function') out.then(() => {}, settle.reject);
  };
  step();
  await finished;
  return { status: res.statusCode, body: res._body };
}

const VALID_DRAFT = { acara: 'Bazar Ramadan', date_str: '2026-05-03' };

beforeEach(() => {
  dbState.rows = [];
  dbState.queries = [];
});

describe('POST /drafts — sudah dipensiunkan (A-001)', () => {
  it('membalas 410 Gone tanpa menulis ke database', async () => {
    const { status, body } = await call('POST', '/drafts', VALID_DRAFT);

    expect(status).toBe(410);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/\/daftar/);
    expect(dbState.queries).toHaveLength(0);
  });
});

describe('GET /settings/:key — allowlist key publik', () => {
  const ALLOWED = ['featured_upcoming_event_ids', 'hero_image', 'instagram_cache', 'instagram_posts'];

  it('mengembalikan nilai untuk key yang diizinkan', async () => {
    dbState.rows = [{ value: ['url-1'] }];
    for (const key of ALLOWED) {
      const { status, body } = await call('GET', '/settings/:key', undefined, {}, { key });
      expect(status, key).toBe(200);
      expect(body.data).toEqual(['url-1']);
    }
  });

  it('404 untuk key di luar allowlist tanpa menyentuh DB', async () => {
    const { status } = await call('GET', '/settings/:key', undefined, {}, { key: 'app_config' });
    expect(status).toBe(404);
    expect(dbState.queries).toHaveLength(0);
  });
});
