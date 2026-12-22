/**
 * Regresi audit 2026-10-31 pada router admin (`server/src/routes/admin.js`):
 *
 *   1. `updateDraft`/`createDraft` TIDAK boleh menulis flag lifecycle
 *      (`published`/`published_at`/`deleted`/`deleted_at`). Sebelumnya keempat
 *      kolom ada di `DRAFT_COLUMNS`, sehingga payload passthrough bisa
 *      "menerbitkan" draft tanpa INSERT `events` — draft yatim yang tidak bisa
 *      diperbaiki dari UI (lihat migrasi 2026-10-31-draft-lifecycle-repair.sql).
 *      `progress` tetap boleh: itu status alur, bukan flag visibilitas.
 *
 *   2. SQLSTATE yang berasal dari input klien (22P02/22008/23503) harus 400
 *      dengan pesan Indonesia, bukan 500 generik — dan teks mentah Postgres
 *      tidak boleh ikut ke respons.
 *
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], queries: [], error: null, responses: null };

/**
 * `responses` opsional: daftar `{ match, rows }` yang dipilih berdasarkan
 * potongan SQL. Dipakai alur multi-query seperti `publishDraft` (SELECT draft →
 * SELECT ... FOR UPDATE → SELECT event → INSERT → UPDATE) yang tidak mungkin
 * diuji dengan satu `rows` untuk semua query.
 */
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
      return { rows, rowCount: rows.length };
    }),
    withTransaction: vi.fn(async (fn) => fn({
      query: async (sql, params) => {
        dbState.queries.push({ sql, params: params || [] });
        if (dbState.error) throw dbState.error;
        const rows = rowsFor(sql);
        return { rows, rowCount: rows.length };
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

const LIFECYCLE = ['published', 'published_at', 'deleted', 'deleted_at'];

/** Baris draft nyata: belum terbit, belum dihapus. */
const DRAFT_ROW = {
  published: false,
  published_at: null,
  deleted: false,
  deleted_at: null,
};

/** Payload bernilai BERBEDA untuk tiap kolom lifecycle. */
const LIFECYCLE_CHANGED_VALUES = {
  published: true,
  published_at: '2026-10-31T00:00:00.000Z',
  deleted: true,
  deleted_at: '2026-10-31T00:00:00.000Z',
};

beforeEach(() => {
  dbState.rows = [];
  dbState.queries = [];
  dbState.error = null;
  dbState.responses = null;
});

describe('updateDraft — flag lifecycle bukan bagian payload', () => {
  beforeEach(() => {
    dbState.rows = [{ ...DRAFT_ROW }];
  });

  it.each(LIFECYCLE)('menolak 400 saat payload mengubah %s', async (column) => {
    const { status, body } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { acara: 'Bazar', [column]: LIFECYCLE_CHANGED_VALUES[column] },
    });

    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toContain(column);
    // Tidak ada UPDATE sama sekali: perubahan lifecycle tidak boleh lolos
    // sambil tetap menulis sisa payload.
    const wrote = dbState.queries.some(({ sql }) => String(sql).startsWith('UPDATE'));
    expect(wrote).toBe(false);
  });

  it('mengabaikan published:false saat baris published=false (SPA lama)', async () => {
    const { status } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { progress: 'confirm', published: false, deleted: false, published_at: null, deleted_at: null },
    });

    expect(status).toBe(200);
    const update = dbState.queries.find(({ sql }) => String(sql).startsWith('UPDATE'));
    expect(update).toBeTruthy();
    // Hanya progress yang masuk SET; empat flag no-op tidak ditulis.
    // Guard `published IS NOT TRUE` di WHERE sah (draft terbit tidak bisa
    // diubah), jadi yang diperiksa hanya klausa SET.
    const setClause = update.sql.split(/\sWHERE\s/)[0];
    expect(setClause).toContain('progress = $1');
    expect(update.sql).toContain('AND published IS NOT TRUE');
    for (const column of LIFECYCLE) {
      expect(setClause, column).not.toContain(column);
    }
    expect(update.params).toEqual(['confirm', 'drf_1']);
  });

  it('mengabaikan published_at yang sama dengan nilai baris (ISO tanpa ms)', async () => {
    dbState.rows = [{ ...DRAFT_ROW, published_at: new Date('2026-10-30T12:00:00.000Z') }];

    const { status } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { acara: 'Bazar', published_at: '2026-10-30T12:00:00Z' },
    });

    expect(status).toBe(200);
    const update = dbState.queries.find(({ sql }) => String(sql).startsWith('UPDATE'));
    expect(update.sql).not.toContain('published_at');
  });

  it('tetap 200 bila payload hanya flag no-op tanpa kolom lain', async () => {
    const { status, body } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { published: false, deleted: false },
    });

    // Tidak ada perubahan nyata → perilaku lama "Tidak ada perubahan".
    expect(status).toBe(200);
    expect(body.success).toBe(false);
    expect(body.error).toBe('Belum ada isian yang berubah. Ubah dulu datanya sebelum menyimpan.');
  });

  it('masih menulis kolom biasa, termasuk progress', async () => {
    const { status } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { acara: 'Bazar', progress: 'confirm' },
    });

    expect(status).toBe(200);
    const [update] = dbState.queries;
    expect(update.sql).toContain('UPDATE draft_events SET');
    expect(update.sql).toContain('acara = $1');
    expect(update.sql).toContain('progress = $2');
    expect(update.params).toEqual(['Bazar', 'confirm', 'drf_1']);
  });
});

