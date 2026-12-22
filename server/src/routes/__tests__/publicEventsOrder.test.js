/**
 * Bentuk SQL `GET /events` — batas halaman + urutan upcoming-first harus aman
 * untuk `date_str` TEXT legacy (non-ISO) dan memakai hari ini Asia/Jakarta.
 *
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';

const dbState = { queries: [], rows: [] };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql: String(sql), params: params || [] });
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
  },
}));

async function callEvents(query = {}) {
  const { default: router } = await import('../public.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/events' && l.route.methods.get,
  );
  if (!layer) throw new Error('route GET /events tidak ditemukan');
  const req = { method: 'GET', url: '/events', headers: {}, ip: '127.0.0.1', socket: {}, params: {}, query };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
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

describe('GET /events — order + limit aman', () => {
  it('memakai helper safeDate, bukan cast/CURRENT_DATE mentah, dan mengikat hari ini WIB', async () => {
    dbState.queries.length = 0;
    const { status } = await callEvents({ limit: '10', offset: '5' });
    expect(status).toBe(200);
    const query = dbState.queries.find((q) => q.sql.includes('FROM events'));
    expect(query).toBeTruthy();
    expect(query.sql).toContain("CASE WHEN date_str ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN to_date(date_str, 'YYYY-MM-DD') END");
    expect(query.sql).not.toContain('CURRENT_DATE');
    expect(query.sql).toMatch(/LIMIT \$1 OFFSET \$2/);
    expect(query.params[0]).toBe(10);
    expect(query.params[1]).toBe(5);
    expect(query.params[2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('mengurutkan event mendatang lebih dulu sebelum arsip', async () => {
    dbState.queries.length = 0;
    await callEvents();
    const query = dbState.queries.find((q) => q.sql.includes('FROM events'));
    expect(query.sql).toMatch(/ORDER BY[\s\S]*THEN 0[\s\S]*THEN 1[\s\S]*ELSE 2[\s\S]*END/);
    expect(query.sql).toMatch(/END ASC/);
    expect(query.sql).toMatch(/END DESC/);
  });
});
