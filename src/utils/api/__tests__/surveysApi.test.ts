import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiPost, ApiError } from '../../../lib/rest';

vi.mock('../../../lib/rest', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/rest')>();
  return {
    ...actual,
    apiGet: vi.fn(),
    apiPost: vi.fn(),
  };
});

// Import setelah mock agar binding-nya memakai versi mock.
import {
  checkPublicTenantSurveyDuplicate,
  fetchActiveTenants,
  fetchGeneratedLetters,
  fetchPublicTenantDirectory,
  fetchPublicTenantSurveyEvent,
  fetchTenantDetail,
  fetchTenantRoster,
  reopenTenantSurvey,
  submitCommunityRegistration,
  submitPublicTenantSurvey,
  uploadRegistrationAttachment,
} from '../surveysApi';

const post = vi.mocked(apiPost);
const get = vi.mocked(apiGet);

describe('surveysApi — registrasi komunitas', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uploadRegistrationAttachment memakai endpoint publik lalu PUT file dengan Content-Type', async () => {
    post.mockResolvedValueOnce({
      success: true,
      uploadUrl: 'https://r2.example.com/presigned',
      publicUrl: 'https://cdn.example.com/registrations/proposal.pdf',
      fileName: 'proposal.pdf',
    });
    const put = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', put);

    const file = new File(['%PDF-1.4'], 'proposal.pdf', { type: 'application/pdf' });
    const result = await uploadRegistrationAttachment(file);

    expect(post).toHaveBeenCalledWith('/registrations/attachment', {
      originalName: 'proposal.pdf',
      contentType: 'application/pdf',
      proposalMimeType: 'application/pdf',
      // Server menandatangani content-length dari `size`; tanpa field ini
      // batas 20 MB tidak berlaku saat upload.
      size: file.size,
    });
    expect(put).toHaveBeenCalledWith('https://r2.example.com/presigned', expect.objectContaining({
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    }));
    expect(result).toEqual({
      fileUrl: 'https://cdn.example.com/registrations/proposal.pdf',
      fileName: 'proposal.pdf',
      fileSize: file.size,
      mimeType: 'application/pdf',
    });
  });

  it('uploadRegistrationAttachment melempar pesan Indonesia saat PUT gagal', async () => {
    post.mockResolvedValueOnce({
      success: true,
      uploadUrl: 'https://r2.example.com/presigned',
      publicUrl: 'https://cdn.example.com/registrations/proposal.pdf',
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));

    const file = new File(['x'], 'proposal.pdf', { type: 'application/pdf' });
    await expect(uploadRegistrationAttachment(file)).rejects.toThrow(/Gagal mengunggah berkas/);
  });

  it('submitCommunityRegistration mengirim proposal_mime_type opsional', async () => {
    post.mockResolvedValueOnce({ success: true, id: 'reg-1' });

    await submitCommunityRegistration({
      communityName: 'Kopi Komunitas',
      communityType: 'komunitas',
      pic: 'Ani',
      phone: '0812',
      proposalFileUrl: 'https://cdn.example.com/p.pdf',
      proposalFileName: 'p.pdf',
      proposalFileSize: 10,
      proposalMimeType: 'application/pdf',
    });

    const [, payload] = post.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(payload.proposal_mime_type).toBe('application/pdf');
    expect(payload.proposal_file_name).toBe('p.pdf');
  });

  it('submitCommunityRegistration tetap kompatibel tanpa file (mime kosong)', async () => {
    post.mockResolvedValueOnce({ success: true, id: 'reg-2' });

    await submitCommunityRegistration({
      communityName: 'Tanpa Berkas',
      communityType: 'komunitas',
      pic: 'Budi',
      phone: '0813',
    });

    const [, payload] = post.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(payload.proposal_mime_type).toBe('');
    expect(payload.proposal_file_url).toBe('');
  });
});

