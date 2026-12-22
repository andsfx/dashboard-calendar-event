/**
 * Kontrak rest client untuk sesi & envelope error.
 *
 * Regresi yang dijaga:
 * - 401 pada endpoint ber-sesi memanggil `onUnauthorized` tepat sekali, sehingga
 *   `useAuth` mereset `user` dan `/dashboard` kembali menampilkan login.
 * - 401 dari endpoint publik anonim TIDAK mereset sesi (halaman publik tidak
 *   boleh mengeluarkan admin hanya karena satu request anonim gagal).
 * - Envelope `{ success:false }` di HTTP 200 tetap membawa `code`/`payload`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiGet, apiPost, apiBlob, setUnauthorizedHandler } from '../rest';

interface MockResponse {
  status: number;
  json: () => Promise<unknown>;
}

function mockResponse(body: unknown, init: { ok: boolean; status: number }): MockResponse {
  return { ...init, json: async () => body };
}

const fetchMock = vi.fn();

describe('rest — sesi kedaluwarsa', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('401 pada aksi admin memicu onUnauthorized sekali dan melempar ApiError 401', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false, error: 'Sesi berakhir' }, { ok: false, status: 401 }),
    );

    await expect(apiPost('/admin/listEvents', { action: 'listEvents' })).rejects.toMatchObject({
      name: 'ApiError',
      code: '401',
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ method: 'POST', path: '/admin/listEvents' });
  });

  it('401 dari endpoint publik anonim tidak mereset sesi', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false, error: 'Tidak diizinkan' }, { ok: false, status: 401 }),
    );

    await expect(apiGet('/tenant/results-list')).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });

  it('401 dari /auth/login (password salah) tidak mereset sesi', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false, error: 'Email atau password salah' }, { ok: false, status: 401 }),
    );

    await expect(apiPost('/auth/login', { email: 'a', password: 'b' })).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('rest — envelope sukses', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('apiGet mengembalikan field data dari envelope { success, data }', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse({ success: true, data: [{ id: 'evt_1' }] }, { ok: true, status: 200 }));
    await expect(apiGet('/events')).resolves.toEqual([{ id: 'evt_1' }]);
  });

  it('apiGet tanpa `data` mengembalikan body apa adanya (/auth/me bergantung pada ini)', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse({ success: true, user: { id: 'u1' } }, { ok: true, status: 200 }));
    await expect(apiGet('/auth/me')).resolves.toEqual({ success: true, user: { id: 'u1' } });
  });

  it('apiPost mengembalikan body flat apa adanya (tanpa unwrap)', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse({ success: true, id: 'd1' }, { ok: true, status: 200 }));
    await expect(apiPost('/admin/createDraft', { action: 'createDraft' })).resolves.toEqual({ success: true, id: 'd1' });
  });
});

describe('rest — envelope error HTTP 200', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('success:false di HTTP 200 meneruskan code dan payload dari body', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(
      {
        success: false,
        error: 'Terlalu banyak permintaan',
        code: '429',
        errors: ['event_id wajib'],
      },
      { ok: true, status: 200 },
    ));

    const err = await apiGet('/tenant/event-info?event_id=x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe('Terlalu banyak permintaan');
    expect((err as ApiError).code).toBe('429');
    expect((err as ApiError).payload).toEqual({ errors: ['event_id wajib'] });
  });

  it('error HTTP biasa meneruskan payload tambahan (errors validasi)', async () => {
    fetchMock.mockResolvedValueOnce(mockResponse(
      { success: false, error: 'Validasi gagal', errors: ['nama wajib'] },
      { ok: false, status: 400 },
    ));

    const err = await apiGet('/news').catch((e: unknown) => e);
    expect((err as ApiError).code).toBe('400');
    expect((err as ApiError).payload).toEqual({ errors: ['nama wajib'] });
  });
});

describe('rest — pesan 5xx vs jaringan', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('500 memakai pesan server-masalah, bukan "Koneksi terputus"', async () => {
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false }, { ok: false, status: 500 }),
    );
    const err = await apiGet('/tenant/results-roster').catch((e: unknown) => e);
    expect((err as ApiError).message).toBe('Server sedang bermasalah saat memproses permintaan. Coba lagi beberapa saat.');
    expect((err as ApiError).code).toBe('500');
  });

  it('kegagalan fetch (jaringan) tetap pesan koneksi terputus', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const err = await apiGet('/events').catch((e: unknown) => e);
    expect((err as ApiError).message).toContain('Koneksi ke server terputus');
    expect((err as ApiError).code).toBe('NETWORK');
  });

  it('4xx tetap memakai fallback kode', async () => {
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false }, { ok: false, status: 404 }),
    );
    const err = await apiGet('/events/xxx').catch((e: unknown) => e);
    expect((err as ApiError).message).toContain('kode 404');
  });
});

describe('rest — endpoint anonim /survey/status', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('401 dari /survey/status tidak mereset sesi (endpoint publik)', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValueOnce(
      mockResponse({ success: false, error: 'Tidak diizinkan' }, { ok: false, status: 401 }),
    );
    await expect(apiGet('/survey/status?event_id=evt_1')).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('rest — apiBlob (unduhan CSV)', () => {
  function blobResponse(body: string, init: { ok: boolean; status: number; contentType?: string }) {
    return {
      ok: init.ok,
      status: init.status,
      headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? (init.contentType ?? 'text/csv') : null) },
      blob: async () => new Blob([body]),
      json: async () => { throw new SyntaxError('not json'); },
    } as unknown as Response;
  }

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it('CSV sukses dikembalikan sebagai Blob', async () => {
    fetchMock.mockResolvedValueOnce(blobResponse('a,b\n1,2\n', { ok: true, status: 200 }));
    const blob = await apiBlob('/survey/export?event_id=evt_1');
    expect(blob).toBeInstanceOf(Blob);
    expect(await blob.text()).toBe('a,b\n1,2\n');
  });

  it('401 pada unduhan memicu handler terpusat dan melempar ApiError', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ success: false, error: 'Sesi berakhir' }),
    } as unknown as Response);
    await expect(apiBlob('/tenant/export?event_id=evt_1')).rejects.toMatchObject({ code: '401' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('JSON error di HTTP 200 tidak tersimpan sebagai berkas', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
      blob: async () => new Blob([JSON.stringify({ success: false, error: 'Terlarang' })]),
    } as unknown as Response);
    const err = await apiBlob('/survey/export?event_id=evt_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe('Terlarang');
  });

  it('halaman HTML di HTTP 200 (proxy/SPA fallback) ditolak, bukan diunduh sebagai .csv', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
      blob: async () => new Blob(['<!doctype html><html><body>Not Found</body></html>']),
    } as unknown as Response);
    const err = await apiBlob('/survey/export?event_id=evt_1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('UNEXPECTED_BODY');
    expect((err as ApiError).message).toContain('tidak diharapkan');
  });

  it('CSV dengan charset diterima (text/csv; charset=utf-8)', async () => {
    fetchMock.mockResolvedValueOnce(blobResponse('a,b\n1,2\n', { ok: true, status: 200, contentType: 'text/csv; charset=utf-8' }));
    const blob = await apiBlob('/tenant/export?event_id=evt_1');
    expect(await blob.text()).toBe('a,b\n1,2\n');
  });
});