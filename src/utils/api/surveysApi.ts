import { apiGet, apiPost, ApiError, rewrapApiError } from '../../lib/rest';
import { adminAction } from './_shared';
import type {
  CommunityRegistration, TenantEventSurvey, TenantSurveyFormData,
  LetterDocument, GeneratedLetter, LetterDocType,
  TenantSurveyAnalytics, TenantSurveyEventAnalytics,
  TenantSurveyMonthlyTrend,
  CommunityDirectoryOrganization, OrganizationType, RegistrationSupportNeed,
} from '../../types';
import { normalizeLetterData, readDocType } from '../../lib/letterDocType';
import { REGISTRATION_SUPPORT_OPTIONS } from '../../constants/registrationSupport';

// ─── Visitor Survey (kepuasan pengunjung/EO) ─────────────────────

export interface SurveyStatus {
  /** Ajakan "Isi survei kepuasan" ditampilkan di halaman event. */
  isActive: boolean;
  /** Event sudah punya baris konfigurasi (pernah diaktifkan/dinonaktifkan admin). */
  hasConfig: boolean;
}

/**
 * Status discoverability survey kepuasan per event. Publik, tanpa auth —
 * dipakai halaman detail event untuk memutuskan apakah CTA ditampilkan.
 * Sengaja TIDAK dipakai sebagai gate submit: tautan lama tetap bisa diisi.
 */
export async function fetchSurveyStatus(eventId: string): Promise<SurveyStatus> {
  const raw = await apiGet<{ is_active?: boolean; has_config?: boolean }>(
    `/survey/status?event_id=${encodeURIComponent(eventId)}`,
  );
  return {
    isActive: raw?.is_active === true,
    hasConfig: raw?.has_config === true,
  };
}

/**
 * Apakah ajakan survei ditampilkan di halaman event.
 *
 * Aturan legacy-safe: event tanpa baris `survey_config` (belum pernah diatur
 * admin) tetap menampilkan CTA seperti sebelum fitur sakelar ada. Status yang
 * gagal dimuat juga dianggap "tampil" — tautan lama memang tetap bisa diisi,
 * jadi kegagalan sementara tidak boleh menghapus ajakan dari halaman sehat.
 */
export function isSurveyPromoted(status: SurveyStatus | null | undefined): boolean {
  if (!status) return true;
  return status.hasConfig ? status.isActive : true;
}

// ─── Community Registrations ────────────────────────────────────

/**
 * Server memakai dua bentuk error: string `error` untuk kegagalan umum, dan
 * array `errors` untuk kegagalan validasi (mis. field wajib kosong). Tanpa ini,
 * array validasi jatuh ke fallback generik "Permintaan gagal (HTTP 400)" dan
 * pengguna tidak tahu field mana yang salah.
 */
function apiErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return err instanceof Error ? err.message : fallback;
  const errors = err.payload?.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    return errors.filter((e): e is string => typeof e === 'string').join(' · ') || fallback;
  }
  return err.message || fallback;
}

export async function fetchCommunityRegistrations(): Promise<CommunityRegistration[]> {
  const result = await adminAction<{ success: boolean; error?: string; data?: unknown[] }>('readRegistrations', {});
  if (!result.success) throw new ApiError(result.error || 'Gagal memuat pendaftaran');
  return (result.data || []).map(row => {
    const r = row as Record<string, unknown>;
    const typeSpecific = (typeof r.type_specific_data === 'object' && r.type_specific_data !== null)
      ? r.type_specific_data as Record<string, string | number>
      : {};
    return {
      id: String(r.id || ''),
      communityName: String(r.community_name || ''),
      communityType: String(r.community_type || ''),
      pic: String(r.pic || ''),
      phone: String(r.phone || ''),
      email: String(r.email || ''),
      instagram: String(r.instagram || ''),
      description: String(r.description || ''),
      preferredDate: String(r.preferred_date || ''),
      status: String(r.status || 'pending') as CommunityRegistration['status'],
      adminNote: String(r.admin_note || ''),
      createdAt: String(r.created_at || ''),
      organizationType: mapOrganizationType(typeof r.organization_type === 'string' ? r.organization_type : undefined) as CommunityRegistration['organizationType'],
      organizationName: String(r.organization_name || r.community_name || ''),
      typeSpecificData: typeSpecific,
      proposalFileUrl: String(r.proposal_file_url || ''),
      proposalFileName: String(r.proposal_file_name || ''),
      proposalFileSize: typeof r.proposal_file_size === 'number' ? r.proposal_file_size : 0,
      preferredAreaId: typeof r.preferred_area_id === 'string' ? r.preferred_area_id : null,
      ...(typeof r.preferred_area_name === 'string' ? { preferredAreaName: r.preferred_area_name } : {}),
      supportNeeds: Array.isArray(r.support_needs)
        ? [...new Set(r.support_needs.filter((need): need is RegistrationSupportNeed =>
          typeof need === 'string' && REGISTRATION_SUPPORT_OPTIONS.some(option => option.value === need),
        ))]
        : [],
    };
  });
}