describe('createDraft — flag lifecycle hanya boleh bernilai default', () => {
  beforeEach(() => {
    dbState.rows = [{ id: 'drf_1' }];
  });

  it('menolak payload yang mencoba menerbitkan draft saat dibuat', async () => {
    const { status, body } = await callAction('createDraft', {
      data: { acara: 'Bazar', published: true },
    });

    expect(status).toBe(400);
    expect(body.error).toContain('published');
    expect(dbState.queries).toHaveLength(0);
  });

  it('menolak deleted:true dan timestamp terisi', async () => {
    for (const data of [{ acara: 'Bazar', deleted: true }, { acara: 'Bazar', published_at: '2026-10-31T00:00:00.000Z' }]) {
      const { status } = await callAction('createDraft', { data });
      expect(status, JSON.stringify(data)).toBe(400);
    }
    expect(dbState.queries).toHaveLength(0);
  });

  it('mengabaikan nilai default (false/null) dari mapper klien', async () => {
    const { status } = await callAction('createDraft', {
      data: {
        acara: 'Bazar',
        published: false,
        published_at: null,
        deleted: false,
        deleted_at: null,
      },
    });

    expect(status).toBe(200);
    const [insert] = dbState.queries;
    expect(insert.sql).toContain('INSERT INTO draft_events');
    expect(insert.sql).toContain('acara');
    for (const column of LIFECYCLE) {
      expect(insert.sql, column).not.toContain(column);
    }
  });
});

describe('pemetaan SQLSTATE input klien', () => {
  it.each([
    ['22P02', 'isian yang tidak cocok'],
    ['22007', 'belum sesuai format'],
    ['22008', 'terlalu jauh dari rentang'],
    ['23503', 'Data yang dirujuk tidak ada'],
  ])('%s → 400, bukan 500', async (code, expectedMessage) => {
    dbState.error = Object.assign(new Error('invalid input syntax for type json — baris rahasia'), { code });

    const { status, body } = await callAction('listEvents');

    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toContain(expectedMessage);
    // Teks mentah Postgres tidak boleh bocor.
    expect(body.error).not.toContain('invalid input syntax');
  });

  it('23514 dari CHECK biasa → 409 dengan pesan generik, teks Postgres tidak bocor', async () => {
    // Pemicu nyata: updateRegistrationStatus mengirim status di luar CHECK
    // kolom (schema.sql:95). Sebelum perbaikan, err.message mentah — berisi
    // nama constraint — diteruskan ke browser.
    dbState.error = Object.assign(
      new Error('new row for relation "community_registrations" violates check constraint "community_registrations_status_check"'),
      { code: '23514' },
    );

    const { status, body } = await callAction('listEvents');

    expect(status).toBe(409);
    expect(body.success).toBe(false);
    expect(body.error).toContain('ditolak');
    expect(body.error).not.toContain('community_registrations');
    expect(body.error).not.toContain('check constraint');
  });

  it('23514 dari trigger periode pameran tetap memakai pesan trigger (Indonesia)', async () => {
    // Trigger memakai RAISE EXCEPTION ... ERRCODE=23514 tanpa nama constraint
    // (schema.sql:727/:752) — deteksinya lewat teks pesan.
    const triggerMessage = 'Periode baru membuat event aktivasi berada di luar pameran. Lepas atau ubah jadwal aktivasi terlebih dahulu.';
    dbState.error = Object.assign(new Error(triggerMessage), { code: '23514' });

    const { status, body } = await callAction('listEvents');

    expect(status).toBe(409);
    expect(body.error).toBe(triggerMessage);
  });

  it('23505 tetap 409 (duplikat)', async () => {
    dbState.error = Object.assign(new Error('duplicate key value'), { code: '23505' });
    const { status } = await callAction('listEvents');
    expect(status).toBe(409);
  });

  it('kode tak dikenal tetap 500 generik tanpa teks Postgres', async () => {
    dbState.error = Object.assign(new Error('relation "rahasia" does not exist'), { code: '42P01' });
    const { status, body } = await callAction('listEvents');
    expect(status).toBe(500);
    expect(body.error).toContain('Server sedang bermasalah');
    expect(body.error).not.toContain('rahasia');
  });
});

