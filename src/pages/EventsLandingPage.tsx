/* Hallmark · genre: community-campaign · macrostructure: Split Studio
 * design-system: DESIGN.md · designed-as-app
 * pre-emit critique: P4 H4 E4 S4 R4 V4
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  Briefcase,
  CalendarDays,
  CalendarPlus,
  Clapperboard,
  Clock,
  Clock3,
  Cpu,
  Download,
  Dumbbell,
  Frame,
  Hammer,
  HeartPulse,
  MapPin,
  Music,
  Package,
  Palette,
  PartyPopper,
  Presentation,
  Radio,
  RefreshCw,
  Repeat,
  Search,
  Shirt,
  Sparkles,
  Store,
  Timer,
  Trophy,
  Users,
  UtensilsCrossed,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { countdownLabel, eventOverlapsWindow, getTodayIsoLocal, getTomorrowIsoLocal, getWeekendWindow, relativeDayLabel } from '../utils/eventDateTime';
import { CATEGORY_COLORS, collapseRecurringSeries, isRecurringEvent, recurringScheduleLabel } from '../utils/eventUtils';
import { resolveEventPoster } from '../utils/eventPoster';
import { EventPosterBanner } from '../components/events/EventPosterBanner';
import { Button } from '../components/shadcn/button';
import { ToggleGroup, ToggleGroupItem } from '../components/shadcn/toggle-group';
import { Input } from '../components/shadcn/input';
import { usePageMeta } from '../utils/pageMeta';
import { EventItem, HolidayItem, PhotoAlbum, EventArea, AnnualTheme } from '../types';
import { renderEventsSchedulePdfResult } from '../utils/eventsSchedulePdf';
import { formatIsoId } from '../utils/exportDateRange';
import type { SchedulePdfSection } from '../components/pdf/buildSchedulePdf';
import type { ExportScopePicker as ExportScopePickerComponent } from '../components/pdf/ExportScopePicker';
// Modal ekspor + pemilih cakupannya memakai ModalWrapper → md-dialog (Material
// Web + Lit). Dimuat malas supaya MD3 tidak ikut initial load halaman PUBLIK ini.
// `lazy()` menghapus tipe generik komponennya, jadi tipenya dipulihkan lewat
// cast agar pemanggil tetap mendapat inferensi `T` penuh.
const PdfExportOptionsModal = lazy(() =>
  import('../components/pdf/PdfExportOptionsModal').then(m => ({ default: m.PdfExportOptionsModal })),
);
const ExportScopePicker = lazy(() =>
  import('../components/pdf/ExportScopePicker').then(m => ({ default: m.ExportScopePicker })),
) as unknown as typeof ExportScopePickerComponent;
import { useExportScope } from '../components/pdf/useExportScope';
import { SCHEDULE_SECTION_OPTIONS } from '../components/pdf/pdfSectionOptions';
import { CategoryBadges } from '../components/ui/CategoryBadges';
import { HighlightEventCard } from './EventsLandingCards';
import { EventsErrorState, EventsRailSection } from './EventsRailSection';
import { EventsCalendarSection, EventsCtaSection } from './EventsPageSections';
import { EventsHeroSection, EventsHeroSupport } from './EventsHeroSection';
import { EventsFilterBar } from './EventsFilterBar';
import { CalendarView } from '../components/views/CalendarView';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { PublicSiteFooter } from '../components/nav/PublicSiteFooter';
import { CalendarSyncDialog } from '../components/events/CalendarSyncDialog';

/** Anchor milik halaman ini; label dan tujuan tidak ditulis ulang di header. */
const EVENTS_SECTION_LINKS = [
  { label: 'Sorotan', href: '#featured' },
  { label: 'Kalender', href: '#calendar' },
] as const;

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
  events: EventItem[];
  holidays: HolidayItem[];
  albums?: PhotoAlbum[];
  areas?: EventArea[];
  /** Tema tahunan untuk preset "Tema" di ekspor PDF. */
  themes?: AnnualTheme[];
  isLoading?: boolean;
  /** Pesan galat fetch jadwal; bila terisi, halaman merender status error + aksi coba lagi. */
  error?: string | null;
  /** Dipanggil tombol "Coba lagi" pada status error (di-wire ke refreshEvents). */
  onRetry?: () => void;
  onDetail: (ev: EventItem) => void;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function sortHighlightCandidates(list: EventItem[]) {
  return [...list].sort((a, b) => {
    const byPriority = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
    if (byPriority !== 0) return byPriority;
    return a.dateStr.localeCompare(b.dateStr);
  });
}

