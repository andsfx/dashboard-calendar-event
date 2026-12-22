import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Gate role router tenant survey (`server/src/routes/tenant.js`).
 *
 * Berbeda dari tes tenant lain (tenantRoute/tenantSurveyScope/p2Hardening)
 * yang mengganti `requireRole` dengan passthrough, di sini `auth.js` TIDAK
 * di-mock: gate yang diuji adalah `requireRole` asli dengan daftar role asli
 * dan JWT asli. Hanya lapisan DB dan rate limit yang di-mock.
 *
 * Kontrak matriks (lihat komentar atas tenant.js):
 *   STAFF=[superadmin,admin]  → CRUD, review, config, export
 *   ANALYTICS_READ=+tenant_relation → analytics, summary, roster
 *   LIST_READ=+eo_tenant      → list, get
 *   demo                      → baca daftar, TIDAK boleh export
 *   viewer                    → tidak termasuk permukaan tenant
 *
 * @vitest-environment node
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-tenant-gate-0123456789';
process.env.MID_API_KEY = process.env.MID_API_KEY || 'test-mid-key';

const users = new Map();

// Modul nyata untuk helper tes (auth + router tenant yang sama dengan yang
// dipakai callAs) supaya reset cache MID memakai instance modul yang sama.
const { resetMidCacheForTests } = await import('../tenant.js');

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      if (/FROM users/i.test(sql)) return { rows: [users.get(params?.[0])].filter(Boolean) };
      return { rows: [], rowCount: 0 };
    }),
    withTransaction: (fn) => fn({ query: vi.fn(async () => ({ rows: [], rowCount: 0 })) }),
  },
}));

vi.mock('../../lib/rateLimit.js', () => ({
  clientIp: () => '127.0.0.1',
  enforceRateLimit: () => true,
}));

async function callAs(role, method, path, { queryParams = {}, body = {}, assignedEvents = [] } = {}) {
  const auth = await import('../../auth.js');
  const { default: router } = await import('../tenant.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method.toLowerCase()],
  );
  if (!layer) throw new Error(`route not found: ${method} ${path}`);

  const user = {
    id: `u_${role}`, email: `${role}@example.com`, display_name: role,
    role, is_active: true, token_version: 0, assigned_events: assignedEvents,
  };
  users.set(user.id, user);
  const token = await auth.signAccess(user);

  const req = {
    method,
    url: path,
    body,
    headers: { cookie: `sb-access-token=${token}` },
    cookies: { 'sb-access-token': token },
    ip: '127.0.0.1',
    socket: {},
    params: {},
    query: queryParams,
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    send(payload) { this._body = payload; settle.resolve(); return this; },
    cookie() { return this; },
    clearCookie() { return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
  };

  const chain = layer.route.stack.map((s) => s.handle);
  const step = (err) => {
    if (err) return settle.reject(err);
    const handle = chain.shift();
    if (!handle) return settle.resolve();
    try {
      const out = handle(req, res, step);
      if (out && typeof out.then === 'function') out.then(() => {}, settle.reject);
    } catch (e) {
      settle.reject(e);
    }
  };
  step();
  await finished;
  return { status: res.statusCode, body: res._body };
}

beforeEach(() => {
  users.clear();
  // /roster memanggil MID upstream (apiloyalty). Tanpa stub, tes bergantung
  // jaringan dan hasil 200 bisa jadi 502 flaky; cache MID juga bocor antar kasus.
  resetMidCacheForTests();
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({ data: [] }),
  })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetMidCacheForTests();
});

describe('GET /list — LIST_READ + demo', () => {
  it.each(['superadmin', 'admin', 'tenant_relation', 'eo_tenant', 'demo'])('membuka untuk %s', async (role) => {
    const { status } = await callAs(role, 'GET', '/list');
    expect(status).toBe(200);
  });

  it('menolak viewer (bukan permukaan tenant)', async () => {
    const { status } = await callAs('viewer', 'GET', '/list');
    expect(status).toBe(403);
  });
});