export interface RegistrationProposalUpload {
  fileUrl: string;
  fileName: string;
  fileSize: number;
  /** MIME asli file — dipakai backend untuk verifikasi magic-byte. */
  mimeType: string;
}

/**
 * Presign + PUT a registration proposal / company profile straight to R2.
 * Hanya metadata yang lewat REST; file biner langsung ke presigned URL.
 *
 * `POST /registrations/attachment` { originalName, contentType, size } →
 * `{ success, uploadUrl, publicUrl, fileName }`, lalu PUT file ke `uploadUrl`.
 * Route ini publik (form pendaftaran tanpa sesi), berbeda dari `/r2/presign`
 * yang staff-only.
 */
export async function uploadRegistrationAttachment(file: File): Promise<RegistrationProposalUpload> {
  let presign: { success: boolean; error?: string; uploadUrl?: string; publicUrl?: string; fileName?: string };
  try {
    presign = await apiPost('/registrations/attachment', {
      originalName: file.name,
      contentType: file.type,
      proposalMimeType: file.type,
      // `size` dibaca server (`extra.js` → contentLength: body.size) dan ikut
      // ditandatangani; tanpa ini batas 20 MB tidak ditegakkan di presign.
      size: file.size,
    });
  } catch (err) {
    throw rewrapApiError(err, 'Gagal menyiapkan unggahan berkas');
  }
  if (!presign.success) throw new ApiError(presign.error || 'Gagal menyiapkan unggahan berkas');
  if (!presign.uploadUrl || !presign.publicUrl) throw new ApiError('Gagal menyiapkan unggahan berkas');

  const uploadRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!uploadRes.ok) throw new ApiError('Gagal mengunggah berkas. Coba lagi.');

  return {
    fileUrl: presign.publicUrl,
    fileName: presign.fileName || file.name,
    fileSize: file.size,
    mimeType: file.type,
  };
}

export async function updateRegistrationStatus(id: string, status: string, adminNote: string): Promise<void> {
  const result = await adminAction<{ success: boolean; error?: string }>('updateRegistrationStatus', { id, status, adminNote });
  if (!result.success) throw new ApiError(result.error || 'Gagal memperbarui pendaftaran');
}

function mapOrganizationType(frontendType?: string): string {
  // Canonical enum is the 8 English values (must match backend validateOrganizationType).
  const valid = ['community', 'school', 'company', 'eo', 'campus', 'government', 'ngo', 'other'];
  if (frontendType && valid.includes(frontendType)) return frontendType;
  // Legacy Indonesian values -> English (backward-compat for older clients)
  const legacy: Record<string, string> = {
    'komunitas': 'community', 'umkm': 'company', 'organisasi': 'ngo', 'lainnya': 'other',
  };
  return legacy[frontendType || ''] || 'other';
}

export async function submitCommunityRegistration(data: {
  communityName: string; communityType: string; pic: string; phone: string;
  email?: string; instagram?: string; description?: string; preferredDate?: string;
  organizationType?: string; organizationName?: string;
  typeSpecificData?: Record<string, string | number>;
  proposalFileUrl?: string; proposalFileName?: string; proposalFileSize?: number;
  proposalMimeType?: string;
  preferredAreaId?: string | null;
  supportNeeds?: RegistrationSupportNeed[];
}): Promise<{ id: string }> {
  try {
    const result = await apiPost<{ success: boolean; error?: string; id?: string }>('/registrations', {
      organization_type: mapOrganizationType(data.organizationType),
      organization_name: data.organizationName || data.communityName,
      pic: data.pic, phone: data.phone, email: data.email || '',
      instagram: data.instagram || '', description: data.description || '',
      preferred_date: data.preferredDate || '',
      community_name: data.communityName, community_type: data.communityType,
      type_specific_data: data.typeSpecificData || {},
      proposal_file_url: data.proposalFileUrl || '',
      proposal_file_name: data.proposalFileName || '',
      proposal_file_size: data.proposalFileSize || 0,
      proposal_mime_type: data.proposalMimeType || '',
      preferred_area_id: data.preferredAreaId || null,
      support_needs: data.supportNeeds || [],
    });
    if (!result.success) throw new ApiError(result.error || 'Gagal mendaftar');
    return { id: result.id || '' };
  } catch (err) {
    throw rewrapApiError(err, 'Gagal mendaftar');
  }
}

// REST: adminAction 'listLetters' | 'createLetter' | 'updateLetter' | 'deleteLetter'
// (server: admin.js switch + ACTION_SCHEMAS). Satu event = dua baris (SKE/SIK),
// dibedakan oleh `letter_data.docType` — tanpa kolom/DDL baru.

interface DbGeneratedLetter {
  id: string; event_id?: string; draft_event_id?: string; letter_data: LetterDocument;
  pdf_url?: string; pdf_base64?: string; created_at: string; created_by?: string;
  status: 'active' | 'archived' | 'deleted';
}

