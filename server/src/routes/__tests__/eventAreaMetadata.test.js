/**
 * Metadata ruang `event_areas` — validasi dan whitelist server.
 *
 * Yang dikunci:
 *   - `capacity` harus bilangan bulat 1..2147483647 (nullable), BUKAN string
 *     yang dikoersi diam-diam.
 *   - `space_type` hanya 'indoor'/'outdoor' (nullable), case-sensitive.
 *   - Nilai valid benar-benar masuk kolom whitelist create/update.
 *   - Nilai null mengosongkan metadata; key yang tidak dikirim tidak diubah.
 *   - Key asing tetap dibuang oleh AREA_COLUMNS meski zod `.passthrough()`.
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

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

async function callAction(action, body = {}) {
  const { default: router } = await import('../admin.js');
  const req = {
    method: 'POST',
    url: `/${action}`,
    body: { action, ...body },
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params: { action },
    query: {},
    auth: { user: { id: 'u1', email: 'admin@example.com', role: 'admin' } },
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    cookie() { return this; },
    clearCookie() { return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
  };

  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/:action' && l.route.methods.post,
  );
  if (!layer) throw new Error('route /:action tidak ditemukan');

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

function areaQueries() {
  return dbState.queries.filter((q) => /(?:INSERT INTO|UPDATE)\s+event_areas/i.test(q.sql));
}

beforeEach(() => {
  dbState.rows = [];
  dbState.queries = [];
});

describe('createEventArea — metadata divalidasi sebelum SQL', () => {
  it.each([
    ['nol', 0],
    ['negatif', -5],
    ['pecahan', 1.5],
    ['melebihi integer signed', 2147483648],
    ['string angka', '500'],
    ['bukan angka', 'banyak'],
  ])('menolak capacity %s dengan 400', async (_label, capacity) => {
    const { status, body } = await callAction('createEventArea', {
      data: { name: 'Atrium', capacity },
    });

    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/capacity/i);
    expect(areaQueries()).toHaveLength(0);
  });

  it.each([
    ['huruf besar', 'Indoor'],
    ['spasi ekor', 'indoor '],
    ['nilai asing', 'semi-outdoor'],
  ])('menolak space_type %s dengan 400', async (_label, space_type) => {
    const { status, body } = await callAction('createEventArea', {
      data: { name: 'Atrium', space_type },
    });

    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/space_type/i);
    expect(areaQueries()).toHaveLength(0);
  });

  it('menyimpan capacity dan space_type yang valid sebagai kolom whitelist', async () => {
    dbState.rows = [{ id: 'era_new' }];

    const { status, body } = await callAction('createEventArea', {
      data: { name: 'Atrium', capacity: 2147483647, space_type: 'outdoor' },
    });

    expect(status).toBe(200);
    expect(body).toEqual({ success: true, id: 'era_new' });
    const [insert] = areaQueries();
    expect(insert).toBeTruthy();
    expect(insert.sql).toMatch(/INSERT INTO event_areas/i);
    expect(insert.sql).toContain('capacity');
    expect(insert.sql).toContain('space_type');
    expect(insert.params).toEqual(expect.arrayContaining([2147483647, 'outdoor']));
  });

  it('membuang key asing meski zod passthrough', async () => {
    dbState.rows = [{ id: 'era_new' }];

    await callAction('createEventArea', {
      data: { name: 'Atrium', capacity: 20, is_active: false, hack: 'x', id: 'era_evil' },
    });

    const [insert] = areaQueries();
    expect(insert).toBeTruthy();
    expect(insert.sql).not.toMatch(/\bhack\b/);
    // `is_active` memang kolom sah, `id` bukan — jangan sampai masuk VALUES.
    expect(insert.params).not.toContain('era_evil');
    expect(insert.sql).not.toMatch(/INSERT INTO event_areas \([^)]*\bid\b/i);
  });
});

describe('updateEventArea — metadata opsional dan clearing', () => {
  it('mengirim nilai metadata valid ke UPDATE', async () => {
    const { status } = await callAction('updateEventArea', {
      id: 'era_1',
      data: { capacity: 250, space_type: 'indoor' },
    });

    expect(status).toBe(200);
    const [update] = areaQueries();
    expect(update).toBeTruthy();
    expect(update.sql).toMatch(/UPDATE event_areas SET/i);
    expect(update.params).toEqual(expect.arrayContaining([250, 'indoor', 'era_1']));
  });

  it('mengosongkan metadata dengan null eksplisit', async () => {
    const { status } = await callAction('updateEventArea', {
      id: 'era_1',
      data: { capacity: null, space_type: null },
    });

    expect(status).toBe(200);
    const [update] = areaQueries();
    expect(update).toBeTruthy();
    expect(update.sql).toContain('capacity = $1');
    expect(update.sql).toContain('space_type = $2');
    expect(update.params).toEqual([null, null, 'era_1']);
  });

  it('tidak menyentuh metadata yang tidak dikirim', async () => {
    const { status } = await callAction('updateEventArea', {
      id: 'era_1',
      data: { name: 'Atrium Baru' },
    });

    expect(status).toBe(200);
    const [update] = areaQueries();
    expect(update).toBeTruthy();
    expect(update).toEqual({ sql: expect.stringMatching(/UPDATE event_areas SET name = \$1/i), params: ['Atrium Baru', 'era_1'] });
    expect(update.sql).not.toContain('capacity');
    expect(update.sql).not.toContain('space_type');
  });
});
