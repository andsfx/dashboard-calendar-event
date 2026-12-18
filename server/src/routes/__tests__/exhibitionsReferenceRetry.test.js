/**
 * Kontrak retry tabrakan kode referensi `exhibition_leads.reference_code` (P2-5):
 *   - ruang kode `KOL-YYMM-XXXX` (16-bit hex per bulan) bisa bertabrakan (SQLSTATE 23505),
 *   - `POST /exhibition-leads` wajib melakukan retry hingga 5 percobaan dengan
 *     membuat `reference_code` baru pada setiap percobaan,
 *   - error non-23505 atau 23505 pada constraint selain `reference_code` tidak
 *     boleh di-retry (langsung diteruskan ke error handler),
 *   - bila 5 percobaan berturut-turut tetap tabrakan, berhenti tanpa infinite loop (500).
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = {
  insertAttempts: 0,
  insertCodes: [],
  insertHandler: null,
  program: null,
  slot: null,
};

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      if (sql.includes('FROM exhibitions') && sql.includes('publication')) {
        return { rows: dbState.program ? [dbState.program] : [], rowCount: dbState.program ? 1 : 0 };
      }
      if (sql.includes('FROM exhibition_slots') && sql.includes('WHERE id =')) {
        return { rows: dbState.slot ? [dbState.slot] : [], rowCount: dbState.slot ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO exhibition_leads')) {
        dbState.insertAttempts += 1;
        // Ambil argumen reference_code bila dikirim lewat parameter INSERT
        const refParam = params.find((p) => typeof p === 'string' && /^KOL-\d{4}-[0-9A-F]{4}$/.test(p));
        dbState.insertCodes.push(refParam || null);
        if (dbState.insertHandler) {
          return dbState.insertHandler(dbState.insertAttempts, refParam, params, sql);
        }
        return {
          rows: [{ id: 'exl_ok', reference_code: refParam || 'KOL-2612-BEEF' }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    }),
  },
}));

function makePgUniqueError(constraint = 'exhibition_leads_reference_code_key', detail = 'Key (reference_code)=(KOL-2612-AAAA) already exists.') {
  const err = new Error('duplicate key value violates unique constraint');
  err.code = '23505';
  err.constraint = constraint;
  err.detail = detail;
  return err;
}

function makeRes() {
  let settle;
  const finished = new Promise((resolve) => { settle = resolve; });
  const res = {
    statusCode: 200,
    _body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this._body = payload; settle(); return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
  };
  return { res, finished };
}

let ipCounter = 1;

async function postExhibitionLead(body) {
  const { default: router } = await import('../exhibitions.js');
  const layer = router.stack.find(
    (l) => l.route && l.route.path === '/exhibition-leads' && l.route.methods.post,
  );
  if (!layer) throw new Error('route POST /exhibition-leads tidak ditemukan');

  ipCounter += 1;
  const req = {
    method: 'POST',
    url: '/exhibition-leads',
    body,
    headers: {},
    ip: `10.99.0.${ipCounter}`,
    socket: { remoteAddress: `10.99.0.${ipCounter}` },
    params: {},
    query: {},
  };

  const { res, finished } = makeRes();
  const chain = layer.route.stack.map((s) => s.handle);
  let idx = 0;
  let forwardedError = null;

  const next = (err) => {
    if (err) {
      forwardedError = err;
      res.status(500).json({ success: false, error: err.message });
      return;
    }
    const fn = chain[idx];
    idx += 1;
    if (!fn) return;
    const out = fn(req, res, next);
    if (out && typeof out.then === 'function') {
      out.catch((e) => next(e));
    }
  };

  next();
  await finished;
  return { status: res.statusCode, body: res._body, forwardedError };
}

const VALID_PAYLOAD = {
  exhibitionId: 'exh_1',
  organizationName: 'Komunitas Lari Pagi Bekasi',
  organizationType: 'komunitas',
  contributionType: 'pengisi_aktivasi',
  conceptDescription: 'Sesi lari santai dan pemanasan bersama pengunjung mall Minggu pagi.',
  preferredSlotId: 'slot_1',
  flexibleDate: false,
  contactName: 'Dimas Pratama',
  phone: '0812-9988-7766',
  email: 'dimas@example.com',
};

beforeEach(() => {
  dbState.insertAttempts = 0;
  dbState.insertCodes = [];
  dbState.insertHandler = null;
  dbState.program = {
    id: 'exh_1',
    slug: 'sarapan-di-metmal',
    title: 'Sarapan di Metmal',
    publication: 'published',
    status: 'open',
    accepting_applications: true,
    date_end: '2026-12-27',
    date_active: true,
  };
  dbState.slot = {
    id: 'slot_1',
    exhibition_id: 'exh_1',
    slot_status: 'open',
  };
});

describe('POST /exhibition-leads — retry tabrakan reference_code (23505)', () => {
  it('berhasil pada percobaan berikutnya setelah 2x tabrakan 23505 reference_code dengan kode baru tiap percobaan', async () => {
    dbState.insertHandler = async (attempt, refCode) => {
      if (attempt < 3) {
        throw makePgUniqueError('uq_exhibition_leads_reference_code');
      }
      return {
        rows: [{ id: 'exl_3', reference_code: refCode }],
        rowCount: 1,
      };
    };

    const { status, body, forwardedError } = await postExhibitionLead(VALID_PAYLOAD);

    expect(forwardedError).toBeNull();
    expect(status).toBe(201);
    expect(dbState.insertAttempts).toBe(3);
    expect(dbState.insertCodes).toHaveLength(3);
    for (const code of dbState.insertCodes) {
      expect(code).toMatch(/^KOL-\d{4}-[0-9A-F]{4}$/);
    }
    expect(body).toEqual({
      success: true,
      id: 'exl_3',
      referenceCode: dbState.insertCodes[2],
    });
  });

  it('berhenti setelah maksimal 5 percobaan bila 23505 reference_code terus terjadi (tanpa infinite loop)', async () => {
    dbState.insertHandler = async () => {
      throw makePgUniqueError('exhibition_leads_reference_code_key');
    };

    const { status, body } = await postExhibitionLead(VALID_PAYLOAD);

    expect(dbState.insertAttempts).toBe(5);
    expect(status).toBe(500);
    expect(body.success).toBe(false);
  });

  it('tidak mengulang (1x saja) bila 23505 berasal dari constraint selain reference_code', async () => {
    dbState.insertHandler = async () => {
      throw makePgUniqueError('exhibition_leads_pkey', 'Key (id)=(exl_dup) already exists.');
    };

    const { status, forwardedError } = await postExhibitionLead(VALID_PAYLOAD);

    expect(dbState.insertAttempts).toBe(1);
    expect(status).toBe(500);
    expect(forwardedError?.code).toBe('23505');
    expect(forwardedError?.constraint).toBe('exhibition_leads_pkey');
  });

  it('tidak mengulang bila error DB bukan 23505', async () => {
    dbState.insertHandler = async () => {
      const err = new Error('connection terminated');
      err.code = '08006';
      throw err;
    };

    const { status, forwardedError } = await postExhibitionLead(VALID_PAYLOAD);

    expect(dbState.insertAttempts).toBe(1);
    expect(status).toBe(500);
    expect(forwardedError?.code).toBe('08006');
  });
});