function dbGeneratedLetterToGeneratedLetter(row: DbGeneratedLetter): GeneratedLetter {
  const letterData = normalizeLetterData(row.letter_data);
  return {
    id: row.id, eventId: row.event_id || undefined, draftEventId: row.draft_event_id || undefined,
    docType: readDocType(letterData),
    letterData,
    pdfUrl: row.pdf_url || undefined, pdfBase64: row.pdf_base64 || undefined,
    createdAt: row.created_at, createdBy: row.created_by || undefined, status: row.status,
  };
}

export async function fetchGeneratedLetters(
  eventId?: string,
  draftEventId?: string,
  options?: { includeArchived?: boolean; docType?: LetterDocType },
): Promise<GeneratedLetter[]> {
  const result = await adminAction<{ success: boolean; error?: string; data?: unknown[] }>(
    'listLetters',
    {
      eventId,
      draftEventId,
      includeArchived: options?.includeArchived,
      docType: options?.docType,
    },
  );
  if (!result.success) throw new ApiError(result.error || 'Gagal memuat surat');
  return (result.data || []).map(row => dbGeneratedLetterToGeneratedLetter(row as DbGeneratedLetter));
}

export async function createGeneratedLetter(params: {
  eventId?: string; draftEventId?: string; letterData: LetterDocument;
  pdfBase64?: string; pdfUrl?: string; createdBy?: string;
}): Promise<GeneratedLetter> {
  const result = await adminAction<{ success: boolean; error?: string; data?: unknown }>('createLetter', {
    eventId: params.eventId,
    draftEventId: params.draftEventId,
    letterData: params.letterData,
    pdfBase64: params.pdfBase64,
    pdfUrl: params.pdfUrl,
    createdBy: params.createdBy,
  });
  if (!result.success) throw new ApiError(result.error || 'Gagal membuat surat');
  if (!result.data) throw new ApiError('Data surat tidak tersedia setelah disimpan');
  return dbGeneratedLetterToGeneratedLetter(result.data as DbGeneratedLetter);
}

export async function updateGeneratedLetter(
  id: string,
  updates: Partial<Pick<GeneratedLetter, 'letterData' | 'pdfUrl' | 'pdfBase64' | 'status'>>,
): Promise<GeneratedLetter> {
  const result = await adminAction<{ success: boolean; error?: string; data?: unknown }>('updateLetter', { id, updates });
  if (!result.success) throw new ApiError(result.error || 'Gagal memperbarui surat');
  if (!result.data) throw new ApiError('Data surat tidak tersedia setelah diperbarui');
  return dbGeneratedLetterToGeneratedLetter(result.data as DbGeneratedLetter);
}

export async function deleteGeneratedLetter(id: string): Promise<void> {
  const result = await adminAction<{ success: boolean; error?: string }>('deleteLetter', { id });
  if (!result.success) throw new ApiError(result.error || 'Gagal menghapus surat');
}

// ─── Tenant Surveys ─────────────────────────────────────────────

interface DbTenantSurvey {
  id: string; event_id: string; tenant_user_id: string | null; tenant_name: string;
  tenant_organization: string; tenant_email: string; tenant_phone: string;
  // Kolom ini TIDAK ada di SELECT publik (`/tenant/results-list`) dan boleh
  // NULL di DB — mapper tidak boleh mengarang nilai.
  business_category: 'fnb' | 'retail' | 'jasa' | 'other' | null; business_subcategory: string;
  sales_lift_pct: number | null; traffic_lift_pct: number | null;
  venue_rating: number | null; management_rating: number | null;
  event_organization_rating: number | null; booth_facility_rating: number | null;
  overall_rating: number | null; feedback_comment: string; improvement_suggestion: string;
  status: string; submitted_at: string | null; reviewed_by: string | null;
  reviewed_at: string | null; review_notes: string; created_at: string; updated_at: string;
  nama_gerai: string | null; lokasi_zona: string | null; kategori: string | null;
  kenaikan_traffic: string | null; kenaikan_sales: string | null;
  feedback_teks: string | null; tenant_id: string | null; pic_name: string | null;
  pic_phone: string | null;
}

function dbTenantSurveyToTenantSurvey(row: DbTenantSurvey): TenantEventSurvey {
  return {
    id: row.id, eventId: row.event_id, tenantUserId: row.tenant_user_id,
    tenantName: row.tenant_name || '', tenantOrganization: row.tenant_organization || '',
    tenantEmail: row.tenant_email || '', tenantPhone: row.tenant_phone || '',
    businessCategory: row.business_category ?? null, businessSubcategory: row.business_subcategory || '',
    salesLiftPct: row.sales_lift_pct ?? null, trafficLiftPct: row.traffic_lift_pct ?? null,
    venueRating: row.venue_rating, managementRating: row.management_rating,
    eventOrganizationRating: row.event_organization_rating,
    boothFacilityRating: row.booth_facility_rating, overallRating: row.overall_rating,
    feedbackComment: row.feedback_comment || '', improvementSuggestion: row.improvement_suggestion || '',
    status: (row.status as TenantEventSurvey['status']) || 'draft',
    submittedAt: row.submitted_at, reviewedBy: row.reviewed_by, reviewedAt: row.reviewed_at,
    reviewNotes: row.review_notes || '', createdAt: row.created_at, updatedAt: row.updated_at,
    namaGerai: row.nama_gerai, lokasiZona: row.lokasi_zona, kategori: row.kategori,
    kenaikanTraffic: row.kenaikan_traffic, kenaikanSales: row.kenaikan_sales,
    feedbackTeks: row.feedback_teks, tenantId: row.tenant_id,
    picName: row.pic_name, picPhone: row.pic_phone,
  };
}

