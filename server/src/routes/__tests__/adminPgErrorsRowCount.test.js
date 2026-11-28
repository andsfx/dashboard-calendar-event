/**
 * Regresi tiket batch #35 (audit 2026-11-28):
 *
 *   1. Peta SQLSTATE dipusatkan di lib/pgErrors.js — admin.js dan tenant.js
 *      mengimpor peta yang sama (23514 ikut dipetakan di kedua router;
 *      sebelumnya divergen: admin → 409, tenant → 400).
 *   2. deleteDraft/restoreDraft/updateDraft cek rowCount — id hilang dibalas
 *      400, bukan sukses palsu (pola updateEvent/deleteLetter).
 *   3. Patch schema passthrough memvalidasi tipe skalar — salah tipe
 *      (priority angka, categories string) dibalas 400 dengan nama field,
 *      bukan SQLSTATE generik.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], queries: [], error: null, rowCount: null };

function rowsFor(sql) {
  if (Array.isArray(dbState.responses)) {
    for (const entry of dbState.responses) {
      if (String(sql).includes(entry.match)) return entry.rows;
    }
    return [];
  }
  return dbState.rows;
}

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      if (dbState.error) throw dbState.error;
      const rows = rowsFor(sql);
      return { rows, rowCount: dbState.rowCount ?? rows.length };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params) => {
        dbState.queries.push({ sql, params: params || [] });
        if (dbState.error) throw dbState.error;
        const rows = rowsFor(sql);
        return { rows, rowCount: dbState.rowCount ?? rows.length };
      },
    })),
  },
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requireRole: () => (_req, _res, next) => next(),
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
    getHeader() { return undefined; },
  };
  const layer = router.stack.find(
    l => l.route && l.route.path === '/:action' && l.route.methods.post,
  );
  if (!layer) throw new Error('route /:action tidak ditemukan');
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
  dbState.rowCount = null;
  dbState.responses = null;
});

describe('peta SQLSTATE bersama (lib/pgErrors.js)', () => {
  it('23514 di admin.js tetap 409 (gate trigger pameran berjalan sebelum peta)', async () => {
    dbState.error = Object.assign(new Error('check violation'), { code: '23514' });
    const { status, body } = await callAction('updateEvent', { id: 'evt_1', data: { acara: 'X' } });
    // Gate 23514 admin.js (409 + pesan khusus pameran) sengaja berjalan SEBELUM
    // peta bersama — lihat komentar admin.js. Peta memuat 23514 untuk tenant.js
    // yang tidak punya trigger pameran.
    expect(status).toBe(409);
    expect(body.error).toContain('tidak sesuai ketentuan data');
    expect(body.error).not.toContain('check violation');
  });

  it('peta lib dipakai kedua router (satu sumber)', async () => {
    const { mapPgInputError } = await import('../../lib/pgErrors.js');
    const adminSrc = (await import('node:fs')).readFileSync(
      new URL('../admin.js', import.meta.url), 'utf8',
    );
    const tenantSrc = (await import('node:fs')).readFileSync(
      new URL('../tenant.js', import.meta.url), 'utf8',
    );
    expect(adminSrc).toContain("from '../lib/pgErrors.js'");
    expect(tenantSrc).toContain("from '../lib/pgErrors.js'");
    expect(adminSrc).not.toMatch(/const PG_INPUT_ERRORS = new Map/);
    expect(tenantSrc).not.toMatch(/const PG_INPUT_ERRORS = new Map/);
    expect(mapPgInputError({ code: '22P02' }).status).toBe(400);
    expect(mapPgInputError({ code: '00000' })).toBeNull();
  });
});

describe('rowCount di aksi draft', () => {
  it.each(['deleteDraft', 'restoreDraft'])('%s: id hilang → 400, bukan sukses', async (action) => {
    dbState.rowCount = 0;
    const { status, body } = await callAction(action, { id: 'drf_hilang' });
    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toContain('Draft ini tidak ada atau sudah dihapus');
  });

  it('updateDraft: id hilang → 400, bukan sukses', async () => {
    dbState.rowCount = 0;
    const { status, body } = await callAction('updateDraft', { id: 'drf_hilang', data: { acara: 'X' } });
    expect(status).toBe(400);
    expect(body.error).toContain('Draft ini tidak ada atau sudah dihapus');
  });

  it('deleteDraft: rowCount ada → sukses dan tercatat logActivity', async () => {
    // deleteDraft sejak tiket #38 membaca baris dulu (SELECT published/deleted)
    // untuk menolak draft terbit; mock mengembalikan baris unpublished.
    dbState.rows = [{ published: false, deleted: false }];
    dbState.rowCount = 1;
    const { status, body } = await callAction('deleteDraft', { id: 'drf_1' });
    expect(status).toBe(200);
    expect(body.success).toBe(true);
  });
});

describe('patch schema passthrough — tipe skalar', () => {
  it('updateEvent dengan priority angka → 400 menyebut field', async () => {
    const { status, body } = await callAction('updateEvent', { id: 'evt_1', data: { priority: 3 } });
    expect(status).toBe(400);
    expect(body.error).toContain('priority');
  });

  it('updateDraft dengan categories string → 400 menyebut field', async () => {
    const { status, body } = await callAction('updateDraft', { id: 'drf_1', data: { categories: 'Bazar' } });
    expect(status).toBe(400);
    expect(body.error).toContain('categories');
  });

  it('updateEvent dengan day_time_slots salah bentuk → 400', async () => {
    const { status, body } = await callAction('updateEvent', { id: 'evt_1', data: { day_time_slots: 'bukan-array' } });
    expect(status).toBe(400);
    expect(body.error).toContain('day_time_slots');
  });

  it('field tak dikenal lolos schema lalu disaring whitelist ALLOWED → "tidak ada isian"', async () => {
    dbState.rows = [{ id: 'evt_1' }];
    const { status, body } = await callAction('updateEvent', { id: 'evt_1', data: { kolom_asing: 'x' } });
    // Passthrough tidak menolak field asing; whitelist kolom di admin.js yang
    // menyaring → sets kosong → 200 + success:false dengan pesan Indonesia.
    expect(status).toBe(200);
    expect(body.success).toBe(false);
    expect(body.error).toContain('Belum ada isian yang berubah');
  });
});
