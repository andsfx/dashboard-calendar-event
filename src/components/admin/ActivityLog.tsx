import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity, Loader2,
  Plus, Pencil, Trash2, LogIn, LogOut, Mail, Settings, AlertCircle,
} from 'lucide-react';
import { apiGet } from '../../lib/rest';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';
import { NativeSelect } from '../shadcn/native-select';
import { Input } from '../shadcn/input';

/** Baris mentah dari GET /activity-log (kontrak server snake_case). */
interface ActivityLogRow {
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
interface LogEntry {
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

function rowToLogEntry(row: ActivityLogRow): LogEntry {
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

const ACTION_ICONS: Record<string, React.ReactNode> = {
  create: <Plus className="h-3 w-3 text-[var(--wf-live)]" />,
  update: <Pencil className="h-3 w-3 text-[var(--wf-accent)]" />,
  delete: <Trash2 className="h-3 w-3 text-red-700 dark:text-red-300" />,
  login: <LogIn className="h-3 w-3 text-[var(--wf-accent)]" />,
  logout: <LogOut className="h-3 w-3 text-[var(--wf-ink-muted)]" />,
  invite: <Mail className="h-3 w-3 text-[var(--wf-action)]" />,
};

const ACTION_LABELS: Record<string, string> = {
  create: 'Membuat',
  update: 'Mengubah',
  delete: 'Menghapus',
  login: 'Login',
  logout: 'Logout',
  invite: 'Mengundang',
};

const RESOURCE_LABELS: Record<string, string> = {
  event: 'Event',
  draft: 'Draf',
  theme: 'Tema',
  user: 'Pengguna',
  survey_config: 'Konfigurasi survei',
  registration: 'Registrasi',
};

/** Label ramah untuk kunci `details` yang dikenal (bukan JSON mentah). */
const DETAIL_LABELS: Record<string, string> = {
  deactivated: 'Dinonaktifkan',
  is_active: 'Status aktif',
  activated: 'Diaktifkan',
  fields: 'Field diubah',
  role: 'Peran',
  email: 'Email',
  status: 'Status',
  previous_status: 'Status sebelumnya',
};

export function ActivityLog() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filterAction, setFilterAction] = useState('');
  const [filterResource, setFilterResource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const limit = 20;

  const cancelledRef = useRef(false);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // GET /api/v1/activity-log → data: { logs, total, page, limit } (staff).
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (filterAction) params.set('action_type', filterAction);
      if (filterResource) params.set('resource_type', filterResource);
      // Batas hari dalam zona Asia/Jakarta (+07:00), bukan UTC — created_at
      // adalah TIMESTAMPTZ dan pengguna membaca waktu lokal.
      if (dateFrom) params.set('from', dateFrom + 'T00:00:00+07:00');
      if (dateTo) params.set('to', dateTo + 'T23:59:59+07:00');
      const data = await apiGet<{ logs: ActivityLogRow[]; total: number }>(`/activity-log?${params}`);
      if (cancelledRef.current) return;
      setLogs((data.logs || []).map(rowToLogEntry));
      setTotal(data.total);
    } catch (err) {
      // Jangan biarkan daftar kosong menyamar sebagai "tidak ada aktivitas".
      if (cancelledRef.current) return;
      setError(err instanceof Error ? err.message : 'Gagal memuat log aktivitas');
      setLogs([]);
      setTotal(0);
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  }, [page, filterAction, filterResource, dateFrom, dateTo]);

