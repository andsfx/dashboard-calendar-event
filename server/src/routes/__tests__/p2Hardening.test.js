/**
 * Gelombang 4 (Jalur A — P2-2..P2-4):
 *   - P2-2: rate limit /auth/logout & /auth/me, warning JWT_SECRET lemah,
 *           users-delete menaikkan token_version + cek rowCount === 0 (404)
 *   - P2-3: UPDATE/DELETE admin.js menolak rowCount === 0 (404) tanpa menulis
 *           activity_logs palsu, tetap kompatibel bila mock tidak menyetel rowCount
 *   - P2-4:
 *     * POST /instagram-sync: Authorization Bearer, AbortSignal.timeout(30_000),
 *       pembatasan contentType (jpeg/png/webp) & ukuran <= 10 MB, dan 502 tanpa
 *       menimpa instagram_cache jadi [] bila semua post gagal diproses
 *     * GET /survey/export & GET /tenant/export: sanitasi Content-Disposition
 *       filename + enforceRateLimit
 *     * GET /tenant/tenants: fail-closed 500 saat !MID_API_KEY sebelum fetch
 *     * GET /areas: area_photos disaring hanya ke area aktif
 *     * GET /letters/:id: Cache-Control: private, no-store & X-Robots-Tag: noindex
 *     * POST /r2/delete: mencatat logActivity('r2_delete', 'r2', key, null, req)
 *     * Error logging tidak membuang raw err.detail PII ke console.error
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ sent: [] }));
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    async send(cmd) {
      sdk.sent.push(cmd);
      return {};
    }
  },
  PutObjectCommand: class {
    constructor(input) { this.input = input; }
  },
  DeleteObjectCommand: class {
    constructor(input) { this.input = input; }
  },
  HeadObjectCommand: class {
    constructor(input) { this.input = input; }
  },
  GetObjectCommand: class {
    constructor(input) { this.input = input; }
  },
}));

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(async () => 'https://signed.example/put'),
}));

const dbState = vi.hoisted(() => ({
  rows: [],
  rowCount: undefined,
  queries: [],
  handler: null,
}));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      dbState.queries.push({ sql: String(sql), params });
      if (dbState.handler) return dbState.handler(String(sql), params);
      return {
        rows: dbState.rows,
        rowCount: dbState.rowCount === undefined ? dbState.rows.length : dbState.rowCount,
      };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params = []) => {
        dbState.queries.push({ sql: String(sql), params });
        if (dbState.handler) return dbState.handler(String(sql), params);
        return {
          rows: dbState.rows,
          rowCount: dbState.rowCount === undefined ? dbState.rows.length : dbState.rowCount,
        };
      },
    })),
  },
}));

const rateCalls = vi.hoisted(() => []);
const rateBlock = vi.hoisted(() => ({ bucket: null }));

vi.mock('../../lib/rateLimit.js', () => ({
  enforceRateLimit: vi.fn((req, res, bucket, max, windowMs) => {
    rateCalls.push({ bucket, max, windowMs });
    if (rateBlock.bucket === bucket) {
      res.status(429).json({ success: false, error: 'Terlalu banyak permintaan.' });
      return false;
    }
    return true;
  }),
  clientIp: vi.fn(() => '127.0.0.1'),
}));

const logActivitySpy = vi.hoisted(() => vi.fn(async () => {}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: () => (_req, _res, next) => next(),
    logActivity: (...args) => logActivitySpy(...args),
  };
});

process.env.R2_ACCOUNT_ID = 'acc';
process.env.R2_ACCESS_KEY_ID = 'key';
process.env.R2_SECRET_ACCESS_KEY = 'secret';
process.env.R2_PUBLIC_URL = 'https://cdn.example';
process.env.JWT_SECRET = 'test-secret-panjang-minimal-tiga-puluh-dua-karakter';

async function dispatch(router, method, path, { body = {}, query = {}, params = {}, user = { id: 'u1', email: 'admin@example.com', role: 'superadmin' } } = {}) {
  const layer = router.stack.find(
    (l) => l.route && l.route.path === path && l.route.methods[method.toLowerCase()],
  );
  if (!layer) throw new Error(`Route ${method} ${path} tidak ditemukan`);

  const headers = {};
  const req = {
    method: method.toUpperCase(),
    url: path,
    body,
    query,
    params,
    headers: {},
    cookies: {},
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    auth: user ? { user } : undefined,
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    _headers: headers,
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; return this; },
    getHeader(k) { return headers[String(k).toLowerCase()]; },
    cookie() { return this; },
    clearCookie() { return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    send(payload) { this._body = payload; settle.resolve(); return this; },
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
  sdk.sent.length = 0;
  dbState.rows = [];
  dbState.rowCount = undefined;
  dbState.queries.length = 0;
  dbState.handler = null;
  rateCalls.length = 0;
  rateBlock.bucket = null;
  logActivitySpy.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('P2-2 — Auth rate limit & users-delete hardening', () => {
  it('memasang rate limit pada POST /auth/logout dan GET /auth/me', async () => {
    const { default: authRouter } = await import('../auth.js');

    await dispatch(authRouter, 'POST', '/logout', { user: null });
    expect(rateCalls.some((c) => c.bucket === 'auth-logout')).toBe(true);

    rateCalls.length = 0;
    await dispatch(authRouter, 'GET', '/me', { user: null });
    expect(rateCalls.some((c) => c.bucket === 'auth-me')).toBe(true);
  });

  it('POST /users-delete menaikkan token_version dan membalas 404 saat rowCount === 0', async () => {
    const { default: extraRouter } = await import('../extra.js');

    dbState.handler = async (sql) => {
      if (sql.includes('SELECT role, is_active FROM users')) return { rows: [], rowCount: 0 };
      if (sql.includes('UPDATE users')) return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 0 };
    };
    const missing = await dispatch(extraRouter, 'POST', '/users-delete', {
      body: { user_id: 'u_hilang' },
    });
    expect(missing.status).toBe(404);
    expect(logActivitySpy).not.toHaveBeenCalled();

    dbState.queries.length = 0;
    dbState.handler = async (sql) => {
      if (sql.includes('SELECT role, is_active FROM users')) {
        return { rows: [{ role: 'admin', is_active: true }], rowCount: 1 };
      }
      if (sql.includes('UPDATE users')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    };
    const ok = await dispatch(extraRouter, 'POST', '/users-delete', {
      body: { user_id: 'u_target' },
    });
    expect(ok.status).toBe(200);
    const updateSql = dbState.queries.find((q) => q.sql.includes('UPDATE users'))?.sql || '';
    expect(updateSql).toContain('token_version = token_version + 1');
    expect(logActivitySpy).toHaveBeenCalledTimes(1);
  });
});

describe('P2-3 — admin.js memeriksa rowCount === 0 ketat tanpa merusak mock rowCount: undefined', () => {
  const CASES = [
    ['updateTheme', { id: 'thm_x', data: { name: 'Tema Baru' } }],
    ['deleteTheme', { id: 'thm_x' }],
    ['deleteAlbum', { id: 'alb_x' }],
    ['setAlbumCover', { id: 'alb_x', coverPhotoUrl: 'https://cdn.example/gallery/a.jpg' }],
    ['deleteAlbumPhoto', { id: 'pho_x' }],
    ['linkAlbumToEvent', { id: 'alb_x', eventId: 'evt_1' }],
    ['deleteEventArea', { id: 'era_x' }],
    ['deleteAreaPhoto', { id: 'aph_x' }],
    ['updateNewsArticle', { id: 'nws_x', data: { title: 'Judul' } }],
    ['deleteNewsArticle', { id: 'nws_x' }],
    ['deleteEventProposal', { eventId: 'evt_x' }],
    ['updateSponsorLeadStatus', { id: 'sld_x', status: 'contacted' }],
    ['deleteSponsorLead', { id: 'sld_x' }],
  ];

  it.each(CASES)('%s membalas 404 tanpa logActivity saat rowCount === 0', async (action, payload) => {
    const { default: adminRouter } = await import('../admin.js');
    dbState.handler = async () => ({ rows: [], rowCount: 0 });

    const res = await dispatch(adminRouter, 'POST', '/:action', {
      params: { action },
      body: { action, ...payload },
    });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(logActivitySpy).not.toHaveBeenCalled();
  });

  it.each(CASES)('%s tetap lulus (200) saat mock mengembalikan { rows: [] } dengan rowCount undefined', async (action, payload) => {
    const { default: adminRouter } = await import('../admin.js');
    dbState.handler = async () => ({ rows: [] });

    const res = await dispatch(adminRouter, 'POST', '/:action', {
      params: { action },
      body: { action, ...payload },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

describe('P2-4 — Route & R2 hardening', () => {
  it('POST /instagram-sync memakai Authorization Bearer, membatasi gambar, dan tidak menimpa cache dengan [] saat gagal semua', async () => {
    process.env.APIFY_API_TOKEN = 'apify_secret_token_123';
    const { default: extraRouter } = await import('../extra.js');

    const fetchCalls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      fetchCalls.push({ url: String(url), init });
      if (String(url).includes('api.apify.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{
            url: 'https://instagram.com/p/abc/',
            shortCode: 'abc',
            displayUrl: 'http://insecure.example/x.jpg', // non-HTTPS → post throws!
          }],
        };
      }
      throw new Error('unexpected fetch');
    }));

    const failRes = await dispatch(extraRouter, 'POST', '/instagram-sync', {
      body: { urls: ['https://instagram.com/p/abc/'] },
    });

    // Token Apify TIDAK boleh bocor di query string; harus di header Authorization.
    expect(fetchCalls[0].url).not.toContain('apify_secret_token_123');
    expect(fetchCalls[0].url).not.toContain('token=');
    expect(fetchCalls[0].init?.headers?.Authorization).toBe('Bearer apify_secret_token_123');
    expect(fetchCalls[0].init?.signal).toBeDefined();

    // Semua post gagal → 502 dan TIDAK menulis [] ke site_settings.
    expect(failRes.status).toBe(502);
    expect(dbState.queries.some((q) => q.sql.includes('instagram_cache'))).toBe(false);

    // Sekarang uji pembatasan tipe konten gambar (tolak text/html ke R2).
    sdk.sent.length = 0;
    dbState.queries.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('api.apify.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{
            url: 'https://instagram.com/p/ok1/',
            shortCode: 'ok1',
            displayUrl: 'https://cdninstagram.com/img.html',
          }],
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
        arrayBuffer: async () => new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]).buffer,
      };
    }));

    const htmlImgRes = await dispatch(extraRouter, 'POST', '/instagram-sync', {
      body: { urls: ['https://instagram.com/p/ok1/'] },
    });
    expect(htmlImgRes.status).toBe(200);
    // Tidak boleh mengunggah text/html ke R2!
    expect(sdk.sent).toHaveLength(0);
    expect(htmlImgRes.body.data.posts[0].cachedImageUrl).toBe('');
  });

  it('GET /survey/export dan GET /tenant/export menyanitasi filename Content-Disposition & memasang rate limit', async () => {
    const { default: surveyRouter } = await import('../survey.js');
    const { default: tenantRouter } = await import('../tenant.js');

    dbState.rows = [{ id: 'r1', survey_type: 'public', status: 'submitted', created_at: '2026-12-01' }];

    const evilId = 'evt_1"\r\nX-Injected: 1/../../evil';
    const sRes = await dispatch(surveyRouter, 'GET', '/export', {
      query: { event_id: evilId },
    });
    expect(sRes.status).toBe(200);
    expect(sRes.headers['content-disposition']).toMatch(/^attachment; filename="survey-[a-zA-Z0-9_-]+-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(rateCalls.some((c) => c.bucket === 'survey-export')).toBe(true);

    rateCalls.length = 0;
    const tRes = await dispatch(tenantRouter, 'GET', '/export', {
      query: { event_id: evilId },
    });
    expect(tRes.status).toBe(200);
    expect(tRes.headers['content-disposition']).toMatch(/^attachment; filename="tenant-survey-[a-zA-Z0-9_-]+-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(rateCalls.some((c) => c.bucket === 'tenant-export')).toBe(true);
  });

  it('GET /tenant/tenants fail-closed 500 sebelum memanggil upstream MID saat MID_API_KEY kosong', async () => {
    const prevKey = process.env.MID_API_KEY;
    delete process.env.MID_API_KEY;
    vi.resetModules();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    try {
      const { default: tenantRouter } = await import('../tenant.js');
      const res = await dispatch(tenantRouter, 'GET', '/tenants', {
        query: { q: 'kopi' },
        user: null,
      });
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ success: false, error: 'Konfigurasi server tidak lengkap' });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      if (prevKey !== undefined) process.env.MID_API_KEY = prevKey;
      else process.env.MID_API_KEY = 'test-mid-key';
      vi.resetModules();
    }
  });

  it('GET /areas hanya mengembalikan area_photos milik area aktif', async () => {
    const { default: publicRouter } = await import('../public.js');
    dbState.handler = async (sql) => {
      // Query area_photos kini membawa subquery `FROM event_areas`; cek
      // area_photos lebih dulu agar tidak salah cocok ke cabang event_areas.
      if (/FROM area_photos/i.test(sql)) {
        return {
          rows: [
            { id: 'p1', area_id: 'era_active', url: 'https://cdn.example/areas/1.jpg', sort_order: 0 },
            { id: 'p2', area_id: 'era_hidden', url: 'https://cdn.example/areas/2.jpg', sort_order: 1 },
          ],
          rowCount: 2,
        };
      }
      if (/FROM event_areas/i.test(sql)) {
        return { rows: [{ id: 'era_active', name: 'Atrium', is_active: true }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    };

    const res = await dispatch(publicRouter, 'GET', '/areas', { user: null });
    expect(res.status).toBe(200);
    expect(res.body.data.photos).toEqual([
      { id: 'p1', area_id: 'era_active', url: 'https://cdn.example/areas/1.jpg', sort_order: 0 },
    ]);
  });

  it('GET /letters/:id memasang Cache-Control: private, no-store dan X-Robots-Tag: noindex', async () => {
    const { default: publicRouter } = await import('../public.js');
    dbState.rows = [{ id: 'ltr_1', status: 'active', letter_data: {} }];

    const res = await dispatch(publicRouter, 'GET', '/letters/:id', {
      params: { id: 'ltr_1' },
      user: null,
    });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['x-robots-tag']).toBe('noindex, nofollow');
  });

  it('POST /r2/delete mencatat logActivity r2_delete setelah objek dihapus', async () => {
    const { default: r2Router } = await import('../../r2.js');
    const user = { id: 'u_staff', email: 'staff@example.com', role: 'admin' };

    const res = await dispatch(r2Router, 'POST', '/delete', {
      body: { fileName: 'gallery/1700000000-foto.jpg' },
      user,
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(logActivitySpy).toHaveBeenCalledTimes(1);
    expect(logActivitySpy.mock.calls[0].slice(0, 5)).toEqual([
      user,
      'r2_delete',
      'r2',
      'gallery/1700000000-foto.jpg',
      null,
    ]);
  });

  it('admin.js tidak menumpahkan objek err mentah (err.detail PII) ke console.error saat 500', async () => {
    const { default: adminRouter } = await import('../admin.js');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    dbState.handler = async () => {
      throw Object.assign(new Error('insert failed'), {
        code: 'XX000',
        detail: 'Key (email)=(rahasia.pii@example.com) corrupted',
      });
    };

    try {
      const res = await dispatch(adminRouter, 'POST', '/:action', {
        params: { action: 'listEvents' },
        body: { action: 'listEvents' },
      });
      expect(res.status).toBe(500);
      const dumped = errSpy.mock.calls.flat().map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ');
      expect(dumped).not.toContain('rahasia.pii@example.com');
      expect(dumped).toContain('XX000: insert failed');
    } finally {
      errSpy.mockRestore();
    }
  });

  it('JWT_SECRET lemah (< 32 karakter / placeholder) ditolak di NODE_ENV=production tetapi tetap jalan di test/dev (P2-2c)', async () => {
    const prevSecret = process.env.JWT_SECRET;
    const prevEnv = process.env.NODE_ENV;
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      process.env.JWT_SECRET = 'change_me';
      process.env.NODE_ENV = 'production';
      vi.resetModules();
      const prodAuth = await import('../../auth.js');
      const prodSession = await prodAuth.authenticate(
        { headers: {}, cookies: {}, ip: '127.0.0.1', socket: {} },
        { cookie() {}, clearCookie() {} },
      );
      expect(prodSession).toBeNull();

      process.env.NODE_ENV = 'test';
      vi.resetModules();
      const testAuth = await import('../../auth.js');
      const token = await testAuth.signAccess({
        id: 'u1', email: 'a@b.com', display_name: 'A', role: 'admin', token_version: 0,
      });
      expect(typeof token).toBe('string');
      expect(token.length).toBeGreaterThan(10);
    } finally {
      process.env.JWT_SECRET = prevSecret;
      process.env.NODE_ENV = prevEnv;
      errSpy.mockRestore();
      vi.resetModules();
    }
  });

  it('schemas.js menerjemahkan pesan bawaan Zod bahasa Inggris ke Bahasa Indonesia', async () => {
    const { validateAction } = await import('../../lib/schemas.js');
    const missing = validateAction({ action: 'deleteEvent' });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain('id: wajib diisi');
    expect(missing.error).not.toContain('Required');

    const badType = validateAction({ action: 'updateEvent', id: 'evt_1', data: { priority: 99 } });
    expect(badType.ok).toBe(false);
    expect(badType.error).toContain('data.priority');
    expect(badType.error).not.toMatch(/Invalid enum value|Expected/i);
  });
});
