/**
 * `GET /letters/:id` publik: surat ter-generate yang dibagikan EO.
 *
 * Kontrak yang dikunci:
 *   - respons membawa `X-Robots-Tag: noindex, nofollow` (tautan surat memuat
 *     PII dan tidak boleh masuk indeks mesin pencari) — termasuk saat 404,
 *     karena header dipasang sebelum query;
 *   - hanya kolom terbatas yang di-SELECT (tanpa PII pembuat);
 *   - status selain 'active' tersaring di SQL (404), bukan dikirim.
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

/** Dispatch ke chain route Express; header respons dicatat di `headers`. */
async function callLetter(params = { id: 'ltr_1' }) {
  const { default: router } = await import('../public.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/letters/:id' && l.route.methods.get,
  );
  if (!layer) throw new Error('route GET /letters/:id tidak ditemukan');

  const headers = {};
  const req = {
    method: 'GET',
    url: '/letters/ltr_1',
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params,
    query: {},
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    setHeader(name, value) { headers[name.toLowerCase()] = value; return this; },
    getHeader(name) { return headers[name.toLowerCase()]; },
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
  return { status: res.statusCode, body: res._body, headers };
}

beforeEach(() => {
  dbState.rows = [];
  dbState.queries = [];
});

describe('GET /letters/:id', () => {
  it('200 membawa X-Robots-Tag noindex, nofollow', async () => {
    dbState.rows = [{ id: 'ltr_1', letter_data: {}, status: 'active' }];
    const { status, headers } = await callLetter();
    expect(status).toBe(200);
    expect(headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('404 (surat tidak ada / non-aktif) tetap membawa X-Robots-Tag', async () => {
    const { status, headers } = await callLetter();
    expect(status).toBe(404);
    expect(headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('hanya memilih kolom terbatas dan menyaring status active di SQL', async () => {
    dbState.rows = [{ id: 'ltr_1', letter_data: {}, status: 'active' }];
    await callLetter({ id: 'ltr_1' });
    const q = dbState.queries[0];
    expect(q.sql).toMatch(/FROM generated_letters WHERE id = \$1 AND status = 'active'/);
    expect(q.sql).not.toMatch(/created_by|password|email/i);
    expect(q.params).toEqual(['ltr_1']);
  });
});
