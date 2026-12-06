import { describe, expect, it, vi, afterEach } from 'vitest';
import { createEventArea, dbEventAreaToEventArea, updateEventArea } from '../api/albumsApi';

/**
 * Metadata ruang pada Foto Area Event — batas mapper dan payload admin.
 *
 * Yang dikunci:
 *   - `capacity`/`space_type` DB masuk ke app sebagai `capacity`/`spaceType`.
 *   - Nilai kosong (null) tetap null, bukan dikarang.
 *   - Field yang tidak dikirim TIDAK ikut terkirim (update parsial aman).
 *   - `createEventArea` tetap memakai argumen posisional lama; metadata opsional
 *     ada di argumen keempat.
 */

interface RouteSpec { status?: number; body: unknown; }

function mockFetchRoutes(routes: Record<string, RouteSpec>) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : String(input);
    const route = routes[url];
    if (!route) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ success: false, error: `No mock for ${url}` }),
        text: async () => `No mock for ${url}`,
      };
    }
    const status = route.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => route.body,
      text: async () => JSON.stringify(route.body),
    };
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const BASE_ROW = {
  id: 'era_1',
  name: 'Atrium Utama',
  description: 'Area utama',
  cover_photo_url: '',
  sort_order: 1,
  is_active: true,
};

describe('dbEventAreaToEventArea — metadata ruang', () => {
  it('maps capacity and space_type from the database', () => {
    const area = dbEventAreaToEventArea({
      ...BASE_ROW,
      capacity: 500,
      space_type: 'outdoor',
    }, 4);

    expect(area.capacity).toBe(500);
    expect(area.spaceType).toBe('outdoor');
    expect(area.photoCount).toBe(4);
  });

  it('keeps explicit nulls as null (belum ditentukan)', () => {
    const area = dbEventAreaToEventArea({
      ...BASE_ROW,
      capacity: null,
      space_type: null,
    });

    expect(area.capacity).toBeNull();
    expect(area.spaceType).toBeNull();
  });

  it('does not invent metadata keys for pre-migration rows', () => {
    const area = dbEventAreaToEventArea({ ...BASE_ROW });

    expect(area).not.toHaveProperty('capacity');
    expect(area).not.toHaveProperty('spaceType');
  });
});

describe('createEventArea — metadata opsional', () => {
  it('posts capacity and space_type alongside the existing positional fields', async () => {
    mockFetchRoutes({
      '/api/v1/admin/createEventArea': { body: { success: true, id: 'era_new' } },
    });

    const area = await createEventArea('Atrium', 'Area utama', undefined, {
      capacity: 500,
      spaceType: 'indoor',
    });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/admin/createEventArea');
    const body = JSON.parse(String(init.body));
    expect(body.action).toBe('createEventArea');
    expect(body.data).toEqual(expect.objectContaining({
      name: 'Atrium',
      description: 'Area utama',
      capacity: 500,
      space_type: 'indoor',
    }));
    expect(area.capacity).toBe(500);
    expect(area.spaceType).toBe('indoor');
  });

  it('omits metadata keys when the fourth argument is absent', async () => {
    mockFetchRoutes({
      '/api/v1/admin/createEventArea': { body: { success: true, id: 'era_new' } },
    });

    await createEventArea('Atrium', 'Area utama');

    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.data).not.toHaveProperty('capacity');
    expect(body.data).not.toHaveProperty('space_type');
  });
});

describe('updateEventArea — clearing and partial updates', () => {
  it('sends explicit null to clear capacity and space type', async () => {
    mockFetchRoutes({
      '/api/v1/admin/updateEventArea': { body: { success: true } },
    });

    await updateEventArea('era_1', { capacity: null, spaceType: null });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/admin/updateEventArea');
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      action: 'updateEventArea',
      id: 'era_1',
      data: { capacity: null, space_type: null },
    });
  });

  it('does not touch metadata keys that are absent from the payload', async () => {
    mockFetchRoutes({
      '/api/v1/admin/updateEventArea': { body: { success: true } },
    });

    await updateEventArea('era_1', { name: 'Atrium Baru' });

    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.data).toEqual({ name: 'Atrium Baru' });
  });
});