function tenantSurveyFormToDbRow(data: TenantSurveyFormData, userId?: string): Record<string, unknown> {
  return {
    event_id: data.event_id, tenant_user_id: userId || null,
    tenant_name: data.tenant_name || '', tenant_organization: data.tenant_organization || '',
    tenant_email: data.tenant_email || '', tenant_phone: data.tenant_phone || '',
    nama_gerai: data.nama_gerai || '', lokasi_zona: data.lokasi_zona || null,
    kategori: data.kategori || null, kenaikan_traffic: data.kenaikan_traffic || null,
    kenaikan_sales: data.kenaikan_sales || null, feedback_teks: data.feedback_teks || '',
    tenant_id: data.tenant_id || null, pic_name: data.pic_name || '', pic_phone: data.pic_phone || '',
    business_category: data.business_category || null, business_subcategory: data.business_subcategory || '',
    sales_lift_pct: data.sales_lift_pct ?? null, traffic_lift_pct: data.traffic_lift_pct ?? null,
    venue_rating: data.venue_rating ?? null, management_rating: data.management_rating ?? null,
    event_organization_rating: data.event_organization_rating ?? null,
    booth_facility_rating: data.booth_facility_rating ?? null,
    overall_rating: data.overall_rating ?? null,
    feedback_comment: data.feedback_comment || '', improvement_suggestion: data.improvement_suggestion || '',
    status: 'draft',
  };
}

export async function fetchTenantSurveys(eventId?: string): Promise<TenantEventSurvey[]> {
  const params = new URLSearchParams();
  if (eventId) params.set('event_id', eventId);
  const qs = params.toString();
  const data = await apiGet<unknown>(`/tenant/list${qs ? `?${qs}` : ''}`);
  if (!Array.isArray(data)) return [];
  return data.map(row => dbTenantSurveyToTenantSurvey(row as DbTenantSurvey));
}

export async function fetchPublicTenantSurveyResults(eventId?: string): Promise<TenantEventSurvey[]> {
  const params = new URLSearchParams();
  if (eventId) params.set('event_id', eventId);
  const qs = params.toString();
  const data = await apiGet<unknown>(`/tenant/results-list${qs ? `?${qs}` : ''}`);
  if (!Array.isArray(data)) return [];
  return data.map(row => dbTenantSurveyToTenantSurvey(row as DbTenantSurvey));
}

export async function fetchTenantSurveyById(id: string): Promise<TenantEventSurvey> {
  try {
    const data = await apiGet<unknown>(`/tenant/get?id=${encodeURIComponent(id)}`);
    if (!data) throw new ApiError('Survei tidak ditemukan');
    return dbTenantSurveyToTenantSurvey(data as DbTenantSurvey);
  } catch (err) {
    throw rewrapApiError(err, 'Survei tidak ditemukan');
  }
}

export async function checkTenantSurveyDuplicate(eventId: string, tenantUserId: string): Promise<{ alreadySubmitted: boolean; existingSurveyId?: string }> {
  // /tenant/list tidak punya filter tenant_user_id — filter client dari row
  // mentah (mirror maybeSingle legacy: id survey submitted milik user).
  const data = await apiGet<unknown>(`/tenant/list?event_id=${encodeURIComponent(eventId)}`);
  const rows = Array.isArray(data) ? data as DbTenantSurvey[] : [];
  const hit = rows.find(r => r.tenant_user_id === tenantUserId && ['submitted', 'reviewed'].includes(r.status));
  return { alreadySubmitted: !!hit, existingSurveyId: hit?.id };
}

export async function createTenantSurvey(formData: TenantSurveyFormData): Promise<TenantEventSurvey> {
  // User id dari /auth/me (cookie) — server /tenant/create menetapkan
  // tenant_user_id dari sesi auth; mapper tetap pemilik snake→camel.
  let userId: string | undefined;
  try {
    const me = await apiGet<{ success: boolean; user: { id: string } | null }>('/auth/me');
    userId = me?.user?.id ?? undefined;
  } catch {
    // Sesi tak terbaca (mis. JWT belum dikonfigurasi) — biarkan null; server
    // tetap menetapkan tenant_user_id dari auth cookie.
  }
  const row = tenantSurveyFormToDbRow(formData, userId);
  try {
    const result = await apiPost<{ success: boolean; error?: string; data?: unknown }>('/tenant/create', row);
    if (!result.success) throw new ApiError(result.error || 'Gagal membuat survei');
    if (!result.data) throw new ApiError('Data survei tidak tersedia setelah disimpan');
    return dbTenantSurveyToTenantSurvey(result.data as DbTenantSurvey);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.code === '409') throw new ApiError('Kamu sudah pernah mengirim survei untuk event ini.', err.code, err.payload);
      throw new ApiError(apiErrorMessage(err, 'Gagal membuat survei'), err.code, err.payload);
    }
    throw err;
  }
}

