/** @vitest-environment node */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQuery = vi.fn();
vi.mock('../../db.js', () => ({
  db: { query: (...args) => mockQuery(...args) },
}));

vi.mock('../../lib/rateLimit.js', () => ({
  enforceRateLimit: () => true,
  clientIp: () => '127.0.0.1',
}));

const { default: extraRouter } = await import('../extra.js');

function invokeDirectoryRoute() {
  const layer = extraRouter.stack.find((l) => l.route?.path === '/directory' && l.route?.methods?.get);
  if (!layer) throw new Error('Route GET /directory tidak ditemukan');
  const handler = layer.route.stack[layer.route.stack.length - 1].handle;
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(body) { resolve({ status: this.statusCode, body }); },
    };
    Promise.resolve(handler({ headers: {}, query: {} }, res, reject)).catch(reject);
  });
}

describe('GET /api/v1/directory — P1-27 normalisasi directoryInstagram', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('menormalisasi handle & URL instagram.com valid, dan membuang skema/host berbahaya', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { id: '1', organization_name: 'Komunitas A', organization_type: 'Komunitas', description: '', instagram: '@metmalbekasi', status: 'approved' },
          { id: '2', organization_name: 'Komunitas B', organization_type: 'Komunitas', description: '', instagram: 'https://www.instagram.com/komunitas.b/?hl=id', status: 'approved' },
          { id: '3', organization_name: 'Komunitas C', organization_type: 'Komunitas', description: '', instagram: 'javascript:alert(1)', status: 'approved' },
          { id: '4', organization_name: 'Komunitas D', organization_type: 'Komunitas', description: '', instagram: 'https://evil.com/phish', status: 'approved' },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const res = await invokeDirectoryRoute();
    expect(res.status).toBe(200);
    const byName = Object.fromEntries(res.body.data.organizations.map((o) => [o.name, o]));
    expect(byName['Komunitas A'].link).toBe('https://instagram.com/metmalbekasi');
    expect(byName['Komunitas B'].link).toBe('https://instagram.com/komunitas.b');
    expect(byName['Komunitas C'].link).toBeUndefined();
    expect(byName['Komunitas D'].link).toBeUndefined();
  });
});
