import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbState = { rows: [], sql: '' };
const role = { value: 'admin' };

vi.mock('../../db.js', () => ({
  db: { query: vi.fn(async sql => { dbState.sql = sql; return { rows: dbState.rows }; }) },
}));

vi.mock('../../auth.js', async importOriginal => {
  const actual = await importOriginal();
  return { ...actual, requireRole: () => (_req, _res, next) => next() };
});

async function readRegistrations() {
  const { default: router } = await import('../admin.js');
  const layer = router.stack.find(item => item.route?.path === '/:action' && item.route.methods.post);
  const req = {
    method: 'POST', url: '/readRegistrations', body: { action: 'readRegistrations' },
    headers: {}, ip: '127.0.0.1', socket: {}, params: { action: 'readRegistrations' }, query: {},
    auth: { user: { id: 'u1', email: 'staff@example.com', role: role.value } },
  };
  let settle;
  const finished = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; settle.resolve(); return this; },
    setHeader() { return this; },
  };
  const chain = layer.route.stack.map(entry => entry.handle);
  let index = 0;
  const step = err => {
    if (err) return settle.reject(err);
    const fn = chain[index++];
    if (!fn) return settle.resolve();
    const result = fn(req, res, step);
    if (result && typeof result.then === 'function') result.catch(settle.reject);
  };
  step();
  await finished;
  expect(res.statusCode).toBe(200);
  expect(res.body.success).toBe(true);
  return res.body;
}

beforeEach(() => {
  role.value = 'admin';
  dbState.sql = '';
  dbState.rows = [{
    id: 'crg_1', community_name: 'Komunitas Test', pic: 'Budi Santoso',
    phone: '081234567890', email: 'budi@example.com', preferred_area_id: 'era_1',
    preferred_area_name: 'Atrium 2', support_needs: ['promotion'],
  }];
});

describe('readRegistrations preference join', () => {
  it('returns the joined area name and both persisted preference fields for staff', async () => {
    const result = await readRegistrations();
    expect(dbState.sql).toContain('LEFT JOIN event_areas');
    expect(result.data[0]).toMatchObject({
      preferred_area_id: 'era_1', preferred_area_name: 'Atrium 2', support_needs: ['promotion'],
      pic: 'Budi Santoso', phone: '081234567890', email: 'budi@example.com',
    });
  });

  it('keeps demo PII masking while returning preference fields', async () => {
    role.value = 'demo';
    const result = await readRegistrations();
    expect(result.data[0]).toMatchObject({ preferred_area_name: 'Atrium 2', support_needs: ['promotion'] });
    expect(result.data[0].pic).not.toBe('Budi Santoso');
    expect(result.data[0].phone).not.toBe('081234567890');
    expect(result.data[0].email).not.toBe('budi@example.com');
  });
});
