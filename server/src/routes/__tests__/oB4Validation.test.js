/**
 * O-B4 — validasi & masking:
 *  - O-14: updateTenantParticipation menolak boothEnd < boothStart
 *  - O-15: createTheme/updateTheme menolak tanggal mustahil & rentang terbalik
 *  - O-19: GET /activity-log?action_type=create mencocokkan create_*
 *  - O-21: listSponsorLeads & GET /users menyamarkan teks bebas/nama untuk demo
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = vi.hoisted(() => ({ rows: [], queries: [], handler: null }));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      dbState.queries.push({ sql: String(sql), params });
      if (dbState.handler) return dbState.handler(String(sql), params);
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
    withTransaction: vi.fn(async (fn) => fn({ query: async () => ({ rows: [], rowCount: 0 }) })),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: () => (_req, _res, next) => next(),
    enforceRateLimit: () => true,
  };
});

const ROLE = { current: 'admin' };

async function callAdmin(action, body = {}) {
  const { default: router } = await import('../admin.js');
  const req = {
    method: 'POST', url: `/${action}`, body: { action, ...body }, headers: {}, ip: '127.0.0.1',
    socket: {}, params: { action }, query: {},
    auth: { user: { id: 'u1', email: 'admin@example.com', role: ROLE.current } },
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200, _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    cookie() { return this; }, clearCookie() { return this; }, setHeader() { return this; }, getHeader() { return undefined; },
  };
  const layer = router.stack.find((l) => l.route && l.route.path === '/:action' && l.route.methods.post);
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

async function callExtraGet(routerPath, reqExtra = {}) {
  const { default: router } = await import('../extra.js');
  const req = {
    method: 'GET', url: routerPath, headers: {}, ip: '127.0.0.1', socket: {}, params: {}, query: {},
    auth: { user: { id: 'u1', email: 'demo@example.com', role: ROLE.current } },
    ...reqExtra,
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200, _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    setHeader() { return this; }, getHeader() { return undefined; },
  };
  const layer = router.stack.find((l) => l.route && l.route.path === routerPath && l.route.methods.get);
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
  dbState.rows = [];
  dbState.queries = [];
  dbState.handler = null;
  ROLE.current = 'admin';
});

describe('O-14 — updateTenantParticipation menolak boothEnd < boothStart', () => {
  it.each([
    { boothEnd: '2026-11-01' },
    { boothStart: '2027-01-01' },
  ])('menolak patch satu tanggal yang membalik rentang tersimpan: %j', async (patch) => {
    dbState.handler = async (sql) => ({
      rows: sql.startsWith('SELECT booth_start, booth_end')
        ? [{ booth_start: '2026-12-01', booth_end: '2026-12-31' }] : [],
      rowCount: 1,
    });
    const { status, body } = await callAdmin('updateTenantParticipation', { id: 'tp_1', ...patch });
    expect(status).toBe(400);
    expect(body.error).toMatch(/sebelum tanggal mulai/i);
    expect(dbState.queries.some((q) => q.sql.startsWith('UPDATE tenant_participations'))).toBe(false);
  });

  it('tetap menerima patch satu tanggal valid dan pengosongan tanggal', async () => {
    dbState.handler = async (sql) => ({
      rows: sql.startsWith('SELECT booth_start, booth_end')
        ? [{ booth_start: '2026-12-01', booth_end: '2026-12-31' }] : [],
      rowCount: 1,
    });
    for (const boothEnd of ['2027-01-01', '']) {
      const result = await callAdmin('updateTenantParticipation', { id: 'tp_1', boothEnd });
      expect(result.status).toBe(200);
      expect(result.body.success).toBe(true);
    }
  });

  it('membalas 400 dengan pesan Indonesia', async () => {
    const { status, body } = await callAdmin('updateTenantParticipation', {
      id: 'tp_1', boothStart: '2026-07-12', boothEnd: '2026-07-10',
    });
    expect(status).toBe(400);
    expect(String(body?.error || '')).toMatch(/sebelum tanggal mulai/i);
  });
});

describe('O-15 — createTheme/updateTheme memvalidasi tanggal', () => {
  it('menormalisasi spasi tanggal sebelum validasi dan penyimpanan tema', async () => {
    dbState.handler = async (sql) => ({
      rows: sql.startsWith('SELECT date_start, date_end')
        ? [{ date_start: '2026-12-01', date_end: '2026-12-31' }] : [],
      rowCount: 1,
    });
    const invalid = await callAdmin('updateTheme', { id: 'thm_1', data: { date_start: ' 2027-01-15 ' } });
    expect(invalid.status).toBe(400);
    const valid = await callAdmin('updateTheme', { id: 'thm_1', data: { date_end: ' 2027-01-15 ' } });
    expect(valid.status).toBe(200);
    expect(valid.body.success).toBe(true);
    const write = dbState.queries.find((q) => q.sql.startsWith('UPDATE annual_themes'));
    expect(write.params).toContain('2027-01-15');
    expect(write.params).not.toContain(' 2027-01-15 ');
  });

  it('menolak tanggal mustahil 2026-02-31', async () => {
    const { status } = await callAdmin('createTheme', {
      data: { name: 'Tema', date_start: '2026-02-31', date_end: '2026-03-01', color: '#000' },
    });
    expect(status).toBe(400);
  });

  it('menolak date_end < date_start', async () => {
    const { status } = await callAdmin('createTheme', {
      data: { name: 'Tema', date_start: '2026-07-12', date_end: '2026-07-01', color: '#000' },
    });
    expect(status).toBe(400);
  });

  it('updateTheme menolak tipe field salah (color angka)', async () => {
    const { status } = await callAdmin('updateTheme', { id: 'thm_1', data: { color: 123 } });
    expect(status).toBe(400);
  });

  it('updateTheme parsial: date_end sebelum date_start tersimpan ditolak', async () => {
    dbState.handler = async (sql) => {
      if (sql.startsWith('SELECT date_start, date_end')) return { rows: [{ date_start: '2026-12-31', date_end: '2027-01-31' }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    };
    const { status, body } = await callAdmin('updateTheme', { id: 'thm_1', data: { date_end: '2026-01-01' } });
    expect(status).toBe(400);
    expect(String(body?.error || '')).toMatch(/sebelum tanggal mulai/i);
  });

  it('createTheme valid lolos', async () => {
    dbState.rows = [{ id: 'thm_1' }];
    const { status } = await callAdmin('createTheme', {
      data: { name: 'Tema', date_start: '2026-07-01', date_end: '2026-07-31', color: '#000' },
    });
    expect(status).toBe(200);
  });
});

describe('O-19 — filter activity-log memakai prefix', () => {
  it.each(['create', 'update', 'delete'])('tetap mencakup aksi pengguna eksak %s', async (group) => {
    await callExtraGet('/activity-log', { query: { action_type: group } });
    const q = dbState.queries.find((x) => x.sql.includes('FROM activity_logs'));
    expect(q.params).toContain(group);
    expect(q.sql).toContain(`OR action = $${q.params.indexOf(group) + 1}`);
  });

  it('action_type=create mencakup create_ dan batch_create_', async () => {
    dbState.rows = [];
    await callExtraGet('/activity-log', { query: { action_type: 'create', page: '1', limit: '20' } });
    const q = dbState.queries.find((x) => x.sql.includes('FROM activity_logs'));
    expect(q.sql).toContain('action LIKE $1');
    expect(q.params).toEqual(['create_%', 'batch_create_%', 'create']);
  });

  it('action_type=update mencakup set_/publish_/link_/apply_', async () => {
    dbState.rows = [];
    await callExtraGet('/activity-log', { query: { action_type: 'update', page: '1', limit: '20' } });
    const q = dbState.queries.find((x) => x.sql.includes('FROM activity_logs'));
    expect(q.params).toEqual(['update_%', 'set_%', 'publish_%', 'link_%', 'apply_%', 'review_%', 'reopen_%', 'restore_%', 'update']);
  });

  it('action_type=delete mencakup unlink_', async () => {
    dbState.rows = [];
    await callExtraGet('/activity-log', { query: { action_type: 'delete', page: '1', limit: '20' } });
    const q = dbState.queries.find((x) => x.sql.includes('FROM activity_logs'));
    expect(q.params).toEqual(['delete_%', 'unlink_%', 'delete']);
  });
});

describe('O-21 — demo masking teks bebas & nama', () => {
  it('menyamarkan nomor dengan pemisah titik atau tanda kurung', async () => {
    ROLE.current = 'demo';
    dbState.rows = [{ id: 'sld_1', message: 'WA 0812.3456.7890', internal_notes: 'Hubungi +62 (812) 3456-7890' }];
    const { body } = await callAdmin('listSponsorLeads');
    expect(body.data[0].message).not.toContain('0812.3456.7890');
    expect(body.data[0].internal_notes).not.toContain('+62 (812) 3456-7890');
  });

  it('listSponsorLeads menyamarkan PII di message & internal_notes', async () => {
    ROLE.current = 'demo';
    dbState.rows = [{
      id: 'sld_1', company_name: 'PT Contoh', contact_name: 'Budi Santoso', phone: '081234567890',
      email: 'budi@example.com', status: 'pending',
      message: 'Hubungi saya di budi@example.com atau 081234567890', internal_notes: 'NIK 3201012345678901',
    }];
    const { status, body } = await callAdmin('listSponsorLeads');
    expect(status).toBe(200);
    const row = body.data[0];
    expect(row.message).not.toContain('budi@example.com');
    expect(row.message).not.toContain('081234567890');
    expect(row.internal_notes).not.toContain('3201012345678901');
  });

  it('GET /users menyamarkan display_name & eo_organization untuk demo', async () => {
    ROLE.current = 'demo';
    dbState.rows = [{ id: 'u1', email: 'budi@example.com', display_name: 'Budi Santoso', eo_organization: 'PT Kreatif Nusantara', role: 'eo_tenant' }];
    const { status, body } = await callExtraGet('/users');
    expect(status).toBe(200);
    const u = body.data.users[0];
    expect(u.display_name).not.toBe('Budi Santoso');
    expect(u.eo_organization).not.toBe('PT Kreatif Nusantara');
  });
});
