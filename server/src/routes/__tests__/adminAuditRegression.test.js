/**
 * Regresi audit 2026-11-28 (router admin):
 *  - F-02: demo tidak boleh menerima `id`/`pdf_url` dari listLetters (keduanya
 *    membuka GET /letters/:id yang publik tanpa masking).
 *  - F-03: validasi zod mengikuti `req.params.action`, bukan `body.action`.
 *  - F-12: restoreDraft menolak draft yang sudah terbit (`published = false`
 *    di WHERE), dan deleteDraft menyimpan guard atomiknya.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], queries: [], sql: '' };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.sql = sql;
      dbState.queries.push({ sql, params: params || [] });
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql) => {
        dbState.queries.push({ sql, params: [] });
        return { rows: [], rowCount: 0 };
      },
    })),
  },
}));

const r2Mocks = vi.hoisted(() => ({
  deleteR2File: vi.fn(async () => {}),
  headR2File: vi.fn(async () => ({ ok: true, contentLength: 1024 })),
  verifyMimeMagicBytes: vi.fn(async () => ({ ok: true })),
}));

vi.mock('../../r2.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    deleteR2File: (...args) => r2Mocks.deleteR2File(...args),
    headR2File: (...args) => r2Mocks.headR2File(...args),
    verifyMimeMagicBytes: (...args) => r2Mocks.verifyMimeMagicBytes(...args),
  };
});

const ROLE = { current: 'admin' };
vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

async function callAction(paramsAction, bodyAction, extra = {}) {
  const { default: router } = await import('../admin.js');
  const req = {
    method: 'POST',
    url: `/${paramsAction}`,
    body: { action: bodyAction, ...extra },
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params: { action: paramsAction },
    query: {},
    auth: { user: { id: 'u1', email: 'admin@example.com', role: ROLE.current } },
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
  const layer = router.stack.find((l) => l.route && l.route.path === '/:action' && l.route.methods.post);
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

beforeEach(() => {
  dbState.rows = [];
  dbState.queries = [];
  r2Mocks.deleteR2File.mockClear();
  r2Mocks.headR2File.mockClear();
  r2Mocks.verifyMimeMagicBytes.mockClear();
});

describe('F-02 — listLetters untuk demo', () => {
  it('tidak mengirim id/pdf_url dan PII di letter_data disamarkan', async () => {
    ROLE.current = 'demo';
    dbState.rows = [{
      id: 'ltr_1',
      event_id: 'evt_1',
      draft_event_id: null,
      letter_data: { pic: 'Budi Santoso', phone: '081234567890' },
      pdf_url: 'https://cdn.example.com/letters/ltr_1.pdf',
      created_at: '2026-11-01T00:00:00.000Z',
      created_by: 'u1',
      status: 'active',
    }];
    const { status, body } = await callAction('listLetters', 'listLetters');
    expect(status).toBe(200);
    expect(body.data[0].id).toBeUndefined();
    expect(body.data[0].pdf_url).toBeUndefined();
    expect(body.data[0].letter_data.pic).not.toBe('Budi Santoso');
    ROLE.current = 'admin';
  });
});

describe('F-03 — validasi mengikuti aksi URL', () => {
  it('menolak payload mentah saat body.action berbeda dari params.action', async () => {
    const { status, body } = await callAction('createLetter', 'unknown');
    expect(status).toBe(400);
    expect(String(body?.error || '')).toMatch(/Isian belum lengkap/);
  });

  it('kontrol: body.action yang cocok tetap divalidasi', async () => {
    const { status } = await callAction('createLetter', 'createLetter');
    expect(status).toBe(400);
  });
});

describe('F-12 — guard published pada aksi draft', () => {
  it('restoreDraft memakai guard atomik published IS NOT TRUE', async () => {
    dbState.rows = [];
    await callAction('restoreDraft', 'restoreDraft', { id: 'drf_1' });
    const q = dbState.queries.find((x) => /UPDATE draft_events SET progress = 'draft'/i.test(x.sql));
    expect(q?.sql).toContain('published IS NOT TRUE');
  });

  it('deleteDraft memakai guard atomik published IS NOT TRUE', async () => {
    dbState.rows = [];
    await callAction('deleteDraft', 'deleteDraft', { id: 'drf_1' });
    const q = dbState.queries.find((x) => /UPDATE draft_events SET progress = 'cancel'/i.test(x.sql));
    expect(q?.sql).toContain('published IS NOT TRUE');
  });
});

describe('P0-2 — nama aksi prototype tidak menjatuhkan proses Express', () => {
  it.each(['toString', 'constructor', 'valueOf', 'hasOwnProperty'])('menolak aksi %s secara bersih tanpa melempar TypeError', async (action) => {
    const { status, body } = await callAction(action, action);
    expect(status).toBe(200);
    expect(body.success).toBe(false);
    expect(String(body.error || '')).toMatch(/Aksi tidak dikenal/i);
  });
});

describe('P0-4 — penghapusan & verifikasi media R2 di admin tidak menerima URL arbitrer', () => {
  it('deleteEventPhoto menolak ID tak ada tanpa menghapus body.url dari R2', async () => {
    dbState.rows = [];
    const { body } = await callAction('deleteEventPhoto', 'deleteEventPhoto', {
      id: 'foto-hantu',
      url: 'events/rahasia.jpg',
    });
    expect(body.success).toBe(false);
    expect(r2Mocks.deleteR2File).not.toHaveBeenCalled();
  });

  it('setEventProposal menolak fileUrl di luar proposals/ tanpa menyentuh atau menghapus R2', async () => {
    const { status, body } = await callAction('setEventProposal', 'setEventProposal', {
      eventId: 'evt_1',
      fileUrl: 'https://cdn.example/events/poster-orang-lain.jpg',
      fileName: 'x.pdf',
      mimeType: 'application/pdf',
    });
    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(r2Mocks.headR2File).not.toHaveBeenCalled();
    expect(r2Mocks.verifyMimeMagicBytes).not.toHaveBeenCalled();
    expect(r2Mocks.deleteR2File).not.toHaveBeenCalled();
  });
});
