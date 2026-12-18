/**
 * Regresi keamanan submit anonim: URL lampiran dari payload tidak boleh
 * memberi pemanggil anonim wewenang menghapus objek R2.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── F-01 / F-06 (tenant proposals) ───────────────────────────────
const dbState = { rows: [{ id: 'tep_1' }], queries: [] };
const r2State = { magic: { ok: true }, head: { ok: true, contentLength: 1024 }, create: { ok: true } };

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params) => {
      dbState.queries.push({ sql, params: params || [] });
      return { rows: dbState.rows, rowCount: dbState.rows.length };
    }),
    withTransaction: vi.fn(async (fn) => fn({ query: async () => ({ rows: [], rowCount: 0 }) })),
  },
}));

vi.mock('../../lib/rateLimit.js', () => ({
  clientIp: () => '127.0.0.1',
  enforceRateLimit: () => true,
}));

vi.mock('../../r2.js', () => ({
  R2_PUBLIC_URL: 'https://cdn.test',
  MAX_PROPOSAL_BYTES: 20 * 1024 * 1024,
  r2Ready: true,
  createPresignedUpload: vi.fn(async ({ folder, contentType }) => (
    r2State.create.ok
      ? { ok: true, uploadUrl: 'https://upload.test', publicUrl: `https://cdn.test/${folder}file.pdf`, key: `${folder}file.pdf`, contentType }
      : r2State.create
  )),
  headR2File: vi.fn(async () => r2State.head),
  verifyMimeMagicBytes: vi.fn(async () => r2State.magic),
  deleteR2File: vi.fn(async () => {}),
}));

vi.mock('../../auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

async function callTenant(path, body) {
  const { default: router } = await import('../tenantProposals.js');
  const layer = router.stack.find((l) => l.route && l.route.path === path && l.route.methods.post);
  if (!layer) throw new Error(`route POST ${path} tidak ditemukan`);
  const req = { method: 'POST', url: path, body, headers: {}, ip: '127.0.0.1', socket: {}, params: {}, query: {} };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle.resolve(); return this; },
    setHeader() {},
    getHeader() {},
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
  return { status: res.statusCode, body: res._body };
}

const future = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const VALID_PROPOSAL = {
  tenantName: 'Tenant Uji',
  contactName: 'Budi Santoso',
  phone: '081234567890',
  eventTitle: 'Bazar Uji',
  eventDescription: 'Deskripsi acara uji yang cukup panjang untuk lolos validasi.',
  proposedStart: future,
};

beforeEach(() => {
  vi.clearAllMocks();
  dbState.rows = [{ id: 'tep_1' }];
  dbState.queries = [];
  r2State.magic = { ok: true };
  r2State.head = { ok: true, contentLength: 1024 };
  r2State.create = { ok: true };
});

describe('POST /tenant-event-proposals — submit anonim tidak menghapus objek R2', () => {
  it('URL luar tenant-proposals/ ditolak tanpa deleteR2File', async () => {
    const { deleteR2File } = await import('../../r2.js');
    const { status } = await callTenant('/tenant-event-proposals', {
      ...VALID_PROPOSAL,
      proposalFileUrl: 'https://cdn.test/events/poster.jpg',
      proposalFileName: 'poster.jpg',
      proposalMimeType: 'image/jpeg',
    });
    expect(status).toBe(400);
    expect(deleteR2File).not.toHaveBeenCalled();
  });

  it('objek di folder unggahan sendiri yang gagal magic bytes tidak dihapus', async () => {
    const { deleteR2File } = await import('../../r2.js');
    r2State.magic = { ok: false, error: 'Isi file tidak sesuai.' };
    const url = 'https://cdn.test/tenant-proposals/lampiran.pdf';
    const { status } = await callTenant('/tenant-event-proposals', {
      ...VALID_PROPOSAL,
      proposalFileUrl: url,
      proposalFileName: 'lampiran.pdf',
      proposalMimeType: 'application/pdf',
    });
    expect(status).toBe(400);
    expect(deleteR2File).not.toHaveBeenCalled();
  });
});

describe('F-06 — presign publik wajib size', () => {
  it('menolak presign tenant tanpa size', async () => {
    const { status, body } = await callTenant('/tenant-event-proposals/attachment', {
      contentType: 'application/pdf',
      originalName: 'proposal.pdf',
    });
    expect(status).toBe(400);
    expect(String(body?.error || '')).toMatch(/ukuran/i);
  });
});
