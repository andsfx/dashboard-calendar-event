import { useState, useCallback, useMemo, useEffect, type ReactNode } from 'react';
import {
  ClipboardCheck, Clock, CheckCircle, Eye, Edit, Send,
  AlertCircle, Star, Store, MapPin, Tag, TrendingUp, DollarSign,
  User, Phone, Search, ChevronLeft, ChevronRight, Filter, X,
} from 'lucide-react';
import type { TenantEventSurvey, EventItem, TenantSurveyStatus } from '../../types';
import { isV3Survey } from '../../utils/surveyUtils';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { NativeSelect } from '../shadcn/native-select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../shadcn/table';
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle, EmptyDescription } from '../shadcn/empty';

interface TenantSurveyListProps {
  surveys: TenantEventSurvey[];
  events: Array<Pick<EventItem, 'id' | 'acara' | 'dateStr' | 'status'>>;
  isLoading: boolean;
  error: string | null;
  /** Kegagalan refresh latar saat daftar lama masih tampil — non-blocking. */
  refreshError?: string | null;
  isAdmin?: boolean;
  /** Boleh menulis survei (admin atau eo_tenant). Demo tidak. */
  canWrite?: boolean;
  onNewSurvey: (eventId: string) => void;
  onEditDraft: (survey: TenantEventSurvey) => void;
  onEditSurvey?: (survey: TenantEventSurvey) => void;
  onSubmitDraft: (id: string) => Promise<void>;
  onViewDetail: (survey: TenantEventSurvey) => void;
  onRefresh: () => void;
}

const PAGE_SIZE = 12;

const STATUS_CONFIG = {
  draft: {
    label: 'Draf',
    icon: Clock,
    color: 'bg-[var(--wf-action)]/10 text-[var(--wf-action)]',
    dot: 'bg-[var(--wf-action)]',
  },
  submitted: {
    label: 'Terkirim',
    icon: CheckCircle,
    color: 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]',
    dot: 'bg-[var(--wf-accent)]',
  },
  reviewed: {
    label: 'Ditinjau',
    icon: Eye,
    color: 'bg-[var(--wf-live)]/10 text-[var(--wf-live)]',
    dot: 'bg-[var(--wf-live)]',
  },
} as const;

const STATUS_TABS: Array<{ key: TenantSurveyStatus | 'all'; label: string; dot?: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'draft', label: 'Draf', dot: 'bg-[var(--wf-action)]' },
  { key: 'submitted', label: 'Terkirim', dot: 'bg-[var(--wf-accent)]' },
  { key: 'reviewed', label: 'Ditinjau', dot: 'bg-[var(--wf-live)]' },
];

function ratingColor(n: number | null | undefined): string {
  if (n == null) return 'text-[var(--wf-ink-muted)]';
  if (n >= 4) return 'text-[var(--wf-live)]';
  if (n >= 3) return 'text-[var(--wf-action)]';
  return 'text-red-700 dark:text-red-300';
}

function StatusBadge({ status }: { status: TenantSurveyStatus }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.color}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}

