import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.MID_API_KEY = 'test-mid-key';

const dbState = { query: vi.fn(), withTransaction: vi.fn() };
const requireRole = vi.fn((roles = ['superadmin', 'admin']) => (req, res, next) => (
  roles.includes(req.auth?.user?.role)
    ? next()
    : res.status(403).json({ success: false, error: 'Akses ditolak.' })
));
const logActivity = vi.fn();

vi.mock('../../db.js', () => ({
  db: {
    query: (...args) => dbState.query(...args),
    withTransaction: (...args) => dbState.withTransaction(...args),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: (...args) => requireRole(...args),
    logActivity: (...args) => logActivity(...args),
  };
});

async function call(method, path, { body = {}, user = { id: 'u_admin', role: 'admin' }, queryParams = {} } = {}) {
  const { default: router } = await import('../tenant.js');
  const req = {
    method,
    url: path,
    body,
    headers: { 'user-agent': 'test-agent' },
    ip: '127.0.0.1',
    socket: {},
    params: {},
    query: queryParams,
    auth: { user },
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
    (entry) => entry.route && entry.route.path === path && entry.route.methods[method.toLowerCase()],
  );
  if (!layer) throw new Error(`route not found: ${method} ${path}`);
  const chain = layer.route.stack.map((entry) => entry.handle);
  let index = 0;
  const step = (err) => {
    if (err) return settle.reject(err);
    const handler = chain[index++];
    if (!handler) return settle.resolve();
    const out = handler(req, res, step);
    if (out && typeof out.then === 'function') out.then(() => {}, settle.reject);
  };
  step();
  await finished;
  return { status: res.statusCode, body: res._body };
}

const activeMidResponse = () => new Response(JSON.stringify({
  data: [{ TENANT_ID: 'mid-1', TENANT_NAME: 'Tenant Satu', TENANT_STATUS: 'active' }],
}), { status: 200, headers: { 'content-type': 'application/json' } });

const completeSurvey = {
  event_id: 'evt-1',
  nama_gerai: 'Tenant Satu',
  lokasi_zona: 'Lantai 1',
  kategori: 'Fashion & Aksesoris',
  kenaikan_traffic: 'Sedikit Naik',
  kenaikan_sales: '< 10%',
  tenant_id: 'mid-1',
};

beforeEach(() => {
  dbState.query.mockReset();
  dbState.withTransaction.mockReset();
  logActivity.mockReset();
  dbState.withTransaction.mockImplementation((fn) => fn({ query: dbState.query }));
});

afterEach(() => vi.unstubAllGlobals());

describe('tenant survey finalization', () => {
  it('rejects an incomplete v3 draft without updating it', async () => {
    dbState.query.mockResolvedValueOnce({
      rows: [{ id: 'survey-1', event_id: 'evt-1', tenant_user_id: 'u_admin', status: 'draft' }],
      rowCount: 1,
    });

    const { status, body } = await call('POST', '/update', {
      body: { id: 'survey-1', status: 'submitted' },
    });

    expect(status).toBe(400);
    expect(body.errors.join(' ')).toContain('Nama tenant');
    expect(dbState.query.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE'))).toBe(false);
  });

  it('finalizes a complete v3 draft after confirming the MID tenant outside the DB transaction', async () => {
    const order = [];
    vi.stubGlobal('fetch', vi.fn(async () => {
      order.push('mid-fetch');
      return activeMidResponse();
    }));
    dbState.withTransaction.mockImplementation((fn) => {
      order.push('tx-begin');
      return fn({ query: dbState.query });
    });
    const draftRow = { id: 'survey-1', ...completeSurvey, tenant_user_id: 'u_admin', status: 'draft' };
    dbState.query.mockImplementation(async (sql) => {
      const q = String(sql);
      if (q.includes('FOR UPDATE')) return { rows: [draftRow], rowCount: 1 };
      if (q.includes('SELECT * FROM tenant_event_surveys')) return { rows: [draftRow], rowCount: 1 };
      if (q.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
      if (q.includes('SELECT id FROM tenant_event_surveys')) return { rows: [], rowCount: 0 };
      if (q.startsWith('UPDATE tenant_event_surveys')) return { rows: [{ ...draftRow, status: 'submitted' }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });

    const { status, body } = await call('POST', '/update', {
      body: { id: 'survey-1', ...completeSurvey, status: 'submitted' },
    });

    expect(status).toBe(200);
    expect(body.data.status).toBe('submitted');
    expect(dbState.withTransaction).toHaveBeenCalledOnce();
    expect(order).toEqual(['mid-fetch', 'tx-begin']);
  });

  it('allows staff to edit feedback on historical submitted v3 survey without re-calling MID when tenant_id is unchanged', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const submittedRow = {
      id: 'survey-hist',
      ...completeSurvey,
      tenant_id: 'mid-ex-tenant',
      tenant_user_id: null,
      device_fingerprint: '',
      status: 'submitted',
    };
    dbState.query.mockImplementation(async (sql) => {
      const q = String(sql);
      if (q.includes('FOR UPDATE')) return { rows: [submittedRow], rowCount: 1 };
      if (q.includes('SELECT * FROM tenant_event_surveys')) return { rows: [submittedRow], rowCount: 1 };
      if (q.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
      if (q.includes('SELECT id FROM tenant_event_surveys')) return { rows: [], rowCount: 0 };
      if (q.startsWith('UPDATE tenant_event_surveys')) return { rows: [{ ...submittedRow, feedback_teks: 'Koreksi catatan' }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });

    const { status, body } = await call('POST', '/update', {
      body: { id: 'survey-hist', feedback_teks: 'Koreksi catatan' },
    });

    expect(status).toBe(200);
    expect(body.data.feedback_teks).toBe('Koreksi catatan');
    expect(fetchMock).not.toHaveBeenCalled();
    const dupQuery = dbState.query.mock.calls.find(([sql]) => String(sql).includes('SELECT id FROM tenant_event_surveys'));
    expect(dupQuery?.[0]).toContain("device_fingerprint <> ''");
  });

  it('treats submitted and reviewed rows as public device duplicates', async () => {
    dbState.query.mockResolvedValueOnce({ rows: [{ submitted: true }], rowCount: 1 });

    const { status, body } = await call('GET', '/check', {
      queryParams: { event_id: 'evt-1', fingerprint: 'fp-1' },
      user: null,
    });

    expect(status).toBe(200);
    expect(body.data.submitted).toBe(true);
    expect(dbState.query.mock.calls[0][0]).toContain("status IN ('submitted','reviewed')");
  });

  it('requires an active MID tenant for public submit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => activeMidResponse()));
    dbState.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ id: 'evt-1' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ is_active: true }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: 'survey-new', created_at: '2026-12-06T00:00:00.000Z' }], rowCount: 1 });

    const { status, body } = await call('POST', '/submit', {
      body: { ...completeSurvey, device_fingerprint: 'fp-1' },
      user: null,
    });

    expect(status).toBe(201);
    expect(dbState.withTransaction).toHaveBeenCalledOnce();
    expect(body.success).toBe(true);
    const evQuery = dbState.query.mock.calls.find(([sql]) => String(sql).includes('FROM events'));
    expect(evQuery?.[0]).toContain("status <> 'draft'");
  });

  it('does not allow admins to edit a reviewed survey', async () => {
    dbState.query.mockResolvedValueOnce({
      rows: [{ id: 'survey-1', event_id: 'evt-1', tenant_user_id: 'u_admin', status: 'reviewed' }],
      rowCount: 1,
    });

    const { status, body } = await call('POST', '/update', {
      body: { id: 'survey-1', tenant_name: 'Revisi' },
    });

    expect(status).toBe(400);
    expect(body.error).toContain('sudah final');
  });

  it('does not downgrade submitted surveys to drafts', async () => {
    dbState.query.mockResolvedValueOnce({
      rows: [{ id: 'survey-1', event_id: 'evt-1', tenant_user_id: 'u_admin', status: 'submitted' }],
      rowCount: 1,
    });

    const { status, body } = await call('POST', '/update', {
      body: { id: 'survey-1', status: 'draft' },
    });

    expect(status).toBe(400);
    expect(body.error).toContain('tidak bisa dikembalikan menjadi draft');
  });

  it('allows only superadmin to reopen a reviewed survey inside a transaction and preserves its review notes', async () => {
    const row = { id: 'survey-1', event_id: 'evt-1', tenant_user_id: 'u_admin', device_fingerprint: '', status: 'reviewed' };
    dbState.query.mockImplementation(async (sql) => {
      const q = String(sql);
      if (q.includes('FOR UPDATE')) return { rows: [row], rowCount: 1 };
      if (q.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
      if (q.includes('SELECT id FROM tenant_event_surveys')) return { rows: [], rowCount: 0 };
      if (q.startsWith('UPDATE tenant_event_surveys')) {
        return { rows: [{ ...row, status: 'submitted', reviewed_by: null, reviewed_at: null, review_notes: 'Catatan sebelumnya' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const denied = await call('POST', '/reopen', { body: { id: 'survey-1' }, user: { id: 'u_admin', role: 'admin' } });
    expect(denied.status).toBe(403);

    const allowed = await call('POST', '/reopen', { body: { id: 'survey-1' }, user: { id: 'u_root', role: 'superadmin' } });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.reviewed_by).toBeNull();
    expect(allowed.body.data.status).toBe('submitted');
    expect(allowed.body.data.review_notes).toBe('Catatan sebelumnya');
    expect(dbState.withTransaction).toHaveBeenCalledOnce();
    expect(dbState.query.mock.calls.some(([sql]) => String(sql).includes("status = 'reviewed'"))).toBe(true);
    expect(requireRole).toHaveBeenCalledWith(['superadmin']);
  });

  it('refuses to review a draft or an already-reviewed survey', async () => {
    dbState.query.mockResolvedValueOnce({ rows: [{ id: 'survey-1', status: 'draft' }], rowCount: 1 });
    const draftRes = await call('POST', '/review', { body: { id: 'survey-1' } });
    expect(draftRes.status).toBe(400);
    expect(draftRes.body.error).toContain('masih draf');

    dbState.query.mockReset();
    dbState.query.mockResolvedValueOnce({ rows: [{ id: 'survey-1', status: 'reviewed' }], rowCount: 1 });
    const reviewedRes = await call('POST', '/review', { body: { id: 'survey-1', review_notes: 'Timpa' } });
    expect(reviewedRes.status).toBe(400);
    expect(reviewedRes.body.error).toContain('sudah final');
    expect(dbState.query.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE'))).toBe(false);
  });

  it('refuses to delete a finalized reviewed survey until reopened', async () => {
    dbState.query.mockResolvedValueOnce({ rows: [{ id: 'survey-1', status: 'reviewed' }], rowCount: 1 });
    const delRes = await call('POST', '/delete', { body: { id: 'survey-1' }, user: { id: 'u_admin', role: 'admin' } });
    expect(delRes.status).toBe(400);
    expect(delRes.body.error).toContain('sudah final');
    expect(dbState.query.mock.calls.some(([sql]) => String(sql).startsWith('DELETE'))).toBe(false);
  });
});
