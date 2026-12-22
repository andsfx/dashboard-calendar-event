/**
 * Kontrak dedupe pendaftaran komunitas:
 *   - email PIC disimpan lowercase supaya kunci unik konsisten;
 *   - 23505 dari indeks unik dibalas 409 dengan kunci email + nomor telepon +
 *     tanggal acara (bukan judul acara).
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = vi.hoisted(() => ({ queries: [], error: null }));

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      dbState.queries.push({ sql, params });
      if (dbState.error) throw dbState.error;
      return { rows: [{ id: 'crg_dedupe' }], rowCount: 1 };
    }),
  },
}));

vi.mock('../../auth.js', () => ({
  requireRole: () => (_req, _res, next) => next(),
  logActivity: async () => {},
  STAFF_ROLES: ['superadmin', 'admin'],
  DEMO_ROLE: 'demo',
  DEMO_READ_ROLES: ['superadmin', 'admin', 'demo'],
  maskEmail: value => value,
  maskPiiDeep: value => value,
}));

vi.mock('../../lib/rateLimit.js', () => ({ enforceRateLimit: () => true }));

vi.mock('../../r2.js', () => ({
  R2_PUBLIC_URL: 'https://cdn.test',
  MAX_PROPOSAL_BYTES: 20 * 1024 * 1024,
  r2Ready: true,
  createPresignedUpload: vi.fn(),
  headR2File: vi.fn(),
  verifyMimeMagicBytes: vi.fn(),
  deleteR2File: vi.fn(async () => {}),
}));

async function submit(body) {
  const { default: router } = await import('../extra.js');
  const layer = router.stack.find(item => item.route?.path === '/registrations' && item.route.methods.post);
  if (!layer) throw new Error('route POST /registrations tidak ditemukan');
  const req = {
    method: 'POST', url: '/registrations', body,
    headers: { 'user-agent': 'vitest' }, ip: '127.0.0.1', socket: {}, params: {}, query: {},
  };
  let settle;
  const finished = new Promise(resolve => { settle = resolve; });
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; settle(); return this; },
  };
  await layer.route.stack.at(-1).handle(req, res);
  await finished;
  return { status: res.statusCode, body: res.body };
}

const VALID_REGISTRATION = {
  organization_type: 'community', organization_name: 'Komunitas Test',
  pic: 'Budi Santoso', phone: '081234567890', email: 'budi@example.com',
  instagram: '@budi', preferred_date: '2026-12-30',
  description: 'Kelas musik terbuka untuk warga sekitar dengan panggung kecil.',
  community_name: 'Komunitas Test', community_type: 'musik',
};

beforeEach(() => {
  vi.clearAllMocks();
  dbState.queries = [];
  dbState.error = null;
});

describe('POST /registrations dedupe key', () => {
  it('menyimpan email dalam huruf kecil', async () => {
    const { status } = await submit({ ...VALID_REGISTRATION, email: '  Budi.Santoso@Example.COM ' });
    expect(status).toBe(200);
    const insert = dbState.queries.find(query => query.sql.includes('INSERT INTO community_registrations'));
    expect(insert.params).toContain('budi.santoso@example.com');
  });

  it('membalas 409 yang menyebut email, nomor telepon, dan tanggal acara saat 23505', async () => {
    dbState.error = Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
    const { status, body } = await submit(VALID_REGISTRATION);
    expect(status).toBe(409);
    expect(body.success).toBe(false);
    expect(body.error).toMatch(/email/i);
    expect(body.error).toMatch(/nomor telepon/i);
    expect(body.error).toMatch(/tanggal acara/i);
    expect(body.error).not.toContain('duplicate key');
  });
});