function tenantLabel(survey: TenantEventSurvey): string {
  if (isV3Survey(survey)) return survey.namaGerai || survey.tenantName || '-';
  return survey.tenantName || survey.tenantOrganization || '-';
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function TenantSurveyList({
  surveys,
  events,
  isLoading,
  error,
  refreshError,
  isAdmin = false,
  canWrite = isAdmin,
  onNewSurvey,
  onEditDraft,
  onEditSurvey,
  onSubmitDraft,
  onViewDetail,
  onRefresh,
}: TenantSurveyListProps) {
  const openEdit = onEditSurvey ?? onEditDraft;
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [eventQuery, setEventQuery] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TenantSurveyStatus | 'all'>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [kategoriFilter, setKategoriFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);

  const counts = useMemo(() => {
    let draft = 0;
    let submitted = 0;
    let reviewed = 0;
    const gerai = new Set<string>();
    for (const s of surveys) {
      if (s.status === 'draft') draft += 1;
      else if (s.status === 'submitted') submitted += 1;
      else if (s.status === 'reviewed') reviewed += 1;
      const label = tenantLabel(s);
      if (label && label !== '-') gerai.add(label.toLowerCase());
    }
    return { total: surveys.length, draft, submitted, reviewed, gerai: gerai.size };
  }, [surveys]);

  const eventsInData = useMemo(() => {
    const ids = new Set(surveys.map((s) => s.eventId));
    return events.filter((e) => ids.has(e.id));
  }, [surveys, events]);

  const kategoriInData = useMemo(() => {
    const set = new Set<string>();
    for (const s of surveys) {
      if (s.kategori) set.add(s.kategori);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [surveys]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let result = surveys;

    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }
    if (eventFilter !== 'all') {
      result = result.filter((s) => s.eventId === eventFilter);
    }
    if (kategoriFilter !== 'all') {
      result = result.filter((s) => s.kategori === kategoriFilter);
    }
    if (q) {
      result = result.filter((s) => {
        const ev = eventMap.get(s.eventId);
        const hay = [
          tenantLabel(s),
          s.tenantOrganization,
          s.picName,
          s.picPhone,
          s.kategori,
          s.lokasiZona,
          s.kenaikanTraffic,
          s.kenaikanSales,
          ev?.acara,
          ev?.dateStr,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    return [...result].sort((a, b) => {
      const ta = new Date(a.submittedAt || a.updatedAt || a.createdAt).getTime();
      const tb = new Date(b.submittedAt || b.updatedAt || b.createdAt).getTime();
      return tb - ta;
    });
  }, [surveys, statusFilter, eventFilter, kategoriFilter, search, eventMap]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, eventFilter, kategoriFilter]);

  const hasActiveFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    eventFilter !== 'all' ||
    kategoriFilter !== 'all';

  const clearFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('all');
    setEventFilter('all');
    setKategoriFilter('all');
  }, []);

  const handleSubmitDraft = useCallback(
    async (id: string) => {
      setSubmittingId(id);
      setDraftError(null);
      try {
        await onSubmitDraft(id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengirim draf';
        setDraftError(msg);
      } finally {
        setSubmittingId(null);
      }
    },
    [onSubmitDraft],
  );

  // Admin draft picker: events that still have no admin-owned survey row.
  // Public v3 responses share event_id; still allow picker if only public rows exist.
  const availableEvents = useMemo(() => {
    return events
      .filter((ev) => {
        const forEvent = surveys.filter((s) => s.eventId === ev.id);
        if (forEvent.length === 0) return true;
        // Hide only when a non-public (admin/v2) survey already exists for event
        return forEvent.every((s) => isV3Survey(s));
      })
      .filter((ev) => {
        const q = eventQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          (ev.acara || '').toLowerCase().includes(q) ||
          (ev.dateStr || '').toLowerCase().includes(q)
        );
      });
  }, [events, surveys, eventQuery]);

  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-[var(--wf-board-2)]" />
          ))}
        </div>
        <div className="h-12 rounded-2xl bg-[var(--wf-board-2)]" />
        <div className="h-64 rounded-2xl bg-[var(--wf-board-2)]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{error}</p>
            <Button variant="ghost" onClick={onRefresh} className="mt-1 min-h-11 sm:min-h-0">
              Coba lagi
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {refreshError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">Data terbaru gagal dimuat. Menampilkan data terakhir yang berhasil dimuat.</span>
          <Button variant="ghost" onClick={onRefresh} className="min-h-11 sm:min-h-0">
            Coba lagi
          </Button>
        </div>
      )}
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="Total" value={counts.total} icon={<ClipboardCheck className="h-4 w-4" />} />
        <KpiCard label="Draf" value={counts.draft} icon={<Clock className="h-4 w-4" />} accent="amber" />
        <KpiCard label="Terkirim" value={counts.submitted} icon={<CheckCircle className="h-4 w-4" />} accent="emerald" />
        <KpiCard label="Tenant unik" value={counts.gerai} icon={<Store className="h-4 w-4" />} accent="brand" />
      </div>

      {/* Toolbar */}
      <div className="ui-dashboard-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 group">
            <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-[var(--wf-ink-muted)]" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari tenant, event, penanggung jawab, kategori…"
              // Placeholder hilang saat diketik dan bukan nama aksesibel
              // (axe: label-title-only). Label visual tidak ditambahkan karena
              // ikon kaca pembesar + placeholder sudah menandai fungsinya.
              aria-label="Cari tenant, event, penanggung jawab, kategori"
              className="w-full pl-9 min-h-11 sm:min-h-0"
            />
          </div>

          {/* Tombol buat hanya untuk yang boleh menulis. Sebelumnya tombol ini
              tampil juga untuk role read-only (mis. demo) dan selalu gagal 403
              setelah form diisi — lebih baik disembunyikan sejak awal. */}
          {canWrite && <div className="relative shrink-0">
            <Button className="w-full min-h-11 sm:min-h-0 sm:w-auto" onClick={() => setShowEventPicker(!showEventPicker)}>
              <ClipboardCheck className="size-4" />
              Buat penilaian mandiri
            </Button>

            {showEventPicker && (
              <div className="ui-dashboard-surface absolute right-0 z-20 mt-2 w-[min(calc(100%-2rem),20rem)] p-2 sm:w-80">
                <Input
                  type="search"
                  value={eventQuery}
                  onChange={(e) => setEventQuery(e.target.value)}
                  aria-label="Cari event…"
                  placeholder="Cari event…"
                  className="mb-2 w-full min-h-11 sm:min-h-0"
                />
                {availableEvents.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-[var(--wf-ink-muted)]">
                    {eventQuery.trim()
                      ? `Tidak ada event cocok "${eventQuery}"`
                      : 'Tidak ada event tersedia untuk draft admin'}
                  </p>
                ) : (
                  <div className="max-h-64 overflow-y-auto">
                    {availableEvents.map((ev) => (
                      /* Baris daftar penuh (dua blok teks) — shadcn `Button` ghost
                         dengan chrome primitif dinetralkan. `[text-align:left]`
                         dipakai (bukan `text-left`) karena `cn` mendedupe kelas
                         ber-key `text`, jadi `text-sm` asli akan ikut terbuang. */
                      <Button
                        key={ev.id}
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          onNewSurvey(ev.id);
                          setShowEventPicker(false);
                          setEventQuery('');
                        }}
                        className="flex! h-auto! min-h-11 w-full! cursor-pointer items-center justify-start! gap-2 whitespace-normal! rounded-xl border-0! px-3 py-2 text-sm transition-colors hover:bg-[var(--wf-board-2)]! [text-align:left] active:translate-y-0! font-normal! sm:min-h-0"
                      >
                        <span className="flex-1 truncate text-[var(--wf-ink)]">{ev.acara}</span>
                        <span className="shrink-0 text-[10px] text-[var(--wf-ink-muted)]">
                          {ev.status === 'past' ? 'past' : ev.status === 'ongoing' ? 'live' : ev.status}
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>}
        </div>

        {/* Status chips */}
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => {
            const count =
              tab.key === 'all'
                ? counts.total
                : tab.key === 'draft'
                  ? counts.draft
                  : tab.key === 'submitted'
                    ? counts.submitted
                    : counts.reviewed;
            return (
              <Button
                key={tab.key}
                variant={statusFilter === tab.key ? 'default' : 'outline'}
                aria-pressed={statusFilter === tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className="min-h-11 sm:min-h-0"
              >
                {tab.dot && (
                  <span
                    className={`h-2 w-2 rounded-full ${statusFilter === tab.key ? 'bg-[var(--wf-accent-ink)]/80' : tab.dot}`}
                  />
                )}
                {tab.label}
                <span
                  className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                    statusFilter === tab.key
                      ? 'bg-[var(--wf-board)] text-[var(--wf-accent)]'
                      : 'bg-[var(--wf-board)] text-[var(--wf-ink-muted)]'
                  }`}
                >
                  {count}
                </span>
              </Button>
            );
          })}
        </div>

        {/* Secondary filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[var(--wf-ink-muted)]" />
          <NativeSelect
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            aria-label="Filter event"
            className="[&>select]:min-h-11 sm:[&>select]:min-h-0"
          >
            <option value="all">Semua event</option>
            {eventsInData.map((ev) => (
              <option key={ev.id} value={ev.id}>{ev.acara}</option>
            ))}
          </NativeSelect>

          {kategoriInData.length > 0 && (
            <NativeSelect
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
              aria-label="Filter kategori"
              className="[&>select]:min-h-11 sm:[&>select]:min-h-0"
            >
              <option value="all">Semua kategori</option>
              {kategoriInData.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </NativeSelect>
          )}

          {hasActiveFilters && (
            <Button variant="ghost" onClick={clearFilters} className="min-h-11 sm:min-h-0">
              <X className="size-3" />
              Reset filter
            </Button>
          )}

          <span className="ml-auto text-[11px] tabular-nums text-[var(--wf-ink-muted)]">
            {filtered.length} dari {counts.total} response
          </span>
        </div>
      </div>

      {draftError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
          {draftError}
        </div>
      )}

      {/* Empty. `role="status"` ditempel pada EmptyHeader (teks saja), bukan
          pada Empty: blok kedua berisi tombol "Reset filter", dan live region
          yang membungkus tombol ikut membacakan tombolnya sebagai status. */}
      {surveys.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed border-[var(--wf-rule)] p-8">
          <EmptyMedia>
            <ClipboardCheck className="h-10 w-10 opacity-60" aria-hidden="true" />
          </EmptyMedia>
          <EmptyHeader role="status">
            <EmptyTitle className="text-sm font-medium">Belum ada self-assessment</EmptyTitle>
            <EmptyDescription className="text-xs">Aktifkan form public per event, atau buat draft admin di atas</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : filtered.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed border-[var(--wf-rule)] p-8">
          <EmptyMedia>
            <Search className="h-8 w-8 opacity-60" aria-hidden="true" />
          </EmptyMedia>
          <EmptyHeader role="status">
            <EmptyTitle className="text-sm font-medium">Tidak ada hasil filter</EmptyTitle>
          </EmptyHeader>
          <Button variant="ghost" className="mt-2 min-h-11 sm:min-h-0" onClick={clearFilters}>
            Reset filter
          </Button>
        </Empty>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-2 md:hidden">
            {pageItems.map((survey) => {
              const ev = eventMap.get(survey.eventId);
              const v3 = isV3Survey(survey);
              return (
                <div
                  key={survey.id}
                  className="ui-dashboard-surface p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--wf-ink)]">
                        {tenantLabel(survey)}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--wf-ink-muted)]">
                        {ev?.acara || survey.eventId}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={survey.status} />
                      {v3 && (
                        <span className="rounded-full bg-[var(--wf-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wf-accent)]">
                          Publik
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--wf-ink-muted)]">
                    {v3 ? (
                      <>
                        {survey.kategori && (
                          <span className="inline-flex items-center gap-1">
                            <Tag className="h-3 w-3" />
                            {survey.kategori}
                          </span>
                        )}
                        {survey.kenaikanTraffic && (
                          <span className="inline-flex items-center gap-1">
                            <TrendingUp className="h-3 w-3" />
                            {survey.kenaikanTraffic}
                          </span>
                        )}
                        {survey.kenaikanSales && (
                          <span className="inline-flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />
                            {survey.kenaikanSales}
                          </span>
                        )}
                      </>
                    ) : (
                      survey.overallRating != null && (
                        <span className={`inline-flex items-center gap-1 font-semibold ${ratingColor(survey.overallRating)}`}>
                          <Star className="h-3 w-3 fill-current" />
                          {survey.overallRating}/5
                        </span>
                      )
                    )}
                    <span>{formatShortDate(survey.submittedAt || survey.createdAt)}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionBtn onClick={() => onViewDetail(survey)} icon={Eye} label="Detail" />
                    {canWrite && (survey.status === 'draft' || (survey.status === 'submitted' && isAdmin)) && (
                      <ActionBtn onClick={() => openEdit(survey)} icon={Edit} label="Ubah" />
                    )}
                    {canWrite && survey.status === 'draft' && (
                      <ActionBtn
                        onClick={() => handleSubmitDraft(survey.id)}
                        icon={Send}
                        label={submittingId === survey.id ? '…' : 'Kirim'}
                        primary
                        disabled={submittingId === survey.id}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="ui-dashboard-surface hidden overflow-hidden md:block">
            <Table tableLabel="Daftar self-assessment tenant" className="min-w-[720px] text-left">
              <TableHeader>
                <TableRow className="ui-dashboard-muted border-b border-[var(--wf-rule)] text-[11px] font-semibold uppercase tracking-wide text-[var(--wf-ink-muted)] ">
                  <TableHead scope="col" className="px-4 py-3">Tenant</TableHead>
                  <TableHead scope="col" className="px-4 py-3">Event</TableHead>
                  <TableHead scope="col" className="px-4 py-3">Dampak</TableHead>
                  <TableHead scope="col" className="px-4 py-3">Status</TableHead>
                  <TableHead scope="col" className="px-4 py-3">Tanggal</TableHead>
                  <TableHead scope="col" className="px-4 py-3 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
            <TableBody className="divide-y divide-[var(--wf-rule)]">
              {pageItems.map((survey) => {
                  const ev = eventMap.get(survey.eventId);
                  const v3 = isV3Survey(survey);
                  return (
                    <TableRow
                      key={survey.id}
                      className="group transition-colors hover:bg-[var(--wf-board-2)]"
                    >
                      <TableCell className="px-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[var(--wf-ink)]">
                            {tenantLabel(survey)}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--wf-ink-muted)]">
                            {v3 ? (
                              <>
                                {survey.lokasiZona && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <MapPin className="h-3 w-3" />
                                    {survey.lokasiZona}
                                  </span>
                                )}
                                {survey.kategori && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Tag className="h-3 w-3" />
                                    {survey.kategori}
                                  </span>
                                )}
                                {survey.picName && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <User className="h-3 w-3" />
                                    {survey.picName}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                {survey.tenantOrganization && (
                                  <span>{survey.tenantOrganization}</span>
                                )}
                                {survey.picPhone && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Phone className="h-3 w-3" />
                                    {survey.picPhone}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <p className="max-w-[14rem] truncate text-[var(--wf-ink)]">
                          {ev?.acara || survey.eventId}
                        </p>
                        <p className="text-[11px] text-[var(--wf-ink-muted)]">{ev?.dateStr || '-'}</p>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        {v3 ? (
                          <div className="space-y-0.5 text-[11px]">
                            <p className="inline-flex items-center gap-1 text-[var(--wf-ink-muted)]">
                              <TrendingUp className="h-3 w-3 text-[var(--wf-ink-muted)]" />
                              {survey.kenaikanTraffic || '-'}
                            </p>
                            <p className="inline-flex items-center gap-1 text-[var(--wf-ink-muted)]">
                              <DollarSign className="h-3 w-3 text-[var(--wf-ink-muted)]" />
                              {survey.kenaikanSales || '-'}
                            </p>
                          </div>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${ratingColor(survey.overallRating)}`}>
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {survey.overallRating != null ? `${survey.overallRating}/5` : '-'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={survey.status} />
                          {v3 && (
                            <span className="rounded-full bg-[var(--wf-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wf-accent)]">
                              Publik
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-xs tabular-nums text-[var(--wf-ink-muted)]">
                        {formatShortDate(survey.submittedAt || survey.createdAt)}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <ActionBtn onClick={() => onViewDetail(survey)} icon={Eye} label="Detail" compact />
                          {canWrite && (survey.status === 'draft' || (survey.status === 'submitted' && isAdmin)) && (
                            <ActionBtn onClick={() => openEdit(survey)} icon={Edit} label="Ubah" compact />
                          )}
                          {canWrite && survey.status === 'draft' && (
                            <ActionBtn
                              onClick={() => handleSubmitDraft(survey.id)}
                              icon={Send}
                              label={submittingId === survey.id ? '…' : 'Kirim'}
                              primary
                              compact
                              disabled={submittingId === survey.id}
                            />
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--wf-rule)] px-4 py-3">
                <p className="text-xs text-[var(--wf-ink-muted)]">
                  Halaman {safePage} / {totalPages}
                  <span className="ml-1 text-[var(--wf-ink-muted)]">
                    · {(safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, filtered.length)} dari{' '}
                    {filtered.length}
                  </span>
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-11 sm:min-h-0"
                  >
                    <ChevronLeft className="size-3.5" />
                    Sebelum
                  </Button>
                  <Button
                    variant="outline"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="min-h-11 sm:min-h-0"
                  >
                    Berikut
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between md:hidden">
              <Button
                variant="outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-11 md:min-h-0"
              >
                <ChevronLeft className="size-3.5" />
                Sebelum
              </Button>
              <span className="text-xs tabular-nums text-[var(--wf-ink-muted)]">
                {safePage} / {totalPages}
              </span>
              <Button
                variant="outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-11 md:min-h-0"
              >
                Berikut
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  accent = 'slate',
}: {
  label: string;
  value: number;
  icon: ReactNode;
  accent?: 'slate' | 'amber' | 'emerald' | 'brand';
}) {
  const iconColor = {
    slate: 'text-[var(--wf-accent)]',
    amber: 'text-[var(--wf-action)]',
    emerald: 'text-[var(--wf-live)]',
    brand: 'text-[var(--wf-accent)]',
  }[accent];

  return (
    <div className="ui-dashboard-surface p-3.5">
      <div className={`flex items-center gap-2 ${iconColor}`}>
        {icon}
        <span className="text-[11px] font-medium text-[var(--wf-ink-muted)]">{label}</span>
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--wf-ink)]">{value}</p>
    </div>
  );
}

function ActionBtn({
  onClick,
  icon: Icon,
  label,
  primary = false,
  compact = false,
  disabled = false,
}: {
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  primary?: boolean;
  compact?: boolean;
  disabled?: boolean;
}) {
  // Kartu mobile tampil sampai md dan tabel desktop baru muncul pada md — jadi
  // minimum 44 px dipertahankan sampai md, lalu ringkas lagi seperti semula.
  return (
    <Button
      variant={primary ? 'default' : 'outline'}
      className={compact ? 'min-h-11 text-[11px] md:min-h-0' : 'min-h-11 md:min-h-0'}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon className="size-3" />
      {label}
    </Button>
  );
}
