import { Suspense, lazy, useMemo, useState, useCallback, useEffect } from 'react';
import {
  BarChart3,
  Download,
  Filter,
  Loader2,
  MapPin,
  MessageSquareText,
  Store,
  Tag,
  TrendingUp,
  DollarSign,
  Search,
  RotateCcw,
  Inbox,
  X,
  Check,
  CircleDashed,
  Share2,
  CalendarDays,
  ChevronDown,
} from 'lucide-react';
import { Button } from '../shadcn/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../shadcn/empty';
import { Input } from '../shadcn/input';
import { NativeSelect } from '../shadcn/native-select';
import { Label } from '../shadcn/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../shadcn/tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../shadcn/table';
import type { EventItem, TenantEventSurvey } from '../../types';
import { useTenantSurveys } from '../../hooks/useTenantSurveys';
import TenantSurveyTrendChart from './TenantSurveyTrendChart';
import { SURVEY_OPTIONS } from '../../constants/survey-options';
import {
  EMPTY_FILTER,
  aggregateResults,
  filterSurveys,
  type ResultsFilter,
} from '../../utils/tenantSurveyResultsAggregate';
import { renderTenantSurveyResultsPdfResult } from '../../utils/tenantSurveyResultsPdf';
import type { SurveyPdfSection } from '../pdf/buildSurveyResultsPdf';
// Modal ekspor memakai ModalWrapper → md-dialog (Material Web + Lit). Dimuat
// malas supaya MD3 tidak ikut initial load halaman PUBLIK ini.
const PdfExportOptionsModal = lazy(() =>
  import('../pdf/PdfExportOptionsModal').then(m => ({ default: m.PdfExportOptionsModal })),
);
import { SURVEY_SECTION_OPTIONS } from '../pdf/pdfSectionOptions';
import {
  fetchPublicTenantRoster,
  type TenantRosterItem,
} from '../../utils/domainApi';
import { usePageMeta } from '../../utils/pageMeta';
import {
  FIELD,
  TRAFFIC_COLORS,
  SALES_COLORS,
  DistBars,
  KpiCard,
  StatusBadge,
  pctTone,
  isFilterActive,
  ResultsReadingGuide,
  EventFilterSearch,
  EventShareRow,
  type EventFilterOption,
} from './TenantSurveyResultsParts';

/**
 * Padanan `FIELD` untuk `NativeSelect`. `NativeSelect` membungkus `<select>`
 * dengan `<div>`, jadi lebar dipasang pada wrapper dan token visual `FIELD`
 * dipasang pada elemen `<select>` di dalamnya lewat `[&>select]:*`.
 */
const SELECT_FIELD =
  'w-full [&>select]:h-auto [&>select]:rounded-lg [&>select]:border-[var(--wf-rule-control)] [&>select]:bg-[var(--wf-board)] [&>select]:px-2.5 [&>select]:py-2 [&>select]:pr-8 [&>select]:text-sm [&>select]:text-[var(--wf-ink)]';

interface Props {
  events: EventItem[];
  canExport?: boolean;
  /** Use rate-limited public APIs (no login). Default true for standalone page. */
  publicMode?: boolean;
  /**
   * True hanya bila komponen ini adalah root halaman sendiri (tanpa
   * `DashboardShell`). Menentukan landmark: `main#konten-utama` vs `div`.
   * Di dalam shell (mis. rute `/tenant-survey-results`) shell sudah punya
   * `<main>`, jadi biarkan false agar tidak ada main bersarang.
   */
  standalone?: boolean;
}

type RosterTab = 'all' | 'done' | 'pending';

