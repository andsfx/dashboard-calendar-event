import type { AuthUser } from '../../types/auth';

/** Bentuk mentah user dari `/auth/me` dan `/auth/login` (snake_case). */
export interface AuthUserRow {
  id: string;
  email: string;
  display_name?: string | null;
  role: string;
  assigned_events?: unknown;
}

/** User DB/REST (snake_case) → AuthUser (camelCase) di boundary klien. */
export function mapAuthUser(row: AuthUserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || '',
    role: row.role as AuthUser['role'],
    assignedEvents: Array.isArray(row.assigned_events)
      ? row.assigned_events.filter((id): id is string => typeof id === 'string')
      : [],
  };
}