export async function updateTenantSurvey(id: string, updates: Partial<TenantSurveyFormData> & { status?: TenantEventSurvey['status'] }): Promise<TenantEventSurvey> {
  const dbUpdates: Record<string, unknown> = {};
  const ratingKeys = ['venue_rating', 'management_rating', 'event_organization_rating', 'booth_facility_rating', 'overall_rating'] as const;
  for (const key of ratingKeys) { if (key in updates) dbUpdates[key] = (updates as Record<string, unknown>)[key] ?? null; }
  const liftKeys = ['sales_lift_pct', 'traffic_lift_pct'] as const;
  for (const key of liftKeys) { if (key in updates) dbUpdates[key] = (updates as Record<string, unknown>)[key] ?? null; }
  const textKeys = ['tenant_name', 'tenant_organization', 'tenant_email', 'tenant_phone', 'nama_gerai', 'lokasi_zona', 'kategori', 'kenaikan_traffic', 'kenaikan_sales', 'business_category', 'business_subcategory', 'feedback_comment', 'improvement_suggestion', 'feedback_teks', 'tenant_id', 'pic_name', 'pic_phone'] as const;
  for (const key of textKeys) {
    if (key in updates) {
      const value = (updates as Record<string, unknown>)[key];
      // Enum Postgres & CHECK panjang subkategori menolak '' — field opsional
      // yang kosong harus NULL, bukan string kosong (22P02 / 23514 → 400 opak).
      dbUpdates[key] = key === 'business_category' || key === 'business_subcategory' || key === 'tenant_id'
        ? (value || null)
        : (value || '');
    }
  }
  if (updates.status !== undefined) { dbUpdates.status = updates.status; if (updates.status === 'submitted') dbUpdates.submitted_at = new Date().toISOString(); }
  try {
    const result = await apiPost<{ success: boolean; error?: string; data?: unknown }>('/tenant/update', { id, ...dbUpdates });
    if (!result.success) throw new ApiError(result.error || 'Gagal memperbarui survei');
    if (!result.data) throw new ApiError('Data survei tidak tersedia setelah diperbarui');
    return dbTenantSurveyToTenantSurvey(result.data as DbTenantSurvey);
  } catch (err) {
    if (err instanceof ApiError) {
      // 23505 (unique event+user) — server kirim 409 dengan pesan ramah.
      if (err.code === '409') throw new ApiError('Survei sudah pernah dikirim untuk event ini.', err.code, err.payload);
      throw new ApiError(apiErrorMessage(err, 'Gagal memperbarui survei'), err.code, err.payload);
    }
    throw err;
  }
}

export async function submitTenantSurvey(id: string): Promise<TenantEventSurvey> {
  return updateTenantSurvey(id, { status: 'submitted' });
}

export async function reviewTenantSurvey(id: string, reviewNotes = ''): Promise<TenantEventSurvey> {
  try {
    const result = await apiPost<{ success: boolean; error?: string; data?: unknown }>('/tenant/review', { id, review_notes: reviewNotes });
    if (!result.success) throw new ApiError(result.error || 'Gagal meninjau survei');
    return dbTenantSurveyToTenantSurvey(result.data as DbTenantSurvey);
  } catch (err) {
    throw rewrapApiError(err, 'Gagal meninjau survei');
  }
}

export async function reopenTenantSurvey(id: string): Promise<TenantEventSurvey> {
  try {
    const result = await apiPost<{ success: boolean; error?: string; data?: unknown }>('/tenant/reopen', { id });
    if (!result.success) throw new ApiError(result.error || 'Gagal membuka kembali tinjauan survey.');
    if (!result.data) throw new ApiError('Data survey tidak tersedia setelah dibuka kembali.');
    return dbTenantSurveyToTenantSurvey(result.data as DbTenantSurvey);
  } catch (err) {
    throw rewrapApiError(err, 'Gagal membuka kembali tinjauan survey.');
  }
}

export async function deleteTenantSurvey(id: string): Promise<void> {
  try {
    const result = await apiPost<{ success: boolean; error?: string }>('/tenant/delete', { id });
    if (!result.success) throw new ApiError(result.error || 'Gagal menghapus survei');
  } catch (err) {
    throw rewrapApiError(err, 'Gagal menghapus survei');
  }
}

// ─── Tenant Survey Analytics ─────────────────────────────────────

