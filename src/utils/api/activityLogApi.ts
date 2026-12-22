/**
 * Boundary API log aktivitas (GET /activity-log) — snake_case DB ↔ camelCase klien.
 *
 * Komponen `ActivityLog` dulu mendefinisikan baris mentah + mapper-nya sendiri;
 * kontrak server jadi tersebar di UI. Sekarang mapper tinggal di sini, seperti
 * modul API lain di folder ini.
 */
import { apiGet } from '../../lib/rest';

/** Baris mentah dari GET /activity-log (kontrak server snake_case). */
export interface DbActivityLogRow {
  id: number;
  user_id: string | null;
  user_email: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string;
  created_at: string;
}

/** Model klien: boundary lokal, snake_case tidak bocor ke JSX. */
export interface ActivityLogEntry {
  id: number;
  userId: string | null;
  userEmail: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string;
  createdAt: string;
}

export function dbActivityLogToEntry(row: DbActivityLogRow): ActivityLogEntry {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    action: row.action,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    details: row.details,
    ipAddress: row.ip_address,
    createdAt: row.created_at,
  };
}

export interface ActivityLogQuery {
  page: number;
  limit: number;
  actionType?: string;
  resourceType?: string;
  /** Batas hari dalam zona Asia/Jakarta (+07:00), bukan UTC. */
  fromDate?: string;
  toDate?: string;
}

/** GET /activity-log → data: { logs, total, page, limit } (staff). */
export async function fetchActivityLogs(query: ActivityLogQuery): Promise<{ logs: ActivityLogEntry[]; total: number }> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.actionType) params.set('action_type', query.actionType);
  if (query.resourceType) params.set('resource_type', query.resourceType);
  // created_at adalah TIMESTAMPTZ; pengguna membaca waktu lokal Jakarta.
  if (query.fromDate) params.set('from', query.fromDate + 'T00:00:00+07:00');
  if (query.toDate) params.set('to', query.toDate + 'T23:59:59+07:00');
  const data = await apiGet<{ logs: DbActivityLogRow[]; total: number }>(`/activity-log?${params}`);
  return {
    logs: (data.logs || []).map(dbActivityLogToEntry),
    total: data.total,
  };
}
