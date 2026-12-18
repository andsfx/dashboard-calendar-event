/**
 * Regresi P2 pada dua aksi admin:
 *
 *   1. `deleteEvent` tidak boleh merebut foto milik album. Satu baris
 *      `event_photos` bisa ber-`event_id` DAN `album_id` (createEventPhoto
 *      menerima album_id), dan baris itu masih tampil di GET /albums/:slug.
 *      Kontrak: baris ber-album hanya dilepas (`event_id = ''`), baris tanpa
 *      album dihapus dan URL-nya dibersihkan dari R2 SETELAH commit.
 *   2. Kuota harian `getInsightNarrative` dihitung per hari WIB, bukan UTC.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  queries: [],
  quotaUsed: 0,
  deleteEventRowCount: 1,
  deletedPhotoUrls: [{ url: 'https://cdn.example.com/gallery/a.jpg' }],
}));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      state.queries.push({ sql: String(sql), params: params || [] });
      if (/FROM activity_logs/.test(sql)) return { rows: [{ used: state.quotaUsed }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params) => {
        state.queries.push({ sql: String(sql), params: params || [] });
        if (/DELETE FROM event_photos/.test(sql)) return { rows: state.deletedPhotoUrls, rowCount: state.deletedPhotoUrls.length };
        if (/DELETE FROM events/.test(sql)) return { rows: [], rowCount: state.deleteEventRowCount };
        return { rows: [], rowCount: 1 };
      },
    })),
  },
}));

const r2 = vi.hoisted(() => ({ deleted: [] }));
vi.mock('../../r2.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, deleteR2File: vi.fn(async (url) => { r2.deleted.push(url); }) };
});

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

vi.mock('../../lib/ai.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    isAiEnabled: () => true,
    generateInsightNarrative: vi.fn(async () => ({ ok: true, summary: 'Ringkasan' })),
  };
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
  };
  const layer = router.stack.find((l) => l.route && l.route.path === '/:action' && l.route.methods.post);
  const chain = layer.route.stack.map((s) => s.handle);
  const step = (err) => {
    if (err) return settle.reject(err);
    const fn = chain.shift();
    if (!fn) return settle.resolve();
    const out = fn(req, res, step);
    if (out && typeof out.then === 'function') out.then(() => {}, settle.reject);
  };
  step();
  await finished;
  return { status: res.statusCode, body: res._body };
}

describe('deleteEvent', () => {
  beforeEach(() => {
    state.queries = [];
    state.deleteEventRowCount = 1;
    state.deletedPhotoUrls = [{ url: 'https://cdn.example.com/gallery/a.jpg' }];
    r2.deleted = [];
  });

  it('melepas foto ber-album dan menghapus R2 hanya untuk foto yang benar-benar dihapus', async () => {
    const { status } = await callAction('deleteEvent', { id: 'evt_1' });
    expect(status).toBe(200);

    const detach = state.queries.find((q) => /UPDATE event_photos SET event_id = ''/.test(q.sql));
    expect(detach).toBeTruthy();
    expect(detach.params).toEqual(['evt_1']);

    // R2 cleanup hanya setelah transaksi, dan hanya URL yang dihapus barisnya.
    expect(r2.deleted).toEqual(['https://cdn.example.com/gallery/a.jpg']);
  });

  it('event tidak ditemukan tidak menghapus objek R2', async () => {
    state.deleteEventRowCount = 0;
    const { status, body } = await callAction('deleteEvent', { id: 'evt_hilang' });
    expect(status).toBe(200);
    expect(body.success).toBe(false);
    expect(r2.deleted).toEqual([]);
  });
});

describe('getInsightNarrative kuota harian', () => {
  beforeEach(() => { state.queries = []; });

  it('menghitung kuota dari awal hari WIB', async () => {
    state.quotaUsed = 0;
    const { status } = await callAction('getInsightNarrative', { insights: [{ severity: 'info', title: 'A', body: 'B' }] });
    expect(status).toBe(200);
    const quota = state.queries.find((q) => /FROM activity_logs/.test(q.sql));
    expect(quota.sql).toContain("AT TIME ZONE 'Asia/Jakarta'");
    expect(quota.sql).not.toMatch(/date_trunc\('day', NOW\(\)\)/);
  });

  it('menolak setelah 50 panggilan di hari yang sama', async () => {
    state.quotaUsed = 50;
    const { status, body } = await callAction('getInsightNarrative', { insights: [{ severity: 'info', title: 'A', body: 'B' }] });
    expect(status).toBe(200);
    expect(body.success).toBe(false);
    expect(body.error).toContain('Kuota');
  });
});
