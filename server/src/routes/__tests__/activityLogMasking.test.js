/**
 * Regresi audit 2026-10-31: `GET /activity-log` mengirim `SELECT *` mentah
 * untuk SEMUA role termasuk `demo`. Padahal log memuat `user_email` (PII),
 * `details` (JSONB berisi blok PIC/kontak bersarang), dan `ip_address`.
 * Role demo = akun peragaan: struktur boleh dilihat, identitas tidak.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubEnv('JWT_SECRET', 'test-secret-untuk-uji-log-0123456789');
vi.mock('bcryptjs', () => ({
  default: {
    compare: vi.fn(async (plain, hash) => plain === 'rahasia' && hash === 'HASH-UJI'),
    hash: vi.fn(async () => 'HASH-UJI'),
  },
}));

const dbState = { rows: [], queries: [] };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      if (String(sql).includes('COUNT(*)')) return { rows: [{ total: dbState.rows.length }], rowCount: 1 };
      // SELECT users-existing در route users-* باید خالی باشد تا 409 نخورد.
      if (/FROM users/i.test(String(sql))) return { rows: [], rowCount: 0 };
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    // Gate role tidak diuji di sini; masking memakai helper produksi.
    requireRole: () => (_req, _res, next) => next(),
  };
});

const LOG_ROW = {
  id: 'log_1',
  user_id: 'u1',
  user_email: 'sindi@example.com',
  action: 'create_tenant_survey',
  resource_type: 'tenant_survey',
  resource_id: 'tsv_1',
  details: {
    pic: 'Budi Santoso',
    phone: '081234567890',
    nested: { email: 'budi@mail.com' },
    count: 2,
  },
  ip_address: '203.0.113.9',
  created_at: '2026-10-31T00:00:00.000Z',
};

let router;
async function loadRouter() {
  const mod = await import('../extra.js');
  router = mod.default;
  return router;
}
async function callActivityLog(role) {
  await loadRouter();
  const req = {
    method: 'GET',
    url: '/activity-log',
    body: {},
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params: {},
    query: {},
    auth: { user: { id: 'u1', email: 'demo@example.com', role } },
  };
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
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/activity-log' && l.route.methods.get,
  );
  if (!layer) throw new Error('route GET /activity-log tidak ditemukan');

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
  dbState.rows = [structuredClone(LOG_ROW)];
  dbState.queries.length = 0;
});

describe('GET /activity-log — masking PII untuk role demo', () => {
  it('menyamarkan user_email, details rekursif, dan mengosongkan ip_address', async () => {
    const { status, body } = await callActivityLog('demo');

    expect(status).toBe(200);
    const row = body.data.logs[0];
    expect(row.user_email).not.toBe('sindi@example.com');
    expect(row.user_email).toContain('@example.com');
    expect(row.details.pic).not.toBe('Budi Santoso');
    expect(row.details.phone).not.toBe('081234567890');
    expect(row.details.nested.email).not.toBe('budi@mail.com');
    // Struktur & nilai non-PII tetap terbaca.
    expect(row.details.count).toBe(2);
    expect(row.action).toBe('create_tenant_survey');
    expect(row.ip_address).toBe('');
    expect(body.data.total).toBe(1);
  });

  it('menghapus resource_id untuk generated_letter dan r2 pada role demo (cegah pivot ke GET /letters/:id dan bucket R2)', async () => {
    dbState.rows = [
      { ...structuredClone(LOG_ROW), id: 'log_ltr', action: 'create_letter', resource_type: 'generated_letter', resource_id: 'ltr_rahasia_123456' },
      { ...structuredClone(LOG_ROW), id: 'log_r2', action: 'upload_r2_file', resource_type: 'r2', resource_id: 'proposals/1700000000-rahasia.pdf' },
      { ...structuredClone(LOG_ROW), id: 'log_evt', action: 'update_event', resource_type: 'event', resource_id: 'evt_1' },
    ];

    const demoRes = await callActivityLog('demo');
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.data.logs[0].resource_id).toBeNull();
    expect(demoRes.body.data.logs[1].resource_id).toBeNull();
    expect(demoRes.body.data.logs[2].resource_id).toBe('evt_1');

    const staffRes = await callActivityLog('admin');
    expect(staffRes.body.data.logs[0].resource_id).toBe('ltr_rahasia_123456');
    expect(staffRes.body.data.logs[1].resource_id).toBe('proposals/1700000000-rahasia.pdf');
  });

  it('staff tetap menerima log utuh (jejak audit lengkap)', async () => {
    const { body } = await callActivityLog('admin');

    const row = body.data.logs[0];
    expect(row.user_email).toBe('sindi@example.com');
    expect(row.details.pic).toBe('Budi Santoso');
    expect(row.ip_address).toBe('203.0.113.9');
  });
});

describe('logActivity — details tidak menyimpan email (tiket #37)', () => {
  it('POST /users-invite dan /users-create mencatat role saja, tanpa email', async () => {
    await loadRouter();
    for (const path of ['/users-invite', '/users-create']) {
      const layer = router.stack.find(
        (l) => l.route && l.route.path === path && l.route.methods.post,
      );
      if (!layer) throw new Error(`route ${path} tidak ditemukan`);

      dbState.rows = [{ id: 'u_baru' }];
      dbState.queries.length = 0;

      const req = {
        method: 'POST', url: path,
        body: path === '/users-create'
          ? { email: 'baru@example.com', password: 'rahasia123', role: 'viewer' }
          : { email: 'baru@example.com', role: 'viewer' },
        headers: {}, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' },
        auth: { user: { id: 'u_admin', email: 'admin@example.com', role: 'superadmin' } },
      };
      let settle;
      const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      const res = {
        statusCode: 200, _body: null,
        status(c) { this.statusCode = c; return this; },
        json(p) { this._body = p; settle.resolve(); return this; },
        cookie() { return this; },
        clearCookie() { return this; },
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

      const insert = dbState.queries.find((q) => q.sql.includes('INSERT INTO activity_logs'));
      expect(insert, path).toBeTruthy();
      const details = JSON.parse(insert.params[5]);
      expect(JSON.stringify(details), path).not.toContain('baru@example.com');
      expect(details.role, path).toBe('viewer');
    }
  });
});