// ─── Analytics mappers (snake_case server → camelCase DTO) ───────

interface DbAnalyticsBase {
  total_surveys: number;
  submitted_surveys: number;
  avg_venue_rating: number | null;
  avg_management_rating: number | null;
  avg_event_organization_rating: number | null;
  avg_booth_facility_rating: number | null;
  avg_overall_rating: number | null;
  traffic_signifikan: number;
  traffic_sedikit_naik: number;
  traffic_tidak_ada: number;
  traffic_menurun: number;
  sales_no_change: number;
  sales_lt_10: number;
  sales_10_30: number;
  sales_30_50: number;
  sales_gt_50: number;
}

interface DbTenantAnalyticsRow extends DbAnalyticsBase {
  tenant_user_id: string | null;
  tenant_organization: string;
  last_survey_at: string | null;
}

interface DbEventAnalyticsRow extends DbAnalyticsBase {
  event_id: string;
  unique_tenants: number;
  unique_categories: number;
  last_survey_at: string | null;
}

interface DbMonthlyTrendRow {
  period: string | null;
  total_submissions: number;
  v2_count: number;
  v3_count: number;
  avg_venue_rating: number | null;
  avg_management_rating: number | null;
  avg_event_organization_rating: number | null;
  avg_booth_facility_rating: number | null;
  avg_overall_rating: number | null;
  traffic_signifikan: number;
  traffic_sedikit_naik: number;
  traffic_tidak_ada: number;
  traffic_menurun: number;
  sales_no_change: number;
  sales_lt_10: number;
  sales_10_30: number;
  sales_30_50: number;
  sales_gt_50: number;
}

function dbAnalyticsBaseToCamel(row: DbAnalyticsBase) {
  return {
    totalSurveys: row.total_surveys,
    submittedSurveys: row.submitted_surveys,
    avgVenueRating: row.avg_venue_rating,
    avgManagementRating: row.avg_management_rating,
    avgEventOrganizationRating: row.avg_event_organization_rating,
    avgBoothFacilityRating: row.avg_booth_facility_rating,
    avgOverallRating: row.avg_overall_rating,
    trafficSignifikan: row.traffic_signifikan,
    trafficSedikitNaik: row.traffic_sedikit_naik,
    trafficTidakAda: row.traffic_tidak_ada,
    trafficMenurun: row.traffic_menurun,
    salesNoChange: row.sales_no_change,
    salesLt10: row.sales_lt_10,
    sales10_30: row.sales_10_30,
    sales30_50: row.sales_30_50,
    salesGt50: row.sales_gt_50,
  };
}

function dbTenantAnalyticsToAnalytics(row: DbTenantAnalyticsRow): TenantSurveyAnalytics {
  return {
    tenantUserId: row.tenant_user_id,
    tenantOrganization: row.tenant_organization || '',
    lastSurveyAt: row.last_survey_at,
    ...dbAnalyticsBaseToCamel(row),
  };
}

function dbEventAnalyticsToEventAnalytics(row: DbEventAnalyticsRow): TenantSurveyEventAnalytics {
  return {
    eventId: row.event_id,
    uniqueTenants: row.unique_tenants,
    uniqueCategories: row.unique_categories,
    lastSurveyAt: row.last_survey_at,
    ...dbAnalyticsBaseToCamel(row),
  };
}

function dbMonthlyTrendToTrend(row: DbMonthlyTrendRow): TenantSurveyMonthlyTrend {
  return {
    // `period` berasal dari `to_char(...)` SQL dan bisa null bila created_at
    // dan submitted_at sama-sama kosong — dinormalkan ke string kosong.
    period: typeof row.period === 'string' ? row.period : '',
    totalSubmissions: row.total_submissions,
    v2Count: row.v2_count,
    v3Count: row.v3_count,
    avgVenueRating: row.avg_venue_rating,
    avgManagementRating: row.avg_management_rating,
    avgEventOrganizationRating: row.avg_event_organization_rating,
    avgBoothFacilityRating: row.avg_booth_facility_rating,
    avgOverallRating: row.avg_overall_rating,
    trafficSignifikan: row.traffic_signifikan,
    trafficSedikitNaik: row.traffic_sedikit_naik,
    trafficTidakAda: row.traffic_tidak_ada,
    trafficMenurun: row.traffic_menurun,
    salesNoChange: row.sales_no_change,
    salesLt10: row.sales_lt_10,
    sales10_30: row.sales_10_30,
    sales30_50: row.sales_30_50,
    salesGt50: row.sales_gt_50,
  };
}

function mapAnalyticsRows<T>(data: unknown, map: (row: never) => T): T[] {
  if (!Array.isArray(data)) return [];
  return (data as unknown[]).map(row => map(row as never));
}

// ─── Tenant Survey Analytics ─────────────────────────────────────

type AnalyticsGroupMode = 'tenant' | 'event' | 'month';
interface AnalyticsFetchOptions { group?: AnalyticsGroupMode; eventId?: string; }

