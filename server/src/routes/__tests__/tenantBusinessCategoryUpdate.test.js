/**
 * Regresi tiket batch #35 — normalisasi `business_category` di /update.
 *
 * Sebelumnya /update memasukkan nilai mentah ke textFields, sementara /create
 * menormalkan lewat `businessCategory()` (enum Postgres `business_category_enum`:
 * 'fnb','retail','jasa','other'). Nilai "F&B" lolos di /create (→ null) tapi
 * memicu 22P02 → 400 opak di /update.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], queries: [], error: null };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      if (dbState.error) throw dbState.error;
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
    withTransaction: async (fn) => fn({
      query: async (sql, params) => {
        dbState.queries.push({ sql, params: params || [] });
        if (dbState.error) throw dbState.error;
        return { rows: dbState.rows, rowCount: dbState.rows.length };
      },
    }),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: () => (_req, _res, next) => next(),
  };
});

async function callRoute(path, body) {
  const { default: router } = await import('../tenant.js');
  const req = {
    method: 'POST',
    url: path,
    body,
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params: {},
    query: {},
    auth: { user: { id: 'u1', email: 'staff@example.com', role: 'admin', assigned_events: [] } },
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
    l => l.route && l.route.path === path && l.route.methods.post,
  );
  if (!layer) throw new Error(`route ${path} tidak ditemukan`);
  const chain = layer.route.stack.map(s => s.handle);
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
  dbState.rows = [];
  dbState.queries = [];
  dbState.error = null;
});

describe('POST /update — business_category dinormalkan seperti /create', () => {
  it('nilai asing "F&B" tidak memicu 22P02 — dinormalkan ke null', async () => {
    dbState.rows = [{ id: 'tsv_1', tenant_user_id: 'u1', status: 'draft', event_id: 'evt_1' }];
    const { status, body } = await callRoute('/update', {
      id: 'tsv_1',
      business_category: 'F&B',
      tenant_name: 'Gerai A',
    });
    // Tidak 500 dan tidak 400 dari SQLSTATE: nilai dinormalkan sebelum query.
    expect(status).not.toBe(500);
    const updateCall = dbState.queries.find(q => q.sql.includes('UPDATE tenant_event_surveys'));
    expect(updateCall).toBeTruthy();
    const idx = updateCall.params.indexOf(null);
    // "F&B" dinormalkan → null masuk params (bukan 'F&B')
    expect(updateCall.params).not.toContain('F&B');
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(body.success || status === 200).toBe(true);
  });

  it('nilai valid "fnb" diteruskan apa adanya', async () => {
    dbState.rows = [{ id: 'tsv_1', tenant_user_id: 'u1', status: 'draft', event_id: 'evt_1' }];
    const { status } = await callRoute('/update', {
      id: 'tsv_1',
      business_category: 'fnb',
    });
    expect(status).toBe(200);
    const updateCall = dbState.queries.find(q => q.sql.includes('UPDATE tenant_event_surveys'));
    expect(updateCall.params).toContain('fnb');
  });

  it('nilai "Retail" (huruf besar/spasi) dinormalkan ke "retail"', async () => {
    dbState.rows = [{ id: 'tsv_1', tenant_user_id: 'u1', status: 'draft', event_id: 'evt_1' }];
    await callRoute('/update', { id: 'tsv_1', business_category: ' Retail ' });
    const updateCall = dbState.queries.find(q => q.sql.includes('UPDATE tenant_event_surveys'));
    expect(updateCall.params).toContain('retail');
  });

  it('business_subcategory kosong ("", "   ") dinormalkan ke null pada /update dan /create (cegah 23514)', async () => {
    dbState.rows = [{ id: 'tsv_1', tenant_user_id: 'u1', status: 'draft', event_id: 'evt_1' }];
    const updateRes = await callRoute('/update', {
      id: 'tsv_1',
      business_subcategory: '',
      tenant_name: 'Gerai A',
    });
    expect(updateRes.status).toBe(200);
    const updateCall = dbState.queries.find(q => q.sql.includes('UPDATE tenant_event_surveys'));
    expect(updateCall.params).not.toContain('');
    expect(updateCall.params).toContain(null);

    dbState.queries = [];
    const spaceRes = await callRoute('/update', {
      id: 'tsv_1',
      business_subcategory: '   ',
    });
    expect(spaceRes.status).toBe(200);
    const spaceCall = dbState.queries.find(q => q.sql.includes('UPDATE tenant_event_surveys'));
    expect(spaceCall.params).not.toContain('');
    expect(spaceCall.params).toContain(null);

    dbState.queries = [];
    const createRes = await callRoute('/create', {
      event_id: 'evt_1',
      business_subcategory: '   ',
      venue_rating: '',
    });
    expect(createRes.status).toBe(201);
    const createCall = dbState.queries.find(q => q.sql.includes('INSERT INTO tenant_event_surveys'));
    // venue_rating ($7) dan business_subcategory ($22) harus null, bukan ''
    expect(createCall.params[6]).toBeNull();
    expect(createCall.params[21]).toBeNull();
  });
});