describe('surveysApi — error tidak lagi ditelan', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
  });

  it('fetchGeneratedLetters melempar saat success=false', async () => {
    post.mockResolvedValueOnce({ success: false, error: 'Surat tidak tersedia' });

    await expect(fetchGeneratedLetters()).rejects.toThrow('Surat tidak tersedia');
  });

  it('fetchGeneratedLetters meneruskan error jaringan', async () => {
    post.mockRejectedValueOnce(new ApiError('Tidak dapat terhubung ke server'));

    await expect(fetchGeneratedLetters()).rejects.toThrow('Tidak dapat terhubung ke server');
  });

  it('fetchTenantDetail hanya null untuk 404', async () => {
    get.mockRejectedValueOnce(new ApiError('Tidak ditemukan', '404'));
    await expect(fetchTenantDetail('t1')).resolves.toBeNull();

    get.mockRejectedValueOnce(new ApiError('Terlalu banyak permintaan', '429'));
    await expect(fetchTenantDetail('t1')).rejects.toThrow('Terlalu banyak permintaan');
  });

  it('fetchTenantDetail mengembalikan {id,name} tanpa PIC', async () => {
    get.mockResolvedValueOnce({ id: 't1', name: 'Kopi A' });

    const detail = await fetchTenantDetail('t1');
    expect(detail).toEqual({ id: 't1', name: 'Kopi A' });
    expect(detail && 'pic' in detail).toBe(false);
  });

  it('fetchActiveTenants meneruskan error (bukan array kosong)', async () => {
    get.mockRejectedValueOnce(new ApiError('Gagal memuat', '500'));

    await expect(fetchActiveTenants('kopi')).rejects.toThrow('Gagal memuat');
  });

  it('fetchTenantRoster meneruskan error (bukan array kosong)', async () => {
    get.mockRejectedValueOnce(new ApiError('Gagal memuat roster', '500'));

    await expect(fetchTenantRoster()).rejects.toThrow('Gagal memuat roster');
  });

  it('fetchPublicTenantSurveyEvent: hanya 404 yang menjadi null', async () => {
    get.mockRejectedValueOnce(new ApiError('Event tidak ditemukan', '404'));
    await expect(fetchPublicTenantSurveyEvent('evt_1')).resolves.toBeNull();

    get.mockRejectedValueOnce(new ApiError('Terlalu banyak permintaan', '429'));
    await expect(fetchPublicTenantSurveyEvent('evt_1')).rejects.toMatchObject({ code: '429' });

    get.mockRejectedValueOnce(new ApiError('Terjadi kesalahan server', '500'));
    await expect(fetchPublicTenantSurveyEvent('evt_1')).rejects.toMatchObject({ code: '500' });
  });

  it('fetchPublicTenantSurveyEvent mengembalikan info event saat 200', async () => {
    get.mockResolvedValueOnce({ id: 'evt_1', acara: 'Bazar', tanggal: '1 Mei 2026', lokasi: 'Atrium', eo: 'EO', status: 'upcoming', is_active: true });
    await expect(fetchPublicTenantSurveyEvent('evt_1')).resolves.toMatchObject({ id: 'evt_1', acara: 'Bazar' });
  });

  it('checkPublicTenantSurveyDuplicate tidak fail-open untuk 429/5xx', async () => {
    get.mockRejectedValueOnce(new ApiError('Terlalu banyak permintaan', '429'));
    await expect(checkPublicTenantSurveyDuplicate('evt_1', 'fp')).rejects.toMatchObject({ code: '429' });

    get.mockRejectedValueOnce(new ApiError('Terjadi kesalahan server', '500'));
    await expect(checkPublicTenantSurveyDuplicate('evt_1', 'fp')).rejects.toMatchObject({ code: '500' });

    get.mockRejectedValueOnce(new ApiError('Tidak ditemukan', '404'));
    await expect(checkPublicTenantSurveyDuplicate('evt_1', 'fp')).resolves.toBe(false);
  });

  it('reopenTenantSurvey memetakan data ke DTO dan meneruskan kegagalan', async () => {
    post.mockResolvedValueOnce({ success: true, data: { id: 'srv_1', event_id: 'evt_1', status: 'submitted', reviewed_by: null, reviewed_at: null } });
    const reopened = await reopenTenantSurvey('srv_1');
    expect(reopened.status).toBe('submitted');
    expect(reopened.reviewedBy).toBeNull();

    post.mockResolvedValueOnce({ success: false, error: 'Hanya survey berstatus Ditinjau yang dapat dibuka kembali.' });
    await expect(reopenTenantSurvey('srv_1')).rejects.toThrow('Hanya survey berstatus Ditinjau');
  });
});

describe('reopenTenantSurvey — pemeriksaan duplikat', () => {
  it('checkTenantSurveyDuplicate menghitung reviewed sebagai duplikat', async () => {
    get.mockResolvedValueOnce([
      { id: 'srv_2', event_id: 'evt_1', tenant_user_id: 'user_1', status: 'reviewed' },
      { id: 'srv_3', event_id: 'evt_1', tenant_user_id: 'user_1', status: 'draft' },
    ]);
    const { checkTenantSurveyDuplicate } = await import('../surveysApi');
    await expect(checkTenantSurveyDuplicate('evt_1', 'user_1')).resolves.toMatchObject({ alreadySubmitted: true, existingSurveyId: 'srv_2' });
  });

  it('updateTenantSurvey mengirim business_subcategory kosong sebagai null, bukan string kosong', async () => {
    post.mockResolvedValueOnce({
      success: true,
      data: { id: 'srv_1', event_id: 'evt_1', status: 'draft', business_subcategory: null },
    });
    const { updateTenantSurvey } = await import('../surveysApi');
    await updateTenantSurvey('srv_1', { business_subcategory: '', tenant_name: 'Tenant Uji' });
    expect(post).toHaveBeenCalledWith('/tenant/update', expect.objectContaining({
      id: 'srv_1',
      business_subcategory: null,
      tenant_name: 'Tenant Uji',
    }));
  });
});

describe('surveysApi — P1-19 error propagation', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
  });

  it('fetchPublicTenantDirectory melempar error 429 dan 500 agar UI bisa menampilkan retry', async () => {
    get.mockRejectedValueOnce(new ApiError('Terlalu banyak permintaan', '429'));
    await expect(fetchPublicTenantDirectory()).rejects.toThrow('Terlalu banyak permintaan');

    get.mockRejectedValueOnce(new ApiError('Server error', '500'));
    await expect(fetchPublicTenantDirectory()).rejects.toThrow('Server error');
  });

  it('submitPublicTenantSurvey mempertahankan code dan payload.errors pada ApiError', async () => {
    const payload = { errors: { nama_gerai: 'Nama gerai wajib diisi' } };
    post.mockRejectedValueOnce(new ApiError('Validasi gagal', '400', payload));

    await expect(submitPublicTenantSurvey({
      event_id: 'evt_1',
      nama_gerai: '',
      lokasi_zona: 'Atrium',
      kategori: 'F&B',
      kenaikan_traffic: '10-25%',
      kenaikan_sales: '10-25%',
      device_fingerprint: 'fp_1',
    })).rejects.toMatchObject({
      code: '400',
      payload,
    });
  });
});