export function fetchTenantSurveyAnalytics(opts: { eventId?: string }): Promise<TenantSurveyAnalytics[]>;
export function fetchTenantSurveyAnalytics(): Promise<TenantSurveyAnalytics[]>;
export function fetchTenantSurveyAnalytics(opts: { group: 'event'; eventId?: string }): Promise<TenantSurveyEventAnalytics[]>;
export function fetchTenantSurveyAnalytics(opts: { group: 'month'; eventId?: string }): Promise<TenantSurveyMonthlyTrend[]>;
export function fetchTenantSurveyAnalytics(opts?: AnalyticsFetchOptions): Promise<TenantSurveyAnalytics[] | TenantSurveyEventAnalytics[] | TenantSurveyMonthlyTrend[]> {
  return fetchTenantSurveyAnalyticsImpl(opts) as Promise<TenantSurveyAnalytics[] | TenantSurveyEventAnalytics[] | TenantSurveyMonthlyTrend[]>;
}

async function fetchTenantSurveyAnalyticsImpl(opts?: AnalyticsFetchOptions): Promise<unknown[]> {
  const params = new URLSearchParams();
  if (opts?.group) params.set('group', opts.group);
  if (opts?.eventId) params.set('event_id', opts.eventId);
  const qs = params.toString();
  const data = await apiGet<unknown>(`/tenant/analytics${qs ? `?${qs}` : ''}`);
  const group = opts?.group ?? 'tenant';
  if (group === 'event') return mapAnalyticsRows(data, dbEventAnalyticsToEventAnalytics);
  if (group === 'month') return mapAnalyticsRows(data, dbMonthlyTrendToTrend);
  return mapAnalyticsRows(data, dbTenantAnalyticsToAnalytics);
}

export function fetchTenantSurveyEventAnalytics(eventId?: string): Promise<TenantSurveyEventAnalytics[]> {
  return fetchTenantSurveyAnalyticsImpl({ group: 'event', eventId }) as Promise<TenantSurveyEventAnalytics[]>;
}

export function fetchTenantSurveyMonthlyTrend(eventId?: string): Promise<TenantSurveyMonthlyTrend[]> {
  return fetchTenantSurveyAnalyticsImpl({ group: 'month', eventId }) as Promise<TenantSurveyMonthlyTrend[]>;
}

export async function fetchPublicTenantSurveyMonthlyTrend(eventId?: string): Promise<TenantSurveyMonthlyTrend[]> {
  const params = new URLSearchParams({ group: 'month' });
  if (eventId) params.set('event_id', eventId);
  try {
    const data = await apiGet<unknown>(`/tenant/results-analytics?${params.toString()}`);
    return mapAnalyticsRows(data, dbMonthlyTrendToTrend);
  } catch (err) {
    throw rewrapApiError(err, 'Gagal memuat tren bulanan');
  }
}

// ─── Public Tenant Survey ────────────────────────────────────────

export interface PublicTenantSurveyEventInfo {
  id: string; acara: string; tanggal: string; lokasi: string; eo: string; status: string; is_active?: boolean;
}

export async function fetchPublicTenantSurveyEvent(eventId: string): Promise<PublicTenantSurveyEventInfo | null> {
  try {
    const data = await apiGet<PublicTenantSurveyEventInfo & { is_active?: boolean }>(`/tenant/event-info?event_id=${encodeURIComponent(eventId)}`);
    return data || null;
  } catch (err) {
    // Hanya 404 yang berarti "event tidak ada/berakhir". 429 (rate limit) dan
    // 5xx HARUS dilempar supaya halaman menampilkan "coba lagi", bukan
    // "event tidak ditemukan" yang menyesatkan.
    if (err instanceof ApiError && Number(err.code) === 404) return null;
    throw err;
  }
}

interface DbPublicTenantEventRow {
  id: string; acara: string; tanggal: string; lokasi: string; eo: string; status: string;
}

/** Baris GET /tenant/events (snake server: id, acara, tanggal, lokasi, eo, status). */
function dbPublicTenantEventToInfo(row: DbPublicTenantEventRow): PublicTenantSurveyEventInfo {
  return {
    id: String(row.id),
    acara: String(row.acara || ''),
    tanggal: String(row.tanggal || ''),
    lokasi: String(row.lokasi || ''),
    eo: String(row.eo || ''),
    status: String(row.status || ''),
  };
}

export async function fetchPublicTenantSurveyEvents(): Promise<PublicTenantSurveyEventInfo[]> {
  const data = await apiGet<unknown>('/tenant/events');
  // /tenant/events mengembalikan array; saat tanpa config aktif data = { events: [] }.
  let rows: unknown = data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const rec = data as { events?: unknown };
    rows = Array.isArray(rec.events) ? rec.events : [];
  }
  if (!Array.isArray(rows)) return [];
  // Nama field event publik memang sudah camel-proof (id/acara/...), tetapi
  // mapping tetap eksplisit di boundary seperti modul API lain.
  return (rows as DbPublicTenantEventRow[]).map(dbPublicTenantEventToInfo);
}