describe('POST /create — staff + eo_tenant saja', () => {
  it('lolos gate untuk staff dan eo_tenant yang ditugaskan', async () => {
    for (const role of ['superadmin', 'admin']) {
      // 400 = validasi schema setelah gate; yang penting bukan 403.
      expect((await callAs(role, 'POST', '/create', { body: { event_id: 'evt_1' } })).status, role).not.toBe(403);
    }
    const eo = await callAs('eo_tenant', 'POST', '/create', { body: { event_id: 'evt_1' }, assignedEvents: ['evt_1'] });
    expect(eo.status).not.toBe(403);
  });

  it('menolak role baca-saja dan tenant_relation di gate', async () => {
    for (const role of ['demo', 'viewer', 'tenant_relation']) {
      const { status, body } = await callAs(role, 'POST', '/create', { body: { event_id: 'evt_1' } });
      expect(status, role).toBe(403);
      // Di router tenant, role baca-saja ditolak requireRole itu sendiri
      // (bukan canPerformAdminAction seperti router admin) → pesan generik.
      expect(body?.error, role).toBe('Akses ditolak. Akunmu tidak punya izin untuk tindakan ini.');
    }
  });

  it('eo_tenant ditolak bila event tidak ditugaskan padanya', async () => {
    const { status } = await callAs('eo_tenant', 'POST', '/create', { body: { event_id: 'evt_lain' }, assignedEvents: ['evt_1'] });
    expect(status).toBe(403);
  });
});

describe('GET /export — CSV berisi PIC, staff saja', () => {
  it('lolos gate untuk staff (400 karena event_id kosong, bukan 403)', async () => {
    for (const role of ['superadmin', 'admin']) {
      const { status } = await callAs(role, 'GET', '/export');
      expect(status, role).not.toBe(403);
    }
  });

  it('menolak demo, viewer, tenant_relation, dan eo_tenant', async () => {
    for (const role of ['demo', 'viewer', 'tenant_relation', 'eo_tenant']) {
      const { status } = await callAs(role, 'GET', '/export');
      expect(status, role).toBe(403);
    }
  });
});

describe('GET /analytics & /summary & /roster — ANALYTICS_READ + demo', () => {
  it.each(['/analytics', '/summary', '/roster'])('%s membuka untuk staff, tenant_relation, demo', async (path) => {
    for (const role of ['superadmin', 'admin', 'tenant_relation', 'demo']) {
      const { status } = await callAs(role, 'GET', path);
      // 400 = validasi handler (mis. /summary butuh event_id) setelah gate lolos;
      // yang dikunci di sini adalah gate-nya, bukan validasi body.
      expect(status, `${role} ${path}`).not.toBe(403);
    }
  });

  it.each(['/analytics', '/summary', '/roster'])('%s menolak viewer dan eo_tenant', async (path) => {
    for (const role of ['viewer', 'eo_tenant']) {
      const { status } = await callAs(role, 'GET', path);
      expect(status, `${role} ${path}`).toBe(403);
    }
  });
});

describe('GET /config — EO hanya event yang ditugaskan', () => {
  it('membuka config untuk event penugasan, menolak event lain', async () => {
    const allowed = await callAs('eo_tenant', 'GET', '/config', { queryParams: { event_id: 'evt_1' }, assignedEvents: ['evt_1'] });
    expect(allowed.status).toBe(200);

    const denied = await callAs('eo_tenant', 'GET', '/config', { queryParams: { event_id: 'evt_lain' }, assignedEvents: ['evt_1'] });
    expect(denied.status).toBe(403);
  });

  it('viewer ditolak di gate', async () => {
    const { status } = await callAs('viewer', 'GET', '/config', { queryParams: { event_id: 'evt_1' } });
    expect(status).toBe(403);
  });
});
