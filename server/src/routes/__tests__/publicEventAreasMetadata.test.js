/**
 * GET /areas harus membawa metadata ruang yang sudah dikurasi admin.
 *
 * Regresi: kolom baru sempat hanya ditambahkan di admin (`SELECT *`) sehingga
 * landing tetap menerima `capacity`/`space_type` undefined meskipun form admin
 * sudah menyimpannya. Test ini mengunci kolom eksplisit di channel publik.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { areaRows: [], queries: [] };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      if (/FROM event_areas/i.test(sql)) return { rows: dbState.areaRows, rowCount: dbState.areaRows.length };
      return { rows: [], rowCount: 0 };
    }),
  },
}));

async function callAreas() {
  const { default: router } = await import('../public.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/areas' && l.route.methods.get,
  );
  if (!layer) throw new Error('route GET /areas tidak ditemukan');

  const req = { method: 'GET', url: '/areas', headers: {}, ip: '127.0.0.1', socket: {}, params: {}, query: {} };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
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

beforeEach(() => {
  dbState.areaRows = [];
  dbState.queries = [];
});

describe('GET /areas — metadata ruang publik', () => {
  it('mengirim capacity dan space_type area aktif', async () => {
    dbState.areaRows = [{
      id: 'era_1', name: 'Atrium', description: 'Area utama',
      cover_photo_url: '', sort_order: 0, is_active: true,
      capacity: 500, space_type: 'outdoor', created_at: '2026-12-03T00:00:00.000Z',
    }];

    const { status, body } = await callAreas();

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.areas[0]).toEqual(expect.objectContaining({
      capacity: 500,
      space_type: 'outdoor',
    }));
    const select = dbState.queries.find((q) => /FROM event_areas/i.test(q.sql));
    expect(select?.sql).toContain('capacity');
    expect(select?.sql).toContain('space_type');
  });
});
