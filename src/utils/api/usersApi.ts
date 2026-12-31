/**
 * Boundary API untuk pengguna admin — snake_case DB ↔ camelCase klien.
 *
 * SEBELUMNYA `UserManagement` memanggil `apiGet('/users')` dan memakai
 * `u.display_name`/`u.is_active` langsung. Itu melanggar aturan boundary:
 * perubahan bentuk kolom DB tidak tertangkap di satu titik. Mapping-pnya
 * sekarang di sini; komponen menerima model klien camelCase.
 */
import { apiGet, apiPost, ApiError } from '../../lib/rest';

/** Baris mentah dari GET /users (superadmin/demo, email bisa disamarkan). */
interface DbUserRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  is_active: boolean;
  eo_organization: string;
  assigned_events: string[];
  last_login_at: string | null;
  created_at: string;
}

/** Model klien — camelCase, sesuai konvensi boundary. */
export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  eoOrganization: string;
  assignedEvents: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

function dbUserToAdminUser(row: DbUserRow): AdminUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || '',
    role: row.role,
    isActive: row.is_active === true,
    eoOrganization: row.eo_organization || '',
    assignedEvents: Array.isArray(row.assigned_events) ? row.assigned_events : [],
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at || '',
  };
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const { users } = await apiGet<{ users: DbUserRow[] }>('/users');
  return (users || []).map(dbUserToAdminUser);
}

/**
 * Update status aktif. Nama field body tetap snake_case karena itulah kontrak
 * POST /users-update — mapper boundary berlaku untuk bentuk data, bukan untuk
 * nama parameter protokol yang server terima apa adanya.
 */
export async function setAdminUserActive(userId: string, isActive: boolean): Promise<void> {
  const result = await apiPost<{ success: boolean; error?: string }>('/users-update', {
    user_id: userId,
    is_active: isActive,
  });
  if (!result.success) throw new ApiError(result.error || 'Gagal memperbarui status user');
}

export async function deactivateAdminUser(userId: string): Promise<void> {
  const result = await apiPost<{ success: boolean; error?: string }>('/users-delete', { user_id: userId });
  if (!result.success) throw new ApiError(result.error || 'Gagal menonaktifkan user');
}

/**
 * Buat user baru atau undang lewat email. Nama field body tetap snake_case
 * karena itu kontrak POST /users-create dan /users-invite.
 */
export async function createOrInviteAdminUser(
  mode: 'create' | 'invite',
  input: { email: string; password?: string; role: string; displayName: string; eoOrganization: string; assignedEvents?: string[] },
): Promise<void> {
  const body: Record<string, string | string[]> = {
    email: input.email,
    role: input.role,
    display_name: input.displayName,
    eo_organization: input.eoOrganization,
  };
  if (input.assignedEvents && (input.role === 'eo_tenant' || input.assignedEvents.length > 0)) {
    body.assigned_events = input.assignedEvents;
  }
  if (mode === 'create' && input.password !== undefined) body.password = input.password;
  const result = await apiPost<{ success: boolean; error?: string }>(
    mode === 'invite' ? '/users-invite' : '/users-create',
    body,
  );
  if (!result.success) throw new ApiError(result.error || 'Gagal menyimpan user');
}