describe('tautan Draft → Community Registration (organization_id)', () => {
  it('createDraft menyimpan organization_id dari registrasi asal', async () => {
    dbState.rows = [{ id: 'drf_1' }];

    const { status } = await callAction('createDraft', {
      data: { acara: 'Bazar', organization_id: 'reg_1' },
    });

    expect(status).toBe(200);
    const [insert] = dbState.queries;
    expect(insert.sql).toContain('INSERT INTO draft_events');
    expect(insert.sql).toContain('organization_id');
    expect(insert.params).toContain('reg_1');
  });

  it('organization_id kosong dikirim NULL, bukan string kosong (FK menolak "")', async () => {
    dbState.rows = [{ id: 'drf_1' }];

    await callAction('createDraft', { data: { acara: 'Bazar', organization_id: '' } });

    const [insert] = dbState.queries;
    const index = insert.sql.indexOf('organization_id');
    expect(index).toBeGreaterThan(-1);
    // Params urut sesuai urutan kolom INSERT.
    const columns = insert.sql.slice(insert.sql.indexOf('(') + 1, insert.sql.indexOf(')')).split(',').map(s => s.trim());
    const at = columns.indexOf('organization_id');
    expect(insert.params[at]).toBeNull();
  });

  it('updateDraft boleh memindahkan/menghapus tautan organisasi', async () => {
    dbState.rows = [{ ...DRAFT_ROW }];

    const { status } = await callAction('updateDraft', {
      id: 'drf_1',
      data: { organization_id: null },
    });

    expect(status).toBe(200);
    const [update] = dbState.queries;
    expect(update.sql).toContain('organization_id = $1');
    expect(update.params).toEqual([null, 'drf_1']);
  });

  it('publishDraft menyalin organization_id draft ke events.organization_id', async () => {
    dbState.responses = [
      {
        match: 'FROM draft_events WHERE id = $1 LIMIT 1',
        rows: [{ ...DRAFT_ROW, id: 'drf_1', progress: 'confirm', organization_id: 'reg_1', acara: 'Bazar' }],
      },
      { match: 'FOR UPDATE', rows: [{ published: false, deleted: false, progress: 'confirm' }] },
      { match: 'FROM events WHERE source_draft_id', rows: [] },
    ];

    const { status, body } = await callAction('publishDraft', { id: 'drf_1' });

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    const insert = dbState.queries.find(({ sql }) => String(sql).includes('INSERT INTO events'));
    expect(insert).toBeTruthy();
    expect(insert.sql).toContain('organization_id');
    expect(insert.params).toContain('reg_1');
  });

  it('publish idempoten mengisi tautan pada event lama yang masih kosong', async () => {
    dbState.responses = [
      {
        match: 'FROM draft_events WHERE id = $1 LIMIT 1',
        rows: [{ ...DRAFT_ROW, id: 'drf_1', progress: 'confirm', organization_id: 'reg_1', acara: 'Bazar' }],
      },
      { match: 'FOR UPDATE', rows: [{ published: false, deleted: false, progress: 'confirm' }] },
      // Event sudah dibuat percobaan sebelumnya, tetapi tanpa tautan organisasi
      // (API lama). Jalur ini harus memperbaikinya, bukan melewati UPDATE.
      { match: 'FROM events WHERE source_draft_id', rows: [{ id: 'evt_old' }] },
    ];

    const { status, body } = await callAction('publishDraft', { id: 'drf_1' });

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(dbState.queries.some(({ sql }) => String(sql).includes('INSERT INTO events'))).toBe(false);
    const update = dbState.queries.find(({ sql }) => String(sql).includes('UPDATE events SET organization_id = COALESCE'));
    expect(update).toBeTruthy();
    expect(update.params).toEqual(['reg_1', 'evt_old']);
  });
});