export interface TenantDropdownOption {
  id: string; name: string; floor: string; lot: string; category: string;
  pic: string; picTelp: string; logo: string; status: string; participantEvoucher: string;
}

export async function fetchTenantDetail(id: string): Promise<{ id: string; name: string } | null> {
  const tid = (id || '').trim(); if (!tid) return null;
  try {
    const data = await apiGet<{ id: string; name: string }>(`/tenant/tenant-detail?id=${encodeURIComponent(tid)}`);
    return data || null;
  } catch (err) {
    // Hanya 404 (tenant tidak ada) yang berarti "tidak ditemukan"; error lain
    // (rate limit 429, 5xx, jaringan) harus sampai ke pemanggil.
    if (err instanceof ApiError && Number(err.code) === 404) return null;
    throw err;
  }
}

export async function fetchActiveTenants(query?: string): Promise<TenantDropdownOption[]> {
  const q = (query || '').trim(); if (q.length < 2) return [];
  const data = await apiGet<unknown>(`/tenant/tenants?q=${encodeURIComponent(q)}`);
  return Array.isArray(data) ? data as TenantDropdownOption[] : [];
}

export interface TenantRosterItem { id: string; name: string; floor: string; lot: string; category: string; logo: string; }

export async function fetchTenantRoster(): Promise<TenantRosterItem[]> {
  const data = await apiGet<unknown>('/tenant/roster');
  return Array.isArray(data) ? data as TenantRosterItem[] : [];
}

export async function fetchPublicTenantRoster(): Promise<TenantRosterItem[]> {
  try {
    const data = await apiGet<unknown>('/tenant/results-roster');
    return Array.isArray(data) ? data as TenantRosterItem[] : [];
  } catch (err) {
    // Semua ApiError → [] (degradasi): konsumen TenantSurveyResultsPage menampilkan
    // pesan rosterError untuk list kosong — tidak menyesatkan seperti direktori.
    if (err instanceof ApiError) return [];
    throw err;
  }
}

/** Direktori tenant publik — MID proxy, tanpa PIC/telp. Error jaringan/HTTP
 *  diteruskan agar UI bisa menampilkan error state + tombol Coba lagi. */
export async function fetchPublicTenantDirectory(): Promise<TenantRosterItem[]> {
  const data = await apiGet<unknown>('/tenant/directory');
  return Array.isArray(data) ? data as TenantRosterItem[] : [];
}

export async function checkPublicTenantSurveyDuplicate(eventId: string, deviceFingerprint: string): Promise<boolean> {
  try {
    const data = await apiGet<{ submitted?: boolean }>(`/tenant/check?event_id=${encodeURIComponent(eventId)}&fingerprint=${encodeURIComponent(deviceFingerprint)}`);
    return data?.submitted === true;
  } catch (err) {
    // Jangan fail-open untuk 429/5xx: menganggap "belum submit" saat server
    // sedang bermasalah membuat responden bisa mengisi ulang lalu ditolak 409.
    // Hanya 404 (endpoint/event tak ada) yang berarti "belum ada data".
    if (err instanceof ApiError && Number(err.code) === 404) return false;
    throw err;
  }
}

/**
 * Payload submit publik (schema v3). Sebelumnya tipe ini `extends
 * TenantSurveyFormData` (stub v2) dan mewajibkan `tenant_name`,
 * `business_category`, `business_subcategory` yang TIDAK PERNAH dikirim
 * halaman publik — pemanggil menutupinya dengan `as never`, sehingga
 * ketidakcocokan bentuk payload tersembunyi dari compiler.
 * Field di bawah = yang benar-benar divalidasi server
 * (`validatePublicSubmission`) + metadata anti-spam.
 */
export interface PublicTenantSurveySubmission {
  event_id: string;
  nama_gerai: string;
  lokasi_zona: string;
  kategori: string;
  kenaikan_traffic: string;
  kenaikan_sales: string;
  device_fingerprint: string;
  feedback_teks?: string | null;
  tenant_id?: string | null;
  pic_name?: string | null;
  pic_phone?: string | null;
}

export async function submitPublicTenantSurvey(data: PublicTenantSurveySubmission): Promise<{ id: string; created_at: string }> {
  const result = await apiPost<{ success: boolean; error?: string; id?: string; created_at?: string }>('/tenant/submit', data);
  if (!result.success) {
    // 409 duplikat → server kirim error "Kamu sudah pernah mengirim survey..."
    throw new ApiError(result.error || 'Gagal mengirim survei');
  }
  return { id: result.id || '', created_at: result.created_at || '' };
}

export async function fetchPublicCommunityDirectory(): Promise<{
  organizations: CommunityDirectoryOrganization[];
  categories: OrganizationType[];
}> {
  try {
    return await apiGet<{ organizations: CommunityDirectoryOrganization[]; categories: OrganizationType[] }>('/directory');
  } catch (err) {
    throw rewrapApiError(err, 'Gagal memuat direktori organisasi');
  }
}