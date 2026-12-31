import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity, Loader2,
  Plus, Pencil, Trash2, LogIn, LogOut, Mail, Settings, AlertCircle,
} from 'lucide-react';
import { fetchActivityLogs, type ActivityLogEntry } from '../../utils/api/activityLogApi';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';
import { NativeSelect } from '../shadcn/native-select';
import { Input } from '../shadcn/input';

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
  create_event: 'Membuat event',
  update_event: 'Mengubah event',
  delete_event: 'Menghapus event',
  batch_create_events: 'Membuat event massal',
  delete_recurring_series: 'Menghapus seri berulang',
  create_draft: 'Membuat draf',
  update_draft: 'Mengubah draf',
  delete_draft: 'Menghapus draf',
  publish_draft: 'Menerbitkan draf',
  restore_draft: 'Memulihkan draf',
  create_theme: 'Membuat tema',
  update_theme: 'Mengubah tema',
  delete_theme: 'Menghapus tema',
  create_album: 'Membuat album',
  delete_album: 'Menghapus album',
  set_album_cover: 'Mengatur cover album',
  link_album_event: 'Menautkan album ke event',
  create_album_photo: 'Mengunggah foto album',
  delete_album_photo: 'Menghapus foto album',
  create_event_photo: 'Mengunggah foto event',
  delete_event_photo: 'Menghapus foto event',
  update_event_photo_order: 'Mengubah urutan foto event',
  create_event_area: 'Membuat area',
  update_event_area: 'Mengubah area',
  delete_event_area: 'Menghapus area',
  create_area_photo: 'Mengunggah foto area',
  delete_area_photo: 'Menghapus foto area',
  update_area_photo_order: 'Mengubah urutan foto area',
  apply_location_mapping: 'Memetakan lokasi',
  create_news: 'Membuat berita',
  update_news: 'Mengubah berita',
  delete_news: 'Menghapus berita',
  create_letter: 'Membuat surat',
  update_letter: 'Mengubah surat',
  delete_letter: 'Menghapus surat',
  update_site_settings: 'Mengubah pengaturan situs',
  instagram_sync: 'Sinkronisasi Instagram',
  insight_narrative: 'Narasi insight',
  set_event_proposal: 'Mengatur proposal event',
  delete_event_proposal: 'Menghapus proposal event',
  create_exhibition: 'Membuat pameran',
  update_exhibition: 'Mengubah pameran',
  delete_exhibition: 'Menghapus pameran',
  set_exhibition_publication: 'Mengubah publikasi pameran',
  create_exhibition_slot: 'Membuat slot pameran',
  update_exhibition_slot: 'Mengubah slot pameran',
  delete_exhibition_slot: 'Menghapus slot pameran',
  generate_exhibition_slots: 'Membuat slot pameran',
  link_exhibition_activation: 'Menautkan aktivasi pameran',
  unlink_exhibition_activation: 'Melepas aktivasi pameran',
  update_exhibition_lead: 'Mengubah lead pameran',
  update_sponsor_lead: 'Mengubah lead sponsor',
  delete_sponsor_lead: 'Menghapus lead sponsor',
  update_registration_status: 'Mengubah status registrasi',
  link_registration_event: 'Menautkan registrasi ke event',
  create_tenant_survey: 'Membuat survei tenant',
  update_tenant_survey: 'Mengubah survei tenant',
  delete_tenant_survey: 'Menghapus survei tenant',
  review_tenant_survey: 'Meninjau survei tenant',
  reopen_tenant_survey: 'Membuka ulang survei tenant',
  set_survey_config: 'Mengatur konfigurasi survei',
  set_tenant_survey_config: 'Mengatur konfigurasi survei tenant',
  create_tenant_participation_option: 'Membuat opsi partisipasi',
  update_tenant_participation_option: 'Mengubah opsi partisipasi',
  delete_tenant_participation_option: 'Menghapus opsi partisipasi',
  create_tenant_event_proposal: 'Membuat proposal tenant',
  update_tenant_event_proposal: 'Mengubah proposal tenant',
  delete_tenant_event_proposal: 'Menghapus proposal tenant',
  update_tenant_participation: 'Mengubah partisipasi tenant',
  delete_tenant_participation: 'Menghapus partisipasi tenant',
  publish_collaboration_event: 'Menerbitkan event kolaborasi',
};

const RESOURCE_LABELS: Record<string, string> = {
  event: 'Event',
  draft: 'Draf',
  theme: 'Tema',
  user: 'Pengguna',
  survey_config: 'Konfigurasi survei',
  registration: 'Registrasi',
  album: 'Album',
  photo: 'Foto',
  event_area: 'Area event',
  news: 'Berita',
  generated_letter: 'Surat',
  settings: 'Pengaturan situs',
  sponsor_lead: 'Lead sponsor',
  exhibition: 'Pameran',
  exhibition_slot: 'Slot pameran',
  exhibition_lead: 'Lead pameran',
  tenant_survey: 'Survei tenant',
  tenant_survey_config: 'Konfigurasi survei tenant',
  tenant_event_proposal: 'Proposal tenant',
  tenant_participation: 'Partisipasi tenant',
  tenant_participation_option: 'Opsi partisipasi tenant',
  ai: 'AI',
  instagram: 'Instagram',
};

/** Kelompok aksi untuk filter — server mencocokkan prefix (`create%`). */
function actionGroup(action: string): string {
  if (action === 'create' || action.startsWith('create_') || action.startsWith('batch_create_')) return 'create';
  if (action === 'update' || action.startsWith('update_') || action.startsWith('set_') || action.startsWith('apply_') || action.startsWith('review_') || action.startsWith('reopen_') || action.startsWith('publish_') || action.startsWith('restore_') || action.startsWith('link_')) return 'update';
  if (action === 'delete' || action.startsWith('delete_') || action.startsWith('unlink_')) return 'delete';
  if (action === 'invite') return 'invite';
  if (action === 'login') return 'login';
  if (action === 'logout') return 'logout';
  return action;
}

function actionIcon(action: string): React.ReactNode {
  const group = actionGroup(action);
  return ACTION_ICONS[group] || <Settings className="h-3 w-3 text-[var(--wf-ink-muted)]" />;
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] || ACTION_LABELS[actionGroup(action)] || action.replace(/_/g, ' ');
}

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
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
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
      const data = await fetchActivityLogs({
        page,
        limit,
        actionType: filterAction || undefined,
        resourceType: filterResource || undefined,
        fromDate: dateFrom || undefined,
        toDate: dateTo || undefined,
      });
      if (cancelledRef.current) return;
      setLogs(data.logs);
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
                    {actionIcon(log.action)}
                  </div>
                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[var(--wf-ink)]">
                      <span className="font-semibold">{log.userEmail}</span>
                      {' '}
                      <span className="text-[var(--wf-ink-muted)]">{actionLabel(log.action)}</span>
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