export default function TenantSurveyResultsPage({
  events,
  canExport = false,
  publicMode = true,
  standalone = false,
}: Props) {
  usePageMeta({
    title: 'Hasil survei tenant - Metropolitan Mall Bekasi',
    description: 'Hasil survei kunjungan dan penjualan tenant setelah event di Metropolitan Mall Bekasi.',
  });
  const { surveys, isLoading, error, refreshSurveys } = useTenantSurveys(undefined, { publicMode });
  const [filter, setFilter] = useState<ResultsFilter>(EMPTY_FILTER);
  const [feedbackQ, setFeedbackQ] = useState('');
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [hasOpenedExportOptions, setHasOpenedExportOptions] = useState(false);
  useEffect(() => {
    if (showExportOptions) setHasOpenedExportOptions(true);
  }, [showExportOptions]);
  const [exportError, setExportError] = useState('');
  const [roster, setRoster] = useState<TenantRosterItem[]>([]);
  const [rosterLoading, setRosterLoading] = useState(true);
  const [rosterError, setRosterError] = useState('');
  const [rosterReloadKey, setRosterReloadKey] = useState(0);
  const [rosterTab, setRosterTab] = useState<RosterTab>('pending');
  const [rosterQ, setRosterQ] = useState('');
  const [shareSearch, setShareSearch] = useState('');
  /** Main content tabs — avoids infinite scroll of every section */
  type MainTab = 'ringkasan' | 'checklist' | 'bagikan' | 'detail';
  const [mainTab, setMainTab] = useState<MainTab>('ringkasan');
  /** Mobile: keep secondary filters collapsed so sticky bar stays short */
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setRosterLoading(true);
    setRosterError('');
    void fetchPublicTenantRoster()
      .then((list) => {
        if (cancelled) return;
        setRoster(list);
        setRosterLoading(false);
        if (list.length === 0) {
          setRosterError('Data tenant kosong atau gagal dimuat. Coba muat ulang.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setRoster([]);
        setRosterLoading(false);
        setRosterError('Data tenant gagal dimuat. Coba muat ulang.');
      });
    return () => {
      cancelled = true;
    };
  }, [rosterReloadKey]);

  const eventMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of events) m.set(e.id, e.acara);
    return m;
  }, [events]);

  /** Events that can host public survey form (ongoing + past), with names. */
  const shareableEvents = useMemo(() => {
    const list = events
      .filter((e) => e.status === 'past' || e.status === 'ongoing')
      .slice()
      .sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || ''));

    // Fallback: event_id from surveys not yet in events prop (e.g. partial load)
    const known = new Set(list.map((e) => e.id));
    for (const s of surveys) {
      if (known.has(s.eventId)) continue;
      const found = events.find((e) => e.id === s.eventId);
      if (found) {
        list.push(found);
        known.add(found.id);
        continue;
      }
      // Minimal stub so share row still shows when only survey data loaded
      list.push({
        id: s.eventId,
        acara: `Event ${s.eventId.slice(0, 8)}…`,
        status: 'past',
        dateStr: '',
        tanggal: '',
        day: '',
        jam: '',
        lokasi: '',
        eo: '',
        pic: '',
        phone: '',
        keterangan: '',
        month: '',
        category: '',
        categories: [],
        priority: 'medium',
        eventModel: '',
        eventNominal: '',
        eventModelNotes: '',
        rowIndex: 0,
      } as EventItem);
      known.add(s.eventId);
    }
    return list;
  }, [events, surveys]);

  const responseCountByEvent = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of surveys) {
      if (s.status !== 'submitted' && s.status !== 'reviewed') continue;
      m.set(s.eventId, (m.get(s.eventId) || 0) + 1);
    }
    return m;
  }, [surveys]);

  const eventOptions = useMemo((): EventFilterOption[] => {
    // Prefer shareable list so filter shows event names even before responses exist
    const byId = new Map(shareableEvents.map((e) => [e.id, e]));
    for (const s of surveys) {
      if (!byId.has(s.eventId)) {
        const found = events.find((e) => e.id === s.eventId);
        if (found) byId.set(found.id, found);
      }
    }
    return [...byId.values()]
      .map((e) => ({
        id: e.id,
        label: e.acara,
        status: e.status,
        dateStr: e.dateStr || '',
      }))
      // Newest first (dateStr desc); ongoing before past on same day
      .sort((a, b) => {
        const d = (b.dateStr || '').localeCompare(a.dateStr || '');
        if (d !== 0) return d;
        if (a.status === 'ongoing' && b.status !== 'ongoing') return -1;
        if (b.status === 'ongoing' && a.status !== 'ongoing') return 1;
        return a.label.localeCompare(b.label, 'id');
      });
  }, [shareableEvents, surveys, events]);

  const selectedEvent = useMemo(() => {
    if (filter.eventId === 'all') return null;
    return (
      events.find((e) => e.id === filter.eventId) ||
      shareableEvents.find((e) => e.id === filter.eventId) ||
      null
    );
  }, [events, shareableEvents, filter.eventId]);

  const shareList = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    const list =
      filter.eventId !== 'all' && selectedEvent
        ? [selectedEvent]
        : shareableEvents;
    if (!q) return list;
    return list.filter((e) => e.acara.toLowerCase().includes(q));
  }, [filter.eventId, selectedEvent, shareableEvents, shareSearch]);

  const filtered = useMemo(() => filterSurveys(surveys, filter), [surveys, filter]);
  const agg = useMemo(() => aggregateResults(filtered), [filtered]);

  /** tenant_id + normalized name from filtered surveys (scope = current filter, esp. event) */
  const filledKeys = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const s of filtered) {
      if (s.tenantId) ids.add(String(s.tenantId));
      const n = (s.namaGerai || s.tenantName || '').trim().toLowerCase();
      if (n) names.add(n);
    }
    return { ids, names };
  }, [filtered]);

  const checklist = useMemo(() => {
    return roster.map((t) => {
      const byId = filledKeys.ids.has(t.id);
      const byName = filledKeys.names.has(t.name.trim().toLowerCase());
      return { ...t, filled: byId || byName };
    });
  }, [roster, filledKeys]);

  const checklistStats = useMemo(() => {
    const done = checklist.filter((t) => t.filled).length;
    const total = checklist.length;
    return { done, pending: total - done, total };
  }, [checklist]);

  const checklistView = useMemo(() => {
    const q = rosterQ.trim().toLowerCase();
    return checklist
      .filter((t) => {
        if (rosterTab === 'done' && !t.filled) return false;
        if (rosterTab === 'pending' && t.filled) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.floor.toLowerCase().includes(q) ||
          t.lot.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.filled !== b.filled) return a.filled ? 1 : -1; // pending first in "all"
        return a.name.localeCompare(b.name, 'id');
      });
  }, [checklist, rosterQ, rosterTab]);

  const trendEventId = filter.eventId === 'all' ? null : filter.eventId;

  const feedbackFiltered = useMemo(() => {
    const q = feedbackQ.trim().toLowerCase();
    if (!q) return agg.feedback;
    return agg.feedback.filter(
      (f) => f.text.toLowerCase().includes(q) || f.gerai.toLowerCase().includes(q),
    );
  }, [agg.feedback, feedbackQ]);

  const eventLabel =
    filter.eventId === 'all'
      ? 'Semua event'
      : selectedEvent?.acara || eventMap.get(filter.eventId) || filter.eventId;

  const setField = useCallback(<K extends keyof ResultsFilter>(key: K, value: ResultsFilter[K]) => {
    setFilter((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilter = useCallback(() => {
    setFilter(EMPTY_FILTER);
  }, []);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: keyof ResultsFilter; label: string }> = [];
    if (filter.eventId !== 'all') {
      chips.push({ key: 'eventId', label: eventMap.get(filter.eventId) || filter.eventId });
    }
    if (filter.dateFrom) chips.push({ key: 'dateFrom', label: `Dari ${filter.dateFrom}` });
    if (filter.dateTo) chips.push({ key: 'dateTo', label: `Sampai ${filter.dateTo}` });
    if (filter.zona !== 'all') chips.push({ key: 'zona', label: filter.zona });
    if (filter.kategori !== 'all') chips.push({ key: 'kategori', label: filter.kategori });
    if (filter.status !== 'all') {
      chips.push({
        key: 'status',
        label: filter.status === 'submitted' ? 'Telah dikirim' : 'Telah ditinjau',
      });
    }
    return chips;
  }, [filter, eventMap]);

  const clearChip = useCallback((key: keyof ResultsFilter) => {
    setFilter((prev) => ({
      ...prev,
      [key]: key === 'dateFrom' || key === 'dateTo' ? '' : key === 'status' ? 'all' : 'all',
    }));
  }, []);

  const handleExportPdf = useCallback(async (sections: string[]) => {
    if (!canExport) return;
    setExportError('');
    try {
      return await renderTenantSurveyResultsPdfResult(
        {
          aggregate: agg,
          filter,
          eventLabel,
          generatedAt: new Date().toLocaleString('id-ID'),
        },
        { sections: sections as SurveyPdfSection[] },
      );
    } catch (err) {
      console.error(err);
      setExportError('Gagal membuat PDF. Coba lagi.');
      throw err;
    }
  }, [agg, canExport, eventLabel, filter]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--wf-accent-soft)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--wf-accent)]" />
        </div>
        <p className="text-sm font-medium text-[var(--wf-ink-muted)]">
          Memuat hasil evaluasi tenant…
        </p>
        <p className="text-xs text-[var(--wf-ink-muted)]">Memuat data survei…</p>
      </div>
    );
  }

  const filterDirty = isFilterActive(filter);

  const mainTabs: Array<{ id: MainTab; label: string; shortLabel: string; count?: number }> = [
    { id: 'ringkasan', label: 'Ringkasan', shortLabel: 'Ringkas', count: agg.total },
    { id: 'checklist', label: 'Daftar periksa tenant', shortLabel: 'Periksa', count: checklistStats.pending },
    { id: 'bagikan', label: 'Bagikan formulir survei', shortLabel: 'Bagikan', count: shareableEvents.length },
    { id: 'detail', label: 'Detail', shortLabel: 'Detail', count: agg.rows.length },
  ];

  const advancedFilterCount =
    (filter.dateFrom ? 1 : 0) +
    (filter.dateTo ? 1 : 0) +
    (filter.zona !== 'all' ? 1 : 0) +
    (filter.kategori !== 'all' ? 1 : 0) +
    (filter.status !== 'all' ? 1 : 0);

  // Landmark hanya bila halaman ini berdiri sendiri (`standalone`), BUKAN
  // berdasarkan `publicMode`: rute `/tenant-survey-results` memakai
  // publicMode untuk sumber data tetapi dirender di dalam DashboardShell yang
  // sudah punya <main>. `standalone=true` hanya untuk root di luar shell.
  const Root = standalone ? 'main' : 'div';
  const rootLandmarkProps = standalone
    ? { id: 'konten-utama', tabIndex: -1, role: 'main' as const }
    : {};

  return (
    <Root {...rootLandmarkProps} className="space-y-3 sm:space-y-4">
      {/* Report header — compact */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-[var(--wf-ink)] sm:text-2xl">
            Hasil Evaluasi Tenant
          </h1>
          {selectedEvent ? (
            <p className="mt-1">
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[var(--wf-accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--wf-accent)]">
                <CalendarDays className="h-3 w-3 shrink-0" aria-hidden />
                <span className="truncate">{selectedEvent.acara}</span>
              </span>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {canExport && (
            <Button
              type="button"
              onClick={() => setShowExportOptions(true)}
              disabled={agg.total === 0}
              className="h-auto w-full shrink-0 gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold sm:w-auto sm:py-2"
            >
              <Download className="h-4 w-4" aria-hidden />
              Ekspor PDF
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-[var(--wf-radius-board)] border border-red-600/20 bg-red-600/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <span className="flex-1">{error}</span>
          <Button
            type="button"
            variant="outline"
            onClick={() => { void refreshSurveys(); }}
            className="min-h-11 sm:min-h-0"
          >
            Coba lagi
          </Button>
        </div>
      )}
      {exportError && (
        <div
          role="alert"
          className="rounded-[var(--wf-radius-board)] border border-red-600/20 bg-red-600/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          {exportError}
        </div>
      )}

      <ResultsReadingGuide />

      {/* Filter toolbar — overflow-visible so event dropdown is not clipped */}
      <section
        className="ui-dashboard-surface sticky top-[3.25rem] z-30 overflow-visible supports-[backdrop-filter]:bg-[color-mix(in_srgb,var(--wf-board)_92%,transparent)] supports-[backdrop-filter]:backdrop-blur-md"
        aria-labelledby="filter-heading"
      >
        <div className="bg-[var(--wf-board-2)] flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wf-rule)] px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 text-[var(--wf-ink-muted)]">
            <Filter className="h-3.5 w-3.5 shrink-0 text-[var(--wf-accent)]" aria-hidden />
            <h2 id="filter-heading" className="text-[11px] font-bold uppercase tracking-wide">
              Filter
            </h2>
            <span className="rounded-full bg-[var(--wf-rule-strong)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--wf-ink)]">
              {agg.total}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {filterDirty && (
              <Button
                type="button"
                variant="ghost"
                onClick={resetFilter}
                aria-label="Reset filter"
                className="ui-focus-ring inline-flex h-auto items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--wf-accent)] transition-colors hover:bg-[var(--wf-accent-soft)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden />
                <span className="hidden sm:inline">Reset</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setFiltersOpen((v) => !v)}
              className="ui-focus-ring h-auto inline-flex items-center gap-1 rounded-lg border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2 py-1 text-[11px] font-semibold text-[var(--wf-ink-muted)] transition-colors hover:bg-[var(--wf-board-2)] sm:hidden"
              aria-expanded={filtersOpen}
            >
              Lanjutan
              {advancedFilterCount > 0 && (
                <span className="rounded-full bg-[var(--wf-accent-soft)] px-1.5 text-[10px] tabular-nums text-[var(--wf-accent)]">
                  {advancedFilterCount}
                </span>
              )}
              <ChevronDown className={`h-3.5 w-3.5 transition-colors ${filtersOpen ? 'rotate-180' : ''}`} aria-hidden />
            </Button>
          </div>
        </div>

        <div className="space-y-2.5 p-3 sm:p-4">
          {/* Event always visible — primary control */}
          <div className="min-w-0">
            <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
              Event
            </span>
            <EventFilterSearch
              value={filter.eventId}
              options={eventOptions}
              onChange={(id) => setField('eventId', id)}
            />
          </div>

          {/* Secondary filters: collapsed on mobile by default */}
          <div
            className={`grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 ${
              filtersOpen ? 'grid' : 'hidden sm:grid'
            }`}
          >
            <Label className="block min-w-0 font-normal leading-normal">
              <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
                Dari tanggal
              </span>
              <Input
                type="date"
                value={filter.dateFrom}
                onChange={(e) => setField('dateFrom', e.target.value)}
                className={`${FIELD} h-auto`}
              />
            </Label>
            <Label className="block min-w-0 font-normal leading-normal">
              <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
                Sampai tanggal
              </span>
              <Input
                type="date"
                value={filter.dateTo}
                onChange={(e) => setField('dateTo', e.target.value)}
                className={`${FIELD} h-auto`}
              />
            </Label>
            <Label className="block min-w-0 font-normal leading-normal">
              <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
                Zona
              </span>
              <NativeSelect
                value={filter.zona}
                onChange={(e) => setField('zona', e.target.value)}
                className={SELECT_FIELD}
              >
                <option value="all">Semua zona</option>
                {SURVEY_OPTIONS.lokasi_zona.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            <Label className="block min-w-0 font-normal leading-normal">
              <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
                Kategori
              </span>
              <NativeSelect
                value={filter.kategori}
                onChange={(e) => setField('kategori', e.target.value)}
                className={SELECT_FIELD}
              >
                <option value="all">Semua kategori</option>
                {SURVEY_OPTIONS.kategori.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            <Label className="block min-w-0 font-normal leading-normal sm:col-span-2 xl:col-span-1">
              <span className="mb-1 block text-[11px] font-medium text-[var(--wf-ink-muted)]">
                Status
              </span>
              <NativeSelect
                value={filter.status}
                onChange={(e) => {
                  // Hanya nilai yang benar-benar ada di <option> dan di union
                  // ResultsFilter ('draft' BUKAN nilai sah di sini).
                  const next = e.target.value;
                  if (next === 'all' || next === 'submitted' || next === 'reviewed') {
                    setField('status', next);
                  }
                }}
                className={SELECT_FIELD}
              >
                <option value="all">Semua (telah dikirim)</option>
                <option value="submitted">Telah dikirim</option>
                <option value="reviewed">Telah ditinjau</option>
              </NativeSelect>
            </Label>
          </div>
        </div>

        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--wf-rule)] px-3 py-2 sm:px-4 sm:py-2.5">
            <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--wf-ink-muted)]">
              Aktif
            </span>
            {activeChips.map((c) => (
              <Button
                key={c.key}
                type="button"
                variant="ghost"
                onClick={() => clearChip(c.key)}
                className="ui-focus-ring h-auto inline-flex max-w-[min(100%,14rem)] items-center gap-1 rounded-full bg-[var(--wf-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--wf-accent)] ring-1 ring-inset ring-[var(--wf-accent)]/25 transition-colors hover:bg-[var(--wf-accent)]/15"
                title="Hapus filter ini"
              >
                <span className="truncate">{c.label}</span>
                <X className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
              </Button>
            ))}
          </div>
        )}
      </section>

      {/* KPI strip — always 2×2 on phone */}
      <section aria-label="Ringkasan angka" className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
        <KpiCard
          label="Total isian"
          value={agg.total}
          icon={<BarChart3 className="h-4 w-4" aria-hidden />}
          helper="Formulir yang telah dikirim"
        />
        <KpiCard
          label="Tenant yang sudah isi"
          value={
            rosterLoading
              ? '…'
              : checklistStats.total > 0
                ? `${checklistStats.done}/${checklistStats.total}`
                : agg.uniqueGerai
          }
          icon={<Store className="h-4 w-4" aria-hidden />}
          helper={
            checklistStats.total > 0
              ? `${checklistStats.pending} belum mengisi`
              : 'Jumlah tenant yang menjawab'
          }
          tone={
            checklistStats.total === 0
              ? 'neutral'
              : checklistStats.pending === 0
                ? 'good'
                : checklistStats.done === 0
                  ? 'bad'
                  : 'warn'
          }
        />
        <KpiCard
          label="Kunjungan naik"
          value={agg.total > 0 ? `${agg.trafficPosPct}%` : '-'}
          icon={<TrendingUp className="h-4 w-4" aria-hidden />}
          tone={pctTone(agg.trafficPosPct)}
          helper="Menyatakan pengunjung meningkat"
        />
        <KpiCard
          label="Penjualan naik"
          value={agg.total > 0 ? `${agg.salesPosPct}%` : '-'}
          icon={<DollarSign className="h-4 w-4" aria-hidden />}
          tone={pctTone(agg.salesPosPct)}
          helper="Omzet meningkat minimal 10%"
        />
      </section>

      {/* Main tabs — short labels on phone */}
      <Tabs value={mainTab} onValueChange={(value) => setMainTab(value as MainTab)} className="gap-4">
      <TabsList
        aria-label="Bagian konten"
        className="grid h-auto! w-full grid-cols-4 gap-1 rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-1"
      >
        {mainTabs.map((t) => {
          const active = mainTab === t.id;
          return (
            <TabsTrigger
              key={t.id}
              value={t.id}
              onClick={() => setMainTab(t.id)}
              className={`ui-focus-ring h-auto flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-center transition-colors sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm ${
                active
                  ? 'bg-[var(--wf-board)] text-[var(--wf-accent)]'
                  : 'text-[var(--wf-ink-muted)] hover:text-[var(--wf-ink)]'
              }`}
            >
              <span className="max-w-full truncate text-[11px] font-semibold leading-tight sm:text-xs">
                <span className="sm:hidden">{t.shortLabel}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </span>
              {typeof t.count === 'number' && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none ${
                    active
                      ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
: 'bg-[var(--wf-rule-strong)] text-[var(--wf-ink)]'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {/* Tab: Bagikan */}
      <TabsContent value="bagikan" className="mt-0">
      <section
        aria-labelledby="share-heading"
        className="ui-dashboard-surface overflow-hidden"
      >
        <div className="bg-[var(--wf-board-2)] flex flex-col gap-3 border-b border-[var(--wf-rule)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
              <Share2 className="h-3.5 w-3.5" aria-hidden />
            </span>
            <div>
              <h2
                id="share-heading"
                className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]"
              >
                Bagikan formulir survei
              </h2>
              <p className="text-[11px] text-[var(--wf-ink-muted)]">
                {selectedEvent
                  ? `Tautan dan kode QR formulir: ${selectedEvent.acara}`
                  : 'Salin tautan atau tampilkan QR, lalu kirim kepada tenant yang belum mengisi'}
              </p>
            </div>
          </div>
          {filter.eventId === 'all' && (
            <div className="relative min-w-[160px] sm:max-w-[220px] sm:flex-1">
              <Search
                className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wf-ink-muted)]"
                aria-hidden
              />
              <Input
                type="search"
                value={shareSearch}
                onChange={(e) => setShareSearch(e.target.value)}
                placeholder="Cari nama event…"
                className="ui-focus-ring h-auto w-full rounded-lg border border-[var(--wf-rule-control)] bg-[var(--wf-board)] py-1.5 pl-7 pr-2 text-xs text-[var(--wf-ink)]"
                aria-label="Cari event untuk dibagikan"
              />
            </div>
          )}
        </div>

        {shareList.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[var(--wf-ink-muted)]">
            Tidak ada event ongoing/past untuk dibagikan
            {shareSearch ? ' / cocok pencarian' : ''}.
          </p>
        ) : (
          <div
            className={
              filter.eventId === 'all'
                ? 'max-h-[min(36rem,70vh)] overflow-y-auto overscroll-contain'
                : undefined
            }
          >
            {shareList.map((ev) => (
              <EventShareRow
                key={ev.id}
                event={ev}
                responseCount={responseCountByEvent.get(ev.id) || 0}
                defaultOpen={filter.eventId === ev.id || shareList.length === 1}
              />
            ))}
          </div>
        )}
      </section>
      </TabsContent>

      {/* Tab: Checklist */}
      <TabsContent value="checklist" className="mt-0">
      <section
        aria-label="Daftar periksa tenant"
        className="ui-dashboard-surface overflow-hidden"
      >
        <div className="bg-[var(--wf-board-2)] flex flex-col gap-3 border-b border-[var(--wf-rule)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
              <Store className="h-3.5 w-3.5" aria-hidden />
            </span>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]">
                Daftar periksa tenant
              </h2>
              <p className="text-[11px] text-[var(--wf-ink-muted)]">
                {filter.eventId === 'all'
                  ? 'Daftar tenant yang telah atau belum mengisi. Pilih satu event pada filter agar angkanya lebih akurat.'
                  : `Status pengisian untuk: ${eventLabel}`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['pending', 'done', 'all'] as const).map((tab) => {
              const count =
                tab === 'pending'
                  ? checklistStats.pending
                  : tab === 'done'
                    ? checklistStats.done
                    : checklistStats.total;
              const active = rosterTab === tab;
              return (
                <Button
                  key={tab}
                  type="button"
                  variant="ghost"
                  onClick={() => setRosterTab(tab)}
                  className={`ui-focus-ring h-auto rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--wf-accent)] text-[var(--wf-accent-ink)]'
                      : 'border border-[var(--wf-rule)] bg-[var(--wf-board)] text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]'
                  }`}
                >
                  {tab === 'pending' ? 'Belum isi' : tab === 'done' ? 'Sudah isi' : 'Semua'}
                  <span className={`ml-1 tabular-nums ${active ? 'text-[var(--wf-accent-ink)]/80' : 'text-[var(--wf-ink-muted)]'}`}>
                    {count}
                  </span>
                </Button>
              );
            })}
            <div className="relative min-w-[140px] flex-1 sm:max-w-[200px]">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wf-ink-muted)]" aria-hidden />
              <Input
                type="search"
                value={rosterQ}
                onChange={(e) => setRosterQ(e.target.value)}
                placeholder="Cari tenant…"
                className="ui-focus-ring h-auto w-full rounded-lg border border-[var(--wf-rule-control)] bg-[var(--wf-board)] py-1.5 pl-7 pr-2 text-xs text-[var(--wf-ink)]"
              />
            </div>
          </div>
        </div>

        {rosterLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--wf-ink-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--wf-accent)]" aria-hidden />
            Memuat daftar tenant…
          </div>
        ) : rosterError && roster.length === 0 ? (
          <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center text-xs text-[var(--wf-ink-muted)]">
            <p>{rosterError}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRosterReloadKey((k) => k + 1)}
              className="min-h-11 sm:min-h-0"
            >
              Coba lagi
            </Button>
          </div>
        ) : checklistView.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[var(--wf-ink-muted)]">
            Tidak ada tenant di tab ini{rosterQ ? ' / hasil pencarian' : ''}.
          </p>
        ) : (
          <ul className="max-h-[min(36rem,70dvh)] divide-y divide-[var(--wf-rule)] overflow-y-auto overscroll-contain">
            {checklistView.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--wf-board-2)] sm:gap-3 sm:px-4"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    t.filled
                      ? 'bg-[var(--wf-live)]/10 text-[var(--wf-live)]'
                      : 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)]'
                  }`}
                  title={t.filled ? 'Sudah isi' : 'Belum isi'}
                  aria-label={t.filled ? 'Sudah isi' : 'Belum isi'}
                >
                  {t.filled ? (
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <CircleDashed className="h-3.5 w-3.5" aria-hidden />
                  )}
                </span>
                {t.logo ? (
                  <img
                    src={t.logo}
                    alt=""
                    className="h-9 w-9 shrink-0 rounded-lg border border-[var(--wf-rule)] object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--wf-rule)] bg-[var(--wf-board-2)] text-[10px] font-bold text-[var(--wf-ink-muted)]">
                    {(t.name || '?').charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--wf-ink)]">
                    {t.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--wf-ink-muted)]">
                    {[t.floor, t.lot].filter(Boolean).join(' · ') || '-'}
                    {t.category ? ` · ${t.category}` : ''}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    t.filled
                      ? 'bg-[var(--wf-live)]/10 text-[var(--wf-live)]'
                      : 'bg-[var(--wf-action)]/10 text-[var(--wf-action)]'
                  }`}
                >
                  {t.filled ? 'Sudah' : 'Belum'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </TabsContent>

      {/* Tab: Ringkasan (charts) */}
      <TabsContent value="ringkasan" className="mt-0">
        {agg.total === 0 ? (
          <div className="ui-empty-panel px-6 py-14">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--wf-board-2)]">
              <Inbox className="h-6 w-6 text-[var(--wf-ink-muted)]" aria-hidden />
            </div>
            <p className="mt-3 text-sm font-semibold text-[var(--wf-ink)]">
              Belum ada data sesuai filter
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-[var(--wf-ink-muted)]">
              Tidak ada data yang sesuai filter. Longgarkan filter, buka Bagikan untuk mengirim
              formulir, atau Checklist untuk memeriksa partisipasi.
            </p>
            {filterDirty && (
              <Button
                type="button"
                variant="outline"
                onClick={resetFilter}
                className="ui-focus-ring mt-4 h-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-3 py-1.5 text-xs font-semibold text-[var(--wf-ink)] transition-colors hover:bg-[var(--wf-board-2)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Reset filter
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <section aria-label="Sebaran" className="grid gap-3 lg:grid-cols-2">
              <DistBars
                title="Kunjungan"
                icon={<TrendingUp className="h-3.5 w-3.5" aria-hidden />}
                dist={agg.trafficDist}
                total={agg.total}
                colorMap={TRAFFIC_COLORS}
                hint="Hijau: pengunjung meningkat. Merah: menurun."
              />
              <DistBars
                title="Penjualan"
                icon={<DollarSign className="h-3.5 w-3.5" aria-hidden />}
                dist={agg.salesDist}
                total={agg.total}
                colorMap={SALES_COLORS}
                hint="Dihitung positif jika omzet meningkat minimal 10%"
              />
              <DistBars
                title="Kategori"
                icon={<Tag className="h-3.5 w-3.5" aria-hidden />}
                dist={agg.kategoriDist}
                total={agg.total}
                hint="Jenis tenant yang paling banyak mengisi"
              />
              <DistBars
                title="Zona"
                icon={<MapPin className="h-3.5 w-3.5" aria-hidden />}
                dist={agg.zonaDist}
                total={agg.total}
                hint="Lantai atau area lokasi tenant"
              />
            </section>

            <section className="grid gap-3 lg:grid-cols-2">
              <div className="ui-dashboard-surface overflow-hidden">
                <div className="bg-[var(--wf-board-2)] border-b border-[var(--wf-rule)] px-4 py-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]">
                    Tenant teratas
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[var(--wf-ink-muted)]">
                    Diurut berdasarkan frekuensi laporan kenaikan pengunjung atau omzet, bukan nilai omzet tertinggi
                  </p>
                </div>
                <div className="divide-y divide-[var(--wf-rule)]">
                  {agg.topGerai.map((g, i) => (
                    <div
                      key={g.nama_gerai}
                      className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--wf-board-2)]"
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                          i === 0
                            ? 'bg-[var(--wf-accent)] text-[var(--wf-accent-ink)]'
                            : i < 3
                              ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                              : 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)]'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[var(--wf-ink)]">
                          {g.nama_gerai}
                        </p>
                        <p className="text-[11px] text-[var(--wf-ink-muted)]">{g.count} respons</p>
                      </div>
                        <div className="shrink-0 text-right text-[11px] text-[var(--wf-ink-muted)]">
                        <p>
                          Kunjungan naik {g.trafficPos} · Omzet naik {g.salesPos}
                        </p>
                        <p className="font-bold text-[var(--wf-accent)]">
                          skor {g.score}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="ui-dashboard-surface overflow-hidden">
                <div className="bg-[var(--wf-board-2)] border-b border-[var(--wf-rule)] px-4 py-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]">
                    Kategori dan penjualan
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[var(--wf-ink-muted)]">
                    Jenis tenant yang paling sering melaporkan kenaikan omzet, beserta besarannya
                  </p>
                </div>
                <div className="max-h-80 overflow-auto">
                  <Table tableLabel="Kategori dan penjualan" className="w-full min-w-[320px] text-left text-xs">
                    <TableHeader className="sticky top-0 z-10">
<TableRow className="bg-[var(--wf-board-2)] border-b border-[var(--wf-rule)] text-[10px] uppercase tracking-wide text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]">
                        <TableHead scope="col" className="h-auto px-4 py-2 font-semibold text-[var(--wf-ink-muted)]">
                          Kategori
                        </TableHead>
                        <TableHead scope="col" className="h-auto px-2 py-2 font-semibold text-[var(--wf-ink-muted)]">
                          Penjualan
                        </TableHead>
                        <TableHead scope="col" className="h-auto px-4 py-2 text-right font-semibold text-[var(--wf-ink-muted)]">
                          N
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {agg.crossTab.slice(0, 15).map((c, idx) => (
                        <TableRow
                          key={`${c.kategori}-${c.sales}`}
                          className={`border-b border-[var(--wf-rule)] ${
                            idx % 2 === 1 ? 'bg-[var(--wf-board-2)]' : ''
                          } hover:bg-[var(--wf-accent-soft)]`}
                        >
                          <TableCell className="max-w-[140px] truncate px-4 py-2 text-[var(--wf-ink)]">
                            {c.kategori}
                          </TableCell>
                          <TableCell className="px-2 py-2 text-[var(--wf-ink-muted)]">{c.sales}</TableCell>
                          <TableCell className="px-4 py-2 text-right font-semibold tabular-nums text-[var(--wf-ink)]">
                            {c.count}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </section>

            <TenantSurveyTrendChart eventFilter={trendEventId} publicMode={publicMode} />
          </div>
        )}
      </TabsContent>

      {/* Tab: Detail (feedback + table) */}
      <TabsContent value="detail" className="mt-0">
        <div className="space-y-4">
          <section className="ui-dashboard-surface overflow-hidden" aria-labelledby="feedback-heading">
            <div className="bg-[var(--wf-board-2)] flex flex-col gap-2.5 border-b border-[var(--wf-rule)] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]">
                  <MessageSquareText className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div>
                  <h3
                    id="feedback-heading"
                    className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]"
                  >
                    Umpan balik tenant
                    <span className="ml-1.5 font-semibold normal-case tracking-normal text-[var(--wf-ink-muted)]">
                      ({feedbackFiltered.length})
                    </span>
                  </h3>
                  <p className="text-[11px] text-[var(--wf-ink-muted)]">
                    Komentar dari tenant. Perhatikan keluhan atau saran yang sering muncul.
                  </p>
                </div>
              </div>
              <div className="relative max-w-xs flex-1">
                <Label htmlFor="feedback-search" className="sr-only">
                  Cari umpan balik atau tenant
                </Label>
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wf-ink-muted)]"
                  aria-hidden
                />
                <Input
                  id="feedback-search"
                  type="search"
                  value={feedbackQ}
                  onChange={(e) => setFeedbackQ(e.target.value)}
                  placeholder="Cari umpan balik atau tenant…"
                  className={`${FIELD} h-auto py-1.5 pl-8 pr-3`}
                />
              </div>
            </div>
            <div className="max-h-[min(40rem,70dvh)] overflow-y-auto overscroll-contain p-2.5 sm:p-4">
              {feedbackFiltered.length === 0 ? (
                <Empty className="rounded-[var(--wf-radius-board)] border border-dashed border-[var(--wf-rule)] px-4 py-8">
                  <EmptyMedia>
                    <MessageSquareText
                      className="h-6 w-6 text-[var(--wf-ink-muted)]"
                      aria-hidden
                    />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle className="text-xs font-medium text-[var(--wf-ink-muted)]">Tidak ada umpan balik teks</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="grid gap-2.5 sm:gap-3">
                  {feedbackFiltered.slice(0, 100).map((f) => (
                    <li
                      key={f.id}
                      className="px-3 py-2.5 sm:px-3.5 sm:py-3"
                    >
                      <div className="mb-1.5 flex flex-col gap-0.5 text-[10px] text-[var(--wf-ink-muted)] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5">
                        <span className="font-semibold text-[var(--wf-accent)]">
                          {f.gerai}
                        </span>
                        <span className="hidden sm:inline" aria-hidden>
                          ·
                        </span>
                        <span className="truncate text-[var(--wf-ink-muted)]">
                          {eventMap.get(f.event_id) || f.event_id}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--wf-ink)] sm:text-sm">
                        {f.text}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="ui-dashboard-surface overflow-hidden" aria-labelledby="detail-heading">
            <div className="bg-[var(--wf-board-2)] border-b border-[var(--wf-rule)] px-4 py-2.5">
              <h3
                id="detail-heading"
                className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink)]"
              >
                Detail Respons
                <span className="ml-1.5 font-semibold normal-case tracking-normal text-[var(--wf-ink-muted)]">
                  ({agg.rows.length})
                </span>
              </h3>
            </div>
            {/* Mobile cards + desktop table */}
            <div className="divide-y divide-[var(--wf-rule)] sm:hidden">
              {agg.rows.slice(0, 100).map((s: TenantEventSurvey) => (
                <article key={s.id} className="space-y-1.5 px-3 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm font-semibold text-[var(--wf-ink)] [overflow-wrap:anywhere]">
                      {s.namaGerai || s.tenantName || '-'}
                    </p>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="text-[11px] text-[var(--wf-ink-muted)] [overflow-wrap:anywhere]">
                    {eventMap.get(s.eventId) || s.eventId}
                  </p>
                  <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                    <div>
                      <dt className="text-[var(--wf-ink-muted)]">Zona</dt>
                      <dd className="font-medium text-[var(--wf-ink)]">{s.lokasiZona || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--wf-ink-muted)]">Kategori</dt>
                      <dd className="font-medium text-[var(--wf-ink)] [overflow-wrap:anywhere]">
                        {s.kategori || '-'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--wf-ink-muted)]">Kunjungan</dt>
                      <dd className="font-medium text-[var(--wf-ink)]">{s.kenaikanTraffic || '-'}</dd>
                    </div>
                    <div>
                      <dt className="text-[var(--wf-ink-muted)]">Penjualan</dt>
                      <dd className="font-medium text-[var(--wf-ink)]">{s.kenaikanSales || '-'}</dd>
                    </div>
                  </dl>
                </article>
              ))}
              {agg.rows.length === 0 && (
                <Empty className="px-3 py-8">
                  <EmptyHeader>
                    <EmptyTitle className="text-xs font-medium text-[var(--wf-ink-muted)]">Tidak ada respons</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              )}
            </div>
            <div className="hidden max-h-[28rem] overflow-auto sm:block">
              <Table tableLabel="Detail respons" className="w-full min-w-[720px] text-left text-xs">
                <TableHeader className="sticky top-0 z-10">
