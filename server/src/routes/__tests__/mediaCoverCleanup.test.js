/**
 * O-17 — hapus foto album/area yang sedang jadi cover mengosongkan
 * `cover_photo_url` di server (bukan hanya state lokal klien), dan R2 dihapus
 * sekali di server.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = vi.hoisted(() => ({
  queries: [],
  handler: null,
}));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      dbState.queries.push({ sql: String(sql), params });
      if (dbState.handler) return dbState.handler(String(sql), params);
      return { rows: [], rowCount: 0 };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params = []) => {
        dbState.queries.push({ sql: String(sql), params });
        return { rows: [], rowCount: 0 };
      },
    })),
  },
}));

const r2Mocks = vi.hoisted(() => ({ deleteR2File: vi.fn(async () => {}) }));

vi.mock('../../r2.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, deleteR2File: (...args) => r2Mocks.deleteR2File(...args) };
});

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next(), logActivity: vi.fn(async () => {}) };
});

async function callAction(action, body) {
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

beforeEach(() => {
  dbState.queries = [];
  r2Mocks.deleteR2File.mockClear();
});

describe('O-17 — cover dikosongkan saat foto cover dihapus', () => {
  it('deleteAlbumPhoto mengosongkan cover album yang menunjuk foto terhapus', async () => {
    dbState.handler = async (sql) => {
      if (sql.startsWith('SELECT url')) return { rows: [{ url: 'https://cdn.example/gallery/a.jpg' }], rowCount: 1 };
      if (sql.startsWith('DELETE FROM event_photos')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    };

    const { status, body } = await callAction('deleteAlbumPhoto', { id: 'pho_1' });
    expect(status).toBe(200);
    expect(body).toEqual({ success: true });

    const coverUpdate = dbState.queries.find((q) => q.sql.startsWith('UPDATE photo_albums SET cover_photo_url'));
    expect(coverUpdate).toBeTruthy();
    expect(coverUpdate.sql).toContain('WHERE cover_photo_url = $1');
    expect(coverUpdate.params).toEqual(['https://cdn.example/gallery/a.jpg']);
    expect(r2Mocks.deleteR2File).toHaveBeenCalledTimes(1);
  });

  it('deleteAreaPhoto mengosongkan cover area yang menunjuk foto terhapus', async () => {
    dbState.handler = async (sql) => {
      if (sql.startsWith('SELECT url')) return { rows: [{ url: 'https://cdn.example/areas/a.jpg' }], rowCount: 1 };
      if (sql.startsWith('DELETE FROM area_photos')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    };

    const { status, body } = await callAction('deleteAreaPhoto', { id: 'aph_1' });
    expect(status).toBe(200);
    expect(body).toEqual({ success: true });

    const coverUpdate = dbState.queries.find((q) => q.sql.startsWith('UPDATE event_areas SET cover_photo_url'));
    expect(coverUpdate).toBeTruthy();
    expect(coverUpdate.params).toEqual(['https://cdn.example/areas/a.jpg']);
    expect(r2Mocks.deleteR2File).toHaveBeenCalledTimes(1);
  });

  it('deleteEventPhoto juga mengosongkan cover album yang menunjuk URL itu', async () => {
    dbState.handler = async (sql) => {
      if (sql.startsWith('DELETE FROM event_photos')) return { rows: [{ url: 'https://cdn.example/gallery/cover.jpg' }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    };

    const { status } = await callAction('deleteEventPhoto', { id: 'pho_2' });
    expect(status).toBe(200);
    const coverUpdate = dbState.queries.find((q) => q.sql.startsWith('UPDATE photo_albums SET cover_photo_url'));
    expect(coverUpdate).toBeTruthy();
    expect(coverUpdate.params).toEqual(['https://cdn.example/gallery/cover.jpg']);
    expect(r2Mocks.deleteR2File).toHaveBeenCalledTimes(1);
  });
});
