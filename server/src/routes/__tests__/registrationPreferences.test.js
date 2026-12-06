import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = {
  queries: [],
  areas: [{ id: 'era_active', is_active: true }],
};

vi.mock('../../db.js', () => ({
  db: {
    query: vi.fn(async (sql, params = []) => {
      dbState.queries.push({ sql, params });
      if (sql.includes('FROM event_areas')) {
        return { rows: dbState.areas.filter(area => area.id === params[0] && area.is_active !== false) };
      }
      return { rows: [{ id: 'crg_1' }], rowCount: 1 };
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
  headR2File: vi.fn(async () => ({ ok: true, contentLength: 1024 })),
  verifyMimeMagicBytes: vi.fn(async () => ({ ok: true })),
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
  instagram: '@budi', community_name: 'Komunitas Test', community_type: 'komunitas',
};

beforeEach(() => {
  vi.clearAllMocks();
  dbState.queries = [];
  dbState.areas = [{ id: 'era_active', is_active: true }];
});

describe('POST /registrations area/support preferences', () => {
  it('stores a validated active area and support values as a Postgres text array', async () => {
    const { status, body } = await submit({
      ...VALID_REGISTRATION,
      preferred_area_id: 'era_active',
      support_needs: ['promotion', 'sponsor_connection'],
    });

    expect(status).toBe(200);
    expect(body.success).toBe(true);
    expect(dbState.queries[0].sql).toContain('FROM event_areas');
    const insert = dbState.queries.find(query => query.sql.includes('INSERT INTO community_registrations'));
    expect(insert.sql).toContain('preferred_area_id');
    expect(insert.sql).toContain('support_needs');
    expect(insert.params).toContain('era_active');
    expect(insert.params).toContainEqual(['promotion', 'sponsor_connection']);
  });

  it.each([
    ['unknown', []],
    ['inactive', [{ id: 'era_active', is_active: false }]],
  ])('rejects an %s area before attachment checks or insert', async (_kind, areas) => {
    dbState.areas = areas;
    const { status, body } = await submit({
      ...VALID_REGISTRATION,
      preferred_area_id: 'era_active',
      proposal_file_url: 'https://cdn.test/registrations/file.pdf',
      proposal_file_name: 'file.pdf',
    });

    const { headR2File } = await import('../../r2.js');
    expect(status).toBe(400);
    expect(body.details.preferred_area_id).toBeTruthy();
    expect(headR2File).not.toHaveBeenCalled();
    expect(dbState.queries.some(query => query.sql.includes('INSERT INTO community_registrations'))).toBe(false);
  });

  it('rejects malformed area IDs with structured details and no database lookup', async () => {
    const { status, body } = await submit({ ...VALID_REGISTRATION, preferred_area_id: { id: 'era_active' } });
    expect(status).toBe(400);
    expect(body.details.preferred_area_id).toBeTruthy();
    expect(dbState.queries).toHaveLength(0);
  });

  it.each([
    ['unknown support value', ['promotion', 'cash']],
    ['non-array value', 'promotion'],
    ['more than three values', ['promotion', 'tenant_collaboration', 'sponsor_connection', 'promotion']],
    ['duplicate values', ['promotion', 'promotion']],
  ])('rejects %s without inserting', async (_description, supportNeeds) => {
    const { status, body } = await submit({ ...VALID_REGISTRATION, support_needs: supportNeeds });
    expect(status).toBe(400);
    expect(body.details.support_needs).toBeTruthy();
    expect(dbState.queries.some(query => query.sql.includes('INSERT INTO community_registrations'))).toBe(false);
  });

  it('accepts the legacy payload with neither preference field', async () => {
    const { status } = await submit(VALID_REGISTRATION);
    expect(status).toBe(200);
    const insert = dbState.queries.find(query => query.sql.includes('INSERT INTO community_registrations'));
    expect(insert.params).toContain(null);
    expect(insert.params).toContainEqual([]);
  });

  it('treats an empty preferred area as no preference', async () => {
    const { status } = await submit({ ...VALID_REGISTRATION, preferred_area_id: '' });
    expect(status).toBe(200);
    expect(dbState.queries.some(query => query.sql.includes('FROM event_areas'))).toBe(false);
  });
});