<TableRow className="bg-[var(--wf-board-2)] border-b border-[var(--wf-rule)] text-[10px] uppercase tracking-wide text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]">
                    <TableHead scope="col" className="h-auto px-4 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Tenant
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-2 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Event
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-2 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Zona
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-2 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Kategori
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-2 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Kunjungan
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-2 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Penjualan
                    </TableHead>
                    <TableHead scope="col" className="h-auto px-4 py-2.5 font-semibold text-[var(--wf-ink-muted)]">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agg.rows.slice(0, 100).map((s: TenantEventSurvey, idx) => (
                    <TableRow
                      key={s.id}
                      className={`border-b border-[var(--wf-rule)] transition-colors ${
                        idx % 2 === 1 ? 'bg-[var(--wf-board-2)]' : ''
                      } hover:bg-[var(--wf-accent-soft)]`}
                    >
                      <TableCell className="max-w-[140px] truncate px-4 py-2 font-medium text-[var(--wf-ink)]">
                        {s.namaGerai || s.tenantName || '-'}
                      </TableCell>
                      <TableCell className="max-w-[140px] truncate px-2 py-2 text-[var(--wf-ink-muted)]">
                        {eventMap.get(s.eventId) || s.eventId}
                      </TableCell>
                      <TableCell className="px-2 py-2 text-[var(--wf-ink-muted)]">
                        {s.lokasiZona || '-'}
                      </TableCell>
                      <TableCell className="max-w-[120px] truncate px-2 py-2 text-[var(--wf-ink-muted)]">
                        {s.kategori || '-'}
                      </TableCell>
                      <TableCell className="px-2 py-2 text-[var(--wf-ink-muted)]">
                        {s.kenaikanTraffic || '-'}
                      </TableCell>
                      <TableCell className="px-2 py-2 text-[var(--wf-ink-muted)]">
                        {s.kenaikanSales || '-'}
                      </TableCell>
                      <TableCell className="px-4 py-2">
                        <StatusBadge status={s.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {agg.rows.length > 100 && (
              <p className="border-t border-[var(--wf-rule)] px-4 py-2 text-[11px] text-[var(--wf-ink-muted)]">
                Menampilkan 100 dari {agg.rows.length} baris
              </p>
            )}
          </section>
        </div>
      </TabsContent>
      </Tabs>

      {hasOpenedExportOptions && (
        <Suspense fallback={null}>
          <PdfExportOptionsModal
            isOpen={showExportOptions}
            onClose={() => setShowExportOptions(false)}
            title="Ekspor hasil evaluasi"
            description={`${agg.total} isian · ${agg.uniqueGerai} tenant. Pilih bagian yang ingin diekspor.`}
            sections={SURVEY_SECTION_OPTIONS}
            defaultSelected={['kpi', 'distribution', 'topGerai', 'crossTab', 'feedback']}
            onGenerate={handleExportPdf}
          />
        </Suspense>
      )}
    </Root>
  );
}