describe('deleteDraft — draft terbit tidak boleh dihapus (tiket #38, guard ATOMIK)', () => {
  it('UPDATE membawa guard WHERE published IS NOT TRUE AND deleted IS NOT TRUE', async () => {
    dbState.rows = [{ published: true, deleted: false }];
    await callAction('deleteDraft', { id: 'drf_1' });
    const update = dbState.queries.find(({ sql }) => String(sql).includes("UPDATE draft_events SET progress = 'cancel'"));
    expect(update).toBeTruthy();
    expect(update.sql).toContain('published IS NOT TRUE');
    expect(update.sql).toContain('deleted IS NOT TRUE');
  });

  it('rowCount 0 + baris published → 400 "sudah diterbitkan" (balapan publish menang → tetap aman)', async () => {
    // Simulasi race: guard WHERE menolak UPDATE karena baris TERBIT — mock
    // mengembalikan rowCount 0 (rows kosong) lalu SELECT diagnostik menemukan
    // published=true. Jalur serial-only tidak menguji ini.
    dbState.responses = [
      { match: "UPDATE draft_events SET progress = 'cancel'", rows: [] },
      { match: 'SELECT published FROM draft_events', rows: [{ published: true }] },
    ];
    const { status, body } = await callAction('deleteDraft', { id: 'drf_1' });

    expect(status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error).toContain('sudah diterbitkan');
  });

  it('draft belum terbit (rowCount 1) tetap terhapus dan tercatat', async () => {
    dbState.responses = [
      { match: "UPDATE draft_events SET progress = 'cancel'", rows: [{ id: 'drf_1' }] },
    ];
    const { status, body } = await callAction('deleteDraft', { id: 'drf_1' });

    expect(status).toBe(200);
    expect(body.success).toBe(true);
  });

  it('rowCount 0 + baris tidak ada → 400 "tidak ada atau sudah dihapus"', async () => {
    dbState.responses = [
      { match: "UPDATE draft_events SET progress = 'cancel'", rows: [] },
      { match: 'SELECT published FROM draft_events', rows: [] },
    ];
    const { status, body } = await callAction('deleteDraft', { id: 'drf_hilang' });

    expect(status).toBe(400);
    expect(body.error).toContain('tidak ada atau sudah dihapus');
  });
});

describe('deleteDraft — guard tahan NULL (flag legacy nullable di schema.sql:246-248)', () => {
  it('published NULL / deleted NULL tetap dianggap belum terbit (IS NOT TRUE, bukan = false)', async () => {
    // Guard di WHERE dibaca dari SQL, bukan dari data mock — NULL-proof-ness
    // adalah properti teks query. Karena itu asersi diarahkan ke SQL-nya.
    dbState.rows = [{ published: null, deleted: null }];
    const { status, body } = await callAction('deleteDraft', { id: 'drf_1' });
    // Mock rowCount mengikuti rows.length = 1 → sukses; asersi inti ada di tes SQL di bawah.
    expect(status).toBe(200);
    expect(body.success).toBe(true);
    const update = dbState.queries.find(({ sql }) => String(sql).includes("UPDATE draft_events SET progress = 'cancel'"));
    expect(update.sql).toContain('published IS NOT TRUE');
    expect(update.sql).toContain('deleted IS NOT TRUE');
    expect(update.sql).not.toContain('published = false');
  });
});
