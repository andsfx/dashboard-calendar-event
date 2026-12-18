/**
 * Kunci nomor surat di `createLetter`.
 *
 * Nomor surat dihasilkan klien (`suggestNumber` dari daftar yang ada), jadi dua
 * admin yang menyimpan hampir bersamaan bisa mendapat nomor sama. Kontrak:
 *   - cek duplikat + INSERT berjalan di SATU transaksi di bawah
 *     `pg_advisory_xact_lock` per (docType, nomorSurat);
 *   - nomor yang masih aktif (status <> 'deleted') → 409, tanpa INSERT;
 *   - nomor dari surat terhapus boleh dipakai ulang;
 *   - `letterData` tanpa nomor → langsung INSERT (tanpa lock).
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ queries: [], dupRows: [], insertRows: [{ id: 'ltr_baru' }] }));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      state.queries.push({ sql: String(sql), params: params || [] });
      return { rows: [], rowCount: 0 };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params) => {
        state.queries.push({ sql: String(sql), params: params || [] });
        if (/FROM generated_letters/.test(sql)) return { rows: state.dupRows, rowCount: state.dupRows.length };
        if (/INSERT INTO generated_letters/.test(sql)) return { rows: state.insertRows, rowCount: 1 };
        return { rows: [], rowCount: 0 };
      },
    })),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

async function callCreateLetter(letterData) {
  const { default: router } = await import('../admin.js');
  const req = {
    method: 'POST',
    url: '/createLetter',
    body: { action: 'createLetter', eventId: 'evt_1', letterData },
    headers: {},
    ip: '127.0.0.1',
    socket: {},
    params: { action: 'createLetter' },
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

describe('createLetter — kunci nomor surat', () => {
  beforeEach(() => {
    state.queries = [];
    state.dupRows = [];
    state.insertRows = [{ id: 'ltr_baru' }];
  });

  it('mengunci nomor lalu INSERT dalam transaksi yang sama', async () => {
    const { status, body } = await callCreateLetter({ nomorSurat: '001/MMB/MKT.MC/I/2026', docType: 'ske' });
    expect(status).toBe(200);
    expect(body.success).toBe(true);
    const lockIdx = state.queries.findIndex((q) => q.sql.includes('pg_advisory_xact_lock'));
    const checkIdx = state.queries.findIndex((q) => q.sql.includes('FROM generated_letters'));
    const insertIdx = state.queries.findIndex((q) => q.sql.includes('INSERT INTO generated_letters'));
    expect(lockIdx).toBeGreaterThanOrEqual(0);
    expect(state.queries[lockIdx].params[0]).toBe('generated-letter:ske:001/MMB/MKT.MC/I/2026');
    expect(checkIdx).toBeGreaterThan(lockIdx);
    expect(insertIdx).toBeGreaterThan(checkIdx);
  });

  it('menolak 409 nomor yang masih dipakai surat aktif, tanpa INSERT', async () => {
    state.dupRows = [{ id: 'ltr_lama' }];
    const { status, body } = await callCreateLetter({ nomorSurat: '001/MMB/MKT.MC/I/2026', docType: 'ske' });
    expect(status).toBe(409);
    expect(body.error).toContain('sudah dipakai');
    expect(state.queries.some((q) => q.sql.includes('INSERT INTO generated_letters'))).toBe(false);
  });

  it('tanpa nomor surat tidak mengunci dan tetap menyimpan', async () => {
    const { status } = await callCreateLetter({ docType: 'sik' });
    expect(status).toBe(200);
    expect(state.queries.some((q) => q.sql.includes('pg_advisory_xact_lock'))).toBe(false);
    expect(state.queries.some((q) => q.sql.includes('INSERT INTO generated_letters'))).toBe(true);
  });
});