  useEffect(() => {
    cancelledRef.current = false;
    void fetchLogs();
    return () => { cancelledRef.current = true; };
  }, [fetchLogs]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-[var(--wf-ink-muted)]">{total} aktivitas tercatat</p>
        </div>
      </div>

      {/* Toolbar filter berlabel di atas kontrol — pola yang sama dengan
          jadwal dan analitik. Kontrol tetap memakai state yang sama. */}
      <div className="flex flex-wrap items-end gap-3 rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-3 sm:p-4">
        <div>
          <Label htmlFor="log-filter-aksi" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">Aksi</Label>
          <NativeSelect id="log-filter-aksi" value={filterAction} onChange={e => { setFilterAction(e.target.value); setPage(1); }} className="h-10 w-full sm:min-w-40">
            <option value="">Semua aksi</option>
            <option value="create">Buat</option>
            <option value="update">Perbarui</option>
            <option value="delete">Hapus</option>
            <option value="login">Login</option>
            <option value="logout">Logout</option>
            <option value="invite">Undang</option>
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="log-filter-tipe" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">Tipe resource</Label>
          <NativeSelect id="log-filter-tipe" value={filterResource} onChange={e => { setFilterResource(e.target.value); setPage(1); }} className="h-10 w-full sm:min-w-40">
            <option value="">Semua tipe</option>
            <option value="event">Event</option>
            <option value="draft">Draf</option>
            <option value="user">Pengguna</option>
            <option value="theme">Tema</option>
            <option value="survey_config">Konfigurasi Survey</option>
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="log-filter-dari" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">Dari tanggal</Label>
          <Input id="log-filter-dari" type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }} className="h-10 w-full sm:w-40" />
        </div>
        <div>
          <Label htmlFor="log-filter-sampai" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">Sampai tanggal</Label>
          <Input id="log-filter-sampai" type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }} className="h-10 w-full sm:w-40" />
        </div>
        {(filterAction || filterResource || dateFrom || dateTo) && (
          <Button variant="ghost" size="sm" onClick={() => { setFilterAction(''); setFilterResource(''); setDateFrom(''); setDateTo(''); setPage(1); }} className="text-[var(--wf-accent)]">
            Atur Ulang
          </Button>
        )}
      </div>

      {/* Log entries */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-[var(--wf-accent)]" /></div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{error}</p>
              <Button variant="ghost" size="sm" onClick={fetchLogs}>
                Coba lagi
              </Button>
            </div>
          </div>
        </div>
      ) : logs.length === 0 ? (
        <div className="ui-dashboard-surface p-6 text-center">
          <Activity className="mx-auto h-8 w-8 text-[var(--wf-ink-muted)]" />
          <p className="mt-2 text-sm text-[var(--wf-ink-muted)]">Tidak ada aktivitas ditemukan</p>
        </div>
      ) : (
        <div className="ui-dashboard-surface">
          <div className="divide-y divide-[var(--wf-rule)]">
            {logs.map((log) => (
              <div key={log.id} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  {/* Icon */}
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
                    {ACTION_ICONS[log.action] || <Settings className="h-3 w-3 text-[var(--wf-ink-muted)]" />}
                  </div>
                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[var(--wf-ink)]">
                      <span className="font-semibold">{log.userEmail}</span>
                      {' '}
                      <span className="text-[var(--wf-ink-muted)]">{ACTION_LABELS[log.action] || log.action}</span>
                      {log.resourceType && (
                        <span className="text-[var(--wf-ink-muted)]"> {RESOURCE_LABELS[log.resourceType] || log.resourceType}</span>
                      )}
                      {log.resourceId && (
                        <span className="ml-1 rounded bg-[var(--wf-board-2)] px-1 py-0.5 font-mono text-[10px] text-[var(--wf-ink-muted)]">{log.resourceId.slice(0, 12)}</span>
                      )}
                    </p>
                    {/* Details — ringkasan field yang dikenal, bukan JSON mentah */}
                    {log.details && Object.keys(log.details).length > 0 && (
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[var(--wf-ink-muted)]">
                        {Object.entries(log.details).map(([key, value]) => (
                          <span key={key}>
                            <span className="text-[var(--wf-ink-muted)]">
                              {DETAIL_LABELS[key] || key}:
                            </span>{' '}
                            <span className="font-medium">
                              {typeof value === 'boolean'
                                ? value ? 'Ya' : 'Tidak'
                                : Array.isArray(value)
                                  ? value.join(', ')
                                  : typeof value === 'object' && value !== null
                                    ? `${Object.keys(value).length} field`
                                    : String(value)}
                            </span>
                          </span>
                        ))}
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] text-[var(--wf-ink-muted)] sm:hidden">
                      {new Date(log.createdAt).toLocaleString('id-ID')}
                      {log.ipAddress && ` · ${log.ipAddress}`}
                    </p>
                  </div>
                  <div className="ml-auto hidden shrink-0 text-right sm:block">
                    <time className="block text-[11px] tabular-nums text-[var(--wf-ink-muted)]" dateTime={log.createdAt}>
                      {new Date(log.createdAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </time>
                    {log.ipAddress && (
                      <span className="block text-[10px] text-[var(--wf-ink-muted)]">{log.ipAddress}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
            Sebelumnya
          </Button>
          <span className="text-xs text-[var(--wf-ink-muted)]">{page} / {totalPages}</span>
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
            Berikutnya
          </Button>
        </div>
      )}
    </div>
  );
}