/**
 * Chip text on a `12`-alpha color wash (e.g. amber #f59e0b at 7% over white)
 * fails AA at small sizes (~2:1 for amber-500). Darkening 500→700 tone passes.
 * Map: tosca→dark, pink→700; unknown catColor gets `00` darkened ~45%.
 */
function darkenChipText(hex: string): string {
  const TOSCA = '#00918e';
  const map: Record<string, string> = {
    [TOSCA]: 'var(--brand-tosca-dark)',
    '#e24378': '#a82150',
    '#f59e0b': '#b45309',
  };
  const key = hex.toLowerCase();
  if (map[key]) return map[key];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const dark = (v: number) => Math.max(0, Math.round(v * 0.55));
  return `#${[r, g, b].map(v => dark(v).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Dark-mode counterpart of `darkenChipText`. The darkened tone fixes LIGHT mode
 * because the tint sits over a light card — but on the dark theme that same
 * darkened tone is the failing color (measured: tosca 1.73:1, amber 2.76–2.92:1
 * on their own dark tints). Mirror the `CountdownCell` precedent: keep the hue,
 * flip the lightness.
 *
 * Returned as a custom property rather than a class because the light value is
 * an inline `style`, which outranks utility classes; the `.dark [data-chip-tone]`
 * rule in `utilities.css` performs the override. Light mode is untouched.
 */

function CountdownCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-[color-mix(in_srgb,var(--brand-tosca)_28%,transparent)] bg-[color-mix(in_srgb,var(--brand-tosca)_9%,white)] px-3 py-2.5 text-center dark:border-[color-mix(in_srgb,var(--brand-tosca)_40%,black)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_18%,black)]">
      <p className="font-mono text-xl font-bold tabular-nums text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)] sm:text-2xl">
        {String(value).padStart(2, '0')}
      </p>
      <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">
        {label}
      </p>
    </div>
  );
}

/**
 * Poster per kartu dengan URL unik dalam satu halaman.
 *
 * Hero memakai poster pertamanya; kartu mengikuti urutan render yang
 * sebenarnya. Event yang posternya sudah dipakai hero/kartu sebelumnya
 * dirender tanpa banner (placeholder bertint kategori tetap ada) — kartu dan
 * hitungannya tidak berkurang, hanya fotonya tidak muncul dua kali.
 */
function resolveUniqueCardPosters(
  ordered: EventItem[],
  albums: PhotoAlbum[],
  seedUrls: ReadonlyArray<string | undefined>,
): Map<string, string> {
  const used = new Set<string>();
  for (const url of seedUrls) {
    if (url) used.add(url);
  }
  const posters = new Map<string, string>();
  for (const ev of ordered) {
    const url = resolveEventPoster(ev, albums);
    if (!url || used.has(url)) {
      posters.set(ev.id, '');
      continue;
    }
    used.add(url);
    posters.set(ev.id, url);
  }
  return posters;
}

// ─── Ikon kategori kartu list ───
/** Kunci = nama kategori nyata: `CATEGORY_COLORS` (`utils/eventUtils`) memuat
 *  daftar lengkapnya, dan `detectCategory` (`utils/api/_shared`) adalah satu-satunya
 *  produsen nilai lain. Glif ini dekoratif — kartu utuh sudah satu tombol, jadi
 *  ikon tidak boleh menangkap klik maupun menambah tab stop. */


/** Glif kategori di slot kanan-atas kartu list; kategori tak dikenal jatuh ke `Sparkles`. */


export function EventsLandingPage({
  isDark,
  onToggleDark,
  events,
  holidays,
  albums = [],
  areas = [],
  themes = [],
  isLoading = false,
  error = null,
  onRetry,
  onDetail,
}: Props) {
  usePageMeta({
    title: 'Jadwal event - Metropolitan Mall Bekasi',
    description: 'Jadwal event yang sedang berlangsung dan akan datang di Metropolitan Mall Bekasi.',
  });
  /**
   * Permukaan `/events` hanya menampilkan event yang BELUM selesai: entri
   * berstatus `past` ("Selesai") sengaja dibuang di sini — dari kartu, blok
   * venue, kalender, rekap bulanan, angka "Total event", sampai cakupan ekspor
   * PDF. Status `ongoing` DIPERTAHANKAN: hero bergantung padanya dan badge
   * "Berlangsung" adalah informasi yang benar. Ini keputusan sadar owner —
   * jangan "memperbaikinya" dengan mengembalikan `past` ke daftar.
   */
  const liveEvents = useMemo(() => events.filter(e => e.status !== 'past'), [events]);
  // Rangkaian reguler dirangkum jadi satu entri per seri: kartu jadwal publik
  // tidak membanjir dengan satu kartu per kemunculan. Kalender bulanan tetap
  // memakai daftar yang belum dirangkum (`liveEvents`, atau `filteredEvents`
  // saat filter aktif) supaya tiap tanggal kemunculan tetap tampil.
  const displayEvents = useMemo(() => collapseRecurringSeries(liveEvents), [liveEvents]);
  const ongoing = useMemo(
    () => sortHighlightCandidates(displayEvents.filter(e => e.status === 'ongoing')),
    [displayEvents],
  );
  const upcoming = useMemo(
    () =>
      displayEvents
        .filter(e => e.status === 'upcoming')
        .sort((a, b) => {
          const byPriority = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
          if (byPriority !== 0) return byPriority;
          return a.dateStr.localeCompare(b.dateStr);
        }),
    [displayEvents],
  );

  const highlight = useMemo(() => {
    // Hero diutamakan punya poster supaya banner tidak kosong: cari kandidat
    // ber-poster di seluruh kandidat (ongoing lebih dulu, lalu upcoming) —
    // kalau tidak ada satu pun, jatuh ke urutan prioritas/tanggal biasa.
    const withPoster = [...ongoing, ...upcoming].find(e => resolveEventPoster(e, albums));
    return withPoster ?? ongoing[0] ?? upcoming[0] ?? null;
  }, [ongoing, upcoming, albums]);
  const highlightPromoUrl = useMemo(
    () => resolveEventPoster(highlight, albums),
    [highlight, albums],
  );

  const railRest = useMemo(() => {
    return [...ongoing, ...upcoming].filter(e => e.id !== highlight?.id);
  }, [ongoing, upcoming, highlight]);
  const railEvents = useMemo(() => railRest.slice(0, 6), [railRest]);
  const railOverflow = Math.max(0, railRest.length - 6);
  const railPosters = useMemo(
    () => resolveUniqueCardPosters(railEvents, albums, [highlightPromoUrl]),
    [railEvents, albums, highlightPromoUrl],
  );


  const [isExportOptionsOpen, setIsExportOptionsOpen] = useState(false);
  const [isCalendarSyncOpen, setIsCalendarSyncOpen] = useState(false);

  // ─── Filter URL (?waktu=) — deep-linkable, riset Skedda/Eventbrite pattern ───
  const [searchParams, setSearchParams] = useSearchParams();
  const waktu = searchParams.get('waktu'); // 'hari-ini' | 'besok' | 'akhir-pekan' | null
  // Tautan lama berisi `?kategori=X` sengaja diabaikan: paramnya boleh tetap di
  // URL, tidak menyaring apa pun, dan tidak boleh membuat halaman gagal.

  // ─── Pencarian (?q=) — ketikan lokal, URL diperbarui setelah 300 ms ───
  // Input dikendalikan state lokal supaya tiap huruf tidak menulis riwayat;
  // URL tetap menjadi sumber kebenaran filter (deep-link, tombol kembali).
  const qParam = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(qParam);
  /** Nilai q yang terakhir kita tulis sendiri: hidrasi dari URL tidak boleh
   *  menimpa ketikan yang lebih baru saat URL menyusul. */
  const lastPushedQ = useRef(qParam);

  const filteredEvents = useMemo(() => {
    const todayIso = getTodayIsoLocal();
    const weekend = getWeekendWindow();
    const win = waktu === 'hari-ini'
      ? { start: todayIso, end: todayIso }
      : waktu === 'besok'
        ? { start: getTomorrowIsoLocal(), end: getTomorrowIsoLocal() }
        : waktu === 'akhir-pekan' ? weekend : null;
    const needle = qParam.trim().toLowerCase();
    return liveEvents.filter(ev => {
      if (win && !eventOverlapsWindow(ev.dateStr, ev.dateEnd, win.start, win.end)) return false;
      if (needle) {
        // Substring tanpa beda huruf besar/kecil atas nama, lokasi, keterangan.
        const haystack = [ev.acara, ev.lokasi, ev.keterangan];
        if (!haystack.some(field => (field || '').toLowerCase().includes(needle))) return false;
      }
      return true;
    }).sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  }, [liveEvents, waktu, qParam]);
  // Filter menjaga semantik tanggal (seri reguler cocok bila salah satu
  // kemunculannya masuk window), lalu dirangkum untuk tampilan.
  const displayFilteredEvents = useMemo(
    () => collapseRecurringSeries(filteredEvents),
    [filteredEvents],
  );

  /**
   * Venue untuk bagian Sorotan: area utama = area (urut `sortOrder`) pertama
   * yang punya event, sisanya masuk "Lokasi Lainnya di Metmal" bersama event
   * tanpa area. `displayFilteredEvents` sudah dirangkum per seri, jadi satu
   * rangkaian tidak pernah muncul dua kali walau anggotanya beda area.
   */
  const venueSections = useMemo(() => {
    const areaById = new Map(areas.map(a => [a.id, a]));
    const byArea = new Map<string, EventItem[]>();
    const unmapped: EventItem[] = [];
    for (const ev of displayFilteredEvents) {
      const area = ev.areaId ? areaById.get(ev.areaId) : undefined;
      if (!area) {
        unmapped.push(ev);
        continue;
      }
      const bucket = byArea.get(area.id);
      if (bucket) bucket.push(ev);
      else byArea.set(area.id, [ev]);
    }
    const ordered = [...areas]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id'))
      .flatMap(area => {
        const events = byArea.get(area.id);
        return events && events.length > 0 ? [{ area, events }] : [];
      });
    const primary = ordered[0] ?? null;
    /**
     * Grup non-primer diurutkan menurut acara TERDEKAT, bukan `sortOrder`.
     * Bentuk pemisahan tetap "section per lokasi" (keputusan owner D2 di
     * `docs/prd/features/update-fitur-lokasi-event.md`), tetapi urutan
     * `sortOrder` membuat acara 5 Desember jatuh di grup ke-4 setelah grup
     * berisi 6/12/13 Desember — pengunjung harus memindai enam grup untuk
     * menemukan acara terdekat. Area Utama tetap di depan sebagai sorotan.
     */
    const otherGroups = [
      ...ordered.slice(1).map(group => ({ key: group.area.id, name: group.area.name, events: group.events })),
      ...(unmapped.length > 0
        // Label publik, bukan istilah kerja internal: "Area belum ditentukan"
        // adalah nama bucket sistem yang tidak boleh tampil ke pengunjung.
        ? [{ key: '__unmapped', name: 'Lokasi menyusul', events: unmapped }]
        : []),
    ].sort((a, b) => {
      // Tanggal acara terdekat per grup; `events` selalu tidak kosong di sini
      // (grup hanya dibuat untuk area/bucket yang punya acara).
      const first = (events: EventItem[]) =>
        events.reduce((min, ev) => (ev.dateStr < min ? ev.dateStr : min), events[0]?.dateStr ?? '');
      return first(a.events).localeCompare(first(b.events));
    });
    const others = otherGroups.flatMap(group => group.events);
    return { primary, otherGroups, others };
  }, [displayFilteredEvents, areas]);

  const { primary: primaryVenue, others, otherGroups: otherVenueGroups } = venueSections;

  // Urutan render nyata blok venue: Area Utama dulu, lalu grup "Lokasi
  // Lainnya". Deduplikasi poster mengikuti urutan itu, dengan poster hero
  // sebagai pemilik pertama URL-nya.
  const venueCardEvents = useMemo(
    () => [...(primaryVenue?.events ?? []), ...otherVenueGroups.flatMap(group => group.events)],
    [primaryVenue, otherVenueGroups],
  );
  const venuePosters = useMemo(
    () => resolveUniqueCardPosters(venueCardEvents, albums, [highlightPromoUrl]),
    [venueCardEvents, albums, highlightPromoUrl],
  );

  // Filter aktif hanya bila preset waktu atau kata kunci pencarian terisi.
  const isFilterActive = Boolean(waktu || qParam.trim());

  // Cakupan ekspor: periode (hari/minggu/bulan/tahun/tema/kustom) lalu pilih
  // per event.
  //
  // Dua hal yang sengaja dibuat sama dengan tampilan halaman:
  //  1. Filter halaman (`?waktu=` / `?q=`) ikut menyaring ekspor, jadi
  //     angka di dialog cocok dengan "N acara ditemukan" di badan halaman.
  //     Dashboard sudah berperilaku begitu (mengekspor `visibleEvents`).
  //     `allItems` dikirim hanya saat filter halaman benar-benar aktif: itulah
  //     satu-satunya keadaan ketika "melepas filter" punya arti. Tanpa filter,
  //     daftar tersaring sama dengan daftar penuh, jadi sakelarnya hanya akan
  //     jadi kontrol tanpa efek. Tanpa itu pula, memfilter halaman "Hari ini"
  //     membuat rekap satu tema penuh mustahil karena keduanya bertumpuk
  //     sebagai irisan.
  //  2. Event tidak punya kolom tema di database, jadi preset Tema memakai
  //     rentang tanggal tema — cara yang sama dipakai `/gallery` untuk
  //     memasangkan album ke tema.
  //
  // Keduanya dibaca dari set `liveEvents`/`filteredEvents` yang sama dengan
  // tampilan, jadi brosur tidak pernah memuat acara yang sudah lewat.
  const exportScope = useExportScope<EventItem>({
    items: filteredEvents,
    allItems: isFilterActive ? liveEvents : undefined,
    getId: (event) => event.id,
    getRange: (event) => ({ start: event.dateStr, end: event.dateEnd }),
    themes,
  });

  const handleDownloadSchedulePdf = async (sections: string[]) => {
    if (exportScope.selected.length === 0) return;
    return renderEventsSchedulePdfResult(exportScope.selected, { sections: sections as SchedulePdfSection[] });
  };

  const setParam = (key: 'waktu' | 'q', value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const resetFilter = () => setSearchParams(new URLSearchParams(), { replace: true });

  // Hidrasi dari URL untuk `?q=`: hanya bila nilainya datang dari luar
  // (deep-link, "Reset filter", tombol kembali), bukan gema tulisan kita.
  useEffect(() => {
    if (qParam === lastPushedQ.current) return;
    lastPushedQ.current = qParam;
    setSearchInput(qParam);
  }, [qParam]);

  // Ketikan → URL setelah 300 ms; `replace` supaya riwayat tidak berisi satu
  // entri per huruf. String kosong menghapus parameter.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQ = searchInput.trim();
      // Functional updater memakai searchParams TERBARU: klik filter waktu
      // dalam jendela 300 ms tidak boleh dihapus oleh debounce lama.
      setSearchParams(prev => {
        if (nextQ === (prev.get('q') ?? '')) return prev;
        const next = new URLSearchParams(prev);
        if (nextQ) next.set('q', nextQ);
        else next.delete('q');
        return next;
      }, { replace: true });
      lastPushedQ.current = nextQ;
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, setSearchParams]);

  const clearSearch = () => {
    setSearchInput('');
    lastPushedQ.current = '';
    setParam('q', null);
  };

  return (
    <div className="public-page events-landing min-h-screen overflow-x-clip bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      <a
        href="#calendar"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke kalender
      </a>

      <PublicSiteHeader
        isDark={isDark}
        onToggleDark={onToggleDark}
        sectionLinks={EVENTS_SECTION_LINKS}
      />

      <main id="konten-utama" tabIndex={-1} className="events-page outline-none">
        <EventsHeroSection
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          displayEvents={displayEvents}
          ongoing={ongoing}
          upcoming={upcoming}
          liveEventCount={liveEvents.length}
          highlight={highlight}
          highlightPromoUrl={highlightPromoUrl}
          onDetail={onDetail}
          onOpenCalendarSync={() => setIsCalendarSyncOpen(true)}
          onOpenExport={() => setIsExportOptionsOpen(true)}
        />

        <EventsFilterBar
          waktu={waktu}
          onWaktuChange={(value) => setParam('waktu', value && value !== 'aktif' ? value : null)}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          onClearSearch={clearSearch}
        />

        <EventsRailSection
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          isFilterActive={isFilterActive}
          qParam={qParam}
          displayFilteredEvents={displayFilteredEvents}
          primaryVenue={primaryVenue}
          others={others}
          otherVenueGroups={otherVenueGroups}
          venuePosters={venuePosters}
          railEvents={railEvents}
          railRest={railRest}
          railOverflow={railOverflow}
          railPosters={railPosters}
          onDetail={onDetail}
          resetFilter={resetFilter}
        />

        {/* Mobile (<lg): statistik + aksi halaman dipindah ke sini supaya
            layar pertama menampilkan acara, bukan angka dan tombol. Di `lg`
            ke atas blok yang sama dirender di dalam hero (kolom kiri, baris
            kedua) — satu salinan selalu `display:none`. */}
        <div className="px-4 pb-10 sm:px-6 lg:hidden">
          <div className="mx-auto max-w-7xl">
            <EventsHeroSupport
              isLoading={isLoading}
              error={error}
              displayEvents={displayEvents}
              ongoing={ongoing}
              upcoming={upcoming}
              liveEventCount={liveEvents.length}
              onOpenCalendarSync={() => setIsCalendarSyncOpen(true)}
              onOpenExport={() => setIsExportOptionsOpen(true)}
              afterList
            />
          </div>
        </div>

        <EventsCalendarSection
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          filteredEvents={filteredEvents}
          areas={areas}
          holidays={holidays}
          onDetail={onDetail}
        />

        <EventsCtaSection />
      </main>

        <PublicSiteFooter />

      <CalendarSyncDialog
        isOpen={isCalendarSyncOpen}
        onClose={() => setIsCalendarSyncOpen(false)}
        events={liveEvents}
      />

      {isExportOptionsOpen && (
        <Suspense fallback={null}>
          <PdfExportOptionsModal
            isOpen={isExportOptionsOpen}
            onClose={() => setIsExportOptionsOpen(false)}
            title="Unduh jadwal event"
            description={
              isFilterActive
                ? exportScope.ignorePageFilter
                  ? `${exportScope.selected.length} dari ${liveEvents.length} event akan disertakan. Filter halaman diabaikan, jadi seluruh acara ditawarkan.`
                  : `${exportScope.selected.length} dari ${filteredEvents.length} event akan disertakan. Filter halaman aktif, jadi hanya acara yang tampil di daftar.`
                : `${exportScope.selected.length} dari ${liveEvents.length} event akan disertakan. Atur periode dan event, lalu pilih bagian dokumen.`
            }
            sections={SCHEDULE_SECTION_OPTIONS}
            defaultSelected={['summary', 'table']}
            requiredSections={['table']}
            onGenerate={handleDownloadSchedulePdf}
            canGenerate={exportScope.selected.length > 0}
          >
            <ExportScopePicker
              scope={exportScope}
              getId={(event) => event.id}
              primary={(event) => event.acara || '(tanpa nama)'}
              secondary={(event) => [formatIsoId(event.dateStr), event.lokasi, event.eo].filter(Boolean).join(' · ')}
              itemNoun="event"
              searchPlaceholder="Cari acara, lokasi, penyelenggara…"
            />
          </PdfExportOptionsModal>
        </Suspense>
      )}
    </div>
  );
}
