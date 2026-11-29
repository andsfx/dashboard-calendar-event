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
import { CalendarView } from '../components/views/CalendarView';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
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

/** Jam mulai event ("10:00 - 21:00" / "13.00 WIB") → "10:00"; null bila tak terbaca. */
function parseStartTime(jam: string | undefined): string | null {
  const match = /(\d{1,2})[.:](\d{2})/.exec(jam ?? '');
  if (!match) return null;
  const [, h, m] = match;
  return `${String(Number(h)).padStart(2, '0')}:${m}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;

/**
 * `2026-11-20` → `20 Nov 2026`; string kosong bila bukan tanggal ISO.
 *
 * Chip kartu harus muat satu baris tanpa terlipat, jadi tanggal panjang
 * ("20 November 2026") diganti bentuk pendek. Sumbernya `dateStr` (bukan
 * `tanggal`) supaya formatnya tidak bergantung pada string tersimpan.
 */
function shortDateLabel(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return '';
  const [, year, monthNumber, day] = match;
  const monthName = SHORT_MONTHS[Number(monthNumber) - 1];
  if (!year || !monthName || !day) return '';
  return `${Number(day)} ${monthName} ${year}`;
}

/**
 * Satu bahasa chip untuk seluruh baris: ukuran teks, radius, padding, dan
 * ketebalan identik. Warna tetap berbeda per peran — tint kategori untuk chip
 * tipe/tanggal, tint status (amber) untuk hitung mundur.
 */
const CARD_CHIP =
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-[0.08em]';

function getCountdown(targetDate: string, now: number, jam?: string) {
  // Target memakai jam mulai event bila terbaca; hitung mundur bersel "Detik"
  // akan salah bila patokannya tengah malam.
  const start = parseStartTime(jam) ?? '00:00';
  const target = new Date(`${targetDate}T${start}:00`).getTime();
  const diff = Math.max(0, target - now);
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;
  const minuteMs = 60 * 1000;
  return {
    days: Math.floor(diff / dayMs),
    hours: Math.floor((diff % dayMs) / hourMs),
    minutes: Math.floor((diff % hourMs) / minuteMs),
    seconds: Math.floor((diff % minuteMs) / 1000),
  };
}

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
function lightenChipText(hex: string): string {
  const TOSCA = '#00918e';
  const map: Record<string, string> = {
    [TOSCA]: 'var(--brand-tosca-soft)',
    '#e24378': 'var(--brand-secondary-300)',
    '#f59e0b': '#fcd34d',
  };
  const key = hex.toLowerCase();
  if (map[key]) return map[key];
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lift = (v: number) => Math.min(255, Math.round(v + (255 - v) * 0.55));
  return `#${[r, g, b].map(v => lift(v).toString(16).padStart(2, '0')).join('')}`;
}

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
const CATEGORY_GLYPHS: Record<string, LucideIcon> = {
  Bazaar: Store,
  Festival: PartyPopper,
  Workshop: Hammer,
  Kompetisi: Trophy,
  Fashion: Shirt,
  Seminar: Presentation,
  Pameran: Frame,
  Konser: Music,
  Sosial: Users,
  Seni: Palette,
  Hiburan: Clapperboard,
  Karir: Briefcase,
  Produk: Package,
  Anak: Baby,
  Kuliner: UtensilsCrossed,
  Olahraga: Dumbbell,
  Teknologi: Cpu,
  Kesehatan: HeartPulse,
  Umum: Sparkles,
};

/** Glif kategori di slot kanan-atas kartu list; kategori tak dikenal jatuh ke `Sparkles`. */
function CategoryGlyph({ category }: { category: string }) {
  const Icon = CATEGORY_GLYPHS[category] ?? Sparkles;
  return (
    <span className="inline-flex shrink-0 items-center text-[var(--wf-ink-muted)]" data-category-glyph="">
      <Icon className="size-[18px]" aria-hidden="true" />
    </span>
  );
}

function HighlightEventCard({
  event,
  promoImageUrl,
  onDetail,
}: {
  event: EventItem;
  promoImageUrl: string;
  onDetail: (ev: EventItem) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(t);

  const cat = (event.categories?.length ? event.categories[0] : event.category) || 'Umum';
  const catColor = CATEGORY_COLORS[cat] ?? CATEGORY_COLORS.Umum ?? '#00918e';
  const countdown = getCountdown(event.dateStr, now, event.jam);

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-[var(--radius-campaign-card)] border border-[var(--border-subtle)] bg-[var(--wf-board)] shadow-[var(--shadow-card-soft)]">
      {promoImageUrl && (
        <div className="relative">
          <EventPosterBanner
            src={promoImageUrl}
            alt={event.acara}
            eager
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 to-transparent"
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-bold uppercase tracking-[0.08em]"
            data-chip-tone=""
            style={
              {
                /* chip text sits on a ~7% tint of catColor over white; the bright 500 tone
                   fails AA there (tosca 3.54:1, amber 2.03:1), so always use the darkened tone.
                   darkenChipText(): tosca 8.01:1, amber 4.75:1 on the same tint.
                   On the dark theme that same darkened tone fails (tosca 1.73:1), so
                   `--chip-tone-dark` carries the lifted tone; `utilities.css` swaps it in
                   because this inline color outranks any `dark:` utility class. */
                color: darkenChipText(catColor),
                '--chip-tone-dark': lightenChipText(catColor),
                borderColor: `${catColor}40`,
                backgroundColor: `${catColor}12`,
              } as React.CSSProperties
            }
          >
            {isLive && (
              <span className="relative flex h-2 w-2 items-center justify-center">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 motion-reduce:hidden"
                  style={{ backgroundColor: catColor }}
                  aria-hidden="true"
                />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }} />
              </span>
            )}
            {isLive ? 'Berlangsung' : 'Mendatang'}
          </span>
          <CategoryBadges categories={event.categories} maxVisible={2} />
        </div>

        <h2 className="font-display mt-4 text-2xl font-bold leading-[1.15] tracking-tight text-[var(--wf-ink)] sm:text-3xl">
          {event.acara}
        </h2>

        <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold text-[var(--wf-ink-muted)]">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3.5 py-2">
            {isRecurring ? (
              <Repeat className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
            ) : (
              <CalendarDays className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
            )}
            {isRecurring ? recurringScheduleLabel(event) : event.tanggal}
          </span>
          {event.jam && (
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3.5 py-2">
              <Clock className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
              {event.jam}
            </span>
          )}
          {event.lokasi && (
            <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3.5 py-2">
              <MapPin className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
              <span className="line-clamp-1">{event.lokasi}</span>
            </span>
          )}
        </div>

        {event.keterangan && (
          <p className="mt-4 line-clamp-2 text-sm leading-7 text-[var(--wf-ink-muted)] sm:text-base sm:leading-8">
            {event.keterangan}
          </p>
        )}
      </div>

      <div className="border-t border-black/5 bg-[var(--wf-board)] p-6 sm:p-8">
        {/* Status dan tombol sengaja ditumpuk, bukan sebaris: keduanya
            `inline-flex` dan tanpa pembungkus mereka mengalir satu baris
            dengan jarak 0px — teks "Sedang berlangsung" menempel persis di
            tepi tombol (terukur gap 0px di 768–1440px). `items-start` menjaga
            tombol tetap selebar kontennya, tidak melar penuh. */}
        <div className="flex flex-col items-start gap-4">
          {!isLive && !isRecurring && (
            <>
              <p
                className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--wf-ink-muted)]"
                data-chip-tone=""
                style={
                  {
                    color: darkenChipText(catColor),
                    '--chip-tone-dark': lightenChipText(catColor),
                  } as React.CSSProperties
                }
              >
                Hitung mundur acara
              </p>
              <div
                role="group"
                aria-label={`Hitung mundur menuju ${event.acara}, ${event.tanggal}`}
                className="grid w-full max-w-sm grid-cols-4 gap-2"
              >
                <CountdownCell label="Hari" value={countdown.days} />
                <CountdownCell label="Jam" value={countdown.hours} />
                <CountdownCell label="Menit" value={countdown.minutes} />
                <CountdownCell label="Detik" value={countdown.seconds} />
              </div>
            </>
          )}
          {isLive && (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--wf-ink)]">
              <Zap className="h-4 w-4 animate-pulse motion-reduce:animate-none text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Sedang berlangsung
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => onDetail(event)}
            className="group inline-flex items-center gap-2 rounded-full bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! ui-focus-ring h-auto border-0 rounded-full! font-bold! active:translate-y-0!"
          >
            Lihat detail event
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function EventRailCard({
  event,
  posterUrl,
  onDetail,
}: {
  event: EventItem;
  /** URL poster yang sudah dideduplikasi halaman (kosong = tampilkan placeholder). */
  posterUrl: string;
  onDetail: (ev: EventItem) => void;
}) {
  const cat = (event.categories?.length ? event.categories[0] : event.category) || 'Umum';
  const color = CATEGORY_COLORS[cat] ?? CATEGORY_COLORS.Umum ?? '#00918e';
  const isLive = event.status === 'ongoing';
  const isRecurring = isRecurringEvent(event);
  const relLabel = !isRecurring && event.status === 'upcoming' ? relativeDayLabel(event.dateStr) : null;
  const cdLabel = !isRecurring && event.status === 'upcoming' && !relLabel ? countdownLabel(event.dateStr, event.jam) : null;
  const shortDate = shortDateLabel(event.dateStr);
  const dateChipLabel = relLabel ?? (shortDate || event.tanggal);
  const MediaGlyph = CATEGORY_GLYPHS[cat] ?? Sparkles;

  /**
   * Akar kartu sengaja `<div>`, bukan `<Button>`: `button` hanya menerima
   * phrasing content, jadi heading di dalamnya tidak sah dan tidak terbaca
   * sebagai heading. Satu kontrol tetap ada di dalam `h4` dengan overlay
   * `after:inset-0` (area klik selebar kartu). Tombol tidak diberi
   * `position: relative` supaya pseudo-elemennya memakai kartu sebagai
   * containing block — itu sumber area klik selebar kartu.
   */
  return (
    <div
      data-reveal-item
      className="group relative flex min-w-0 flex-col items-start overflow-hidden rounded-[var(--radius-campaign-card)] border border-[var(--border-subtle)] bg-[var(--wf-board)] text-left shadow-[var(--shadow-card-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-raised)] motion-reduce:hover:translate-y-0"
    >
      {/* Media slot bertinggi tetap: tinggi kartu dan tinggi baris grid tidak
          lagi bergantung pada ada/tidaknya poster. Placeholder bertint kategori
          selalu ada di belakang poster, jadi URL poster yang gagal (banner
          menyembunyikan diri) tidak meninggalkan kotak kosong. */}
      <div
        className="relative h-36 w-full shrink-0 overflow-hidden"
        style={{ backgroundColor: `${color}14` }}
      >
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <MediaGlyph className="size-8 opacity-40" style={{ color: darkenChipText(color) }} />
        </span>
        {posterUrl && <EventPosterBanner src={posterUrl} alt="" className="aspect-auto! h-full" />}
      </div>

      <div className="flex w-full min-w-0 flex-1 flex-col items-start justify-start gap-4 p-5">
        <div className="flex w-full flex-nowrap items-center gap-2">
          <span
            className={CARD_CHIP}
            data-chip-tone=""
            style={
              {
                color: darkenChipText(color),
                '--chip-tone-dark': lightenChipText(color),
                backgroundColor: `${color}15`,
              } as React.CSSProperties
            }
          >
            {isLive ? (
              <>
                <Radio className="size-3 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
                Berlangsung
              </>
            ) : isRecurring ? (
              <>
                <Repeat className="size-3" aria-hidden="true" />
                {recurringScheduleLabel(event)}
              </>
            ) : (
              <>
                <Clock3 className="size-3" aria-hidden="true" />
                {dateChipLabel}
                {relLabel && event.tanggal && <span className="sr-only">{event.tanggal}</span>}
              </>
            )}
          </span>
          {/* Zona kanan memakai `ml-auto`: glif dan panah selalu menempel kanan
              walau chip hitung mundur tidak ada (kartu berulang/berlangsung). */}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {cdLabel && (
              <span className={`${CARD_CHIP} bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300`}>
                <Timer className="size-3" aria-hidden="true" />
                {cdLabel}
              </span>
            )}
            <CategoryGlyph category={cat} />
            <ArrowRight
              className="size-4 shrink-0 text-[var(--wf-ink-muted)] transition-transform group-hover:translate-x-1 group-hover:text-[var(--wf-ink)] motion-reduce:transform-none"
              aria-hidden="true"
            />
          </span>
        </div>

        <div className="flex w-full min-w-0 flex-1 flex-col">
          {/* Kotak judul selalu dua baris (`2lh` = 2× line-height, jadi ikut
              `text-base`/`sm:text-lg`): kartu berjudul pendek tidak menyusut,
              sehingga tinggi kartu dan `top` meta tidak bergantung data. */}
          <h4 className="min-h-[2lh] text-base font-bold leading-tight text-[var(--wf-ink)] sm:text-lg">
            <button
              type="button"
              onClick={() => onDetail(event)}
              aria-label={event.acara}
              aria-haspopup="dialog"
              className="block w-full overflow-visible text-left ui-focus-ring rounded-sm after:absolute after:inset-0 after:content-['']"
            >
              {/* Clamp di span, bukan di tombol: `overflow: hidden` milik
                  `line-clamp` akan memotong overlay `after:inset-0` sehingga
                  area klik menyusut jadi seukuran judul. */}
              <span className="line-clamp-2">{event.acara}</span>
            </button>
          </h4>
          {/* Meta = jam saja; lokasi sudah dipindahkan ke judul grup area.
              Sisa tinggi baris jatuh di antara judul dan meta, bukan di
              atas/bawah blok isi. */}
          <div className="mt-auto flex min-h-6 flex-wrap gap-x-4 gap-y-1 pt-2 text-xs font-medium text-[var(--wf-ink-muted)]">
            {isLive && event.tanggal && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3" aria-hidden="true" />
                {event.tanggal}
              </span>
            )}
            {event.jam && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3" aria-hidden="true" />
                {event.jam}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EventsErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-900/30">
        <AlertTriangle className="h-7 w-7 text-red-600 dark:text-red-400" aria-hidden="true" />
      </div>
      <p className="mt-4 text-base font-semibold text-[var(--wf-ink-muted)]">Gagal memuat jadwal</p>
      <p className="mt-2 max-w-xs text-sm leading-6 text-[var(--wf-ink-muted)]">{message}</p>
      {onRetry && (
        <Button
          type="button"
          variant="ghost"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-bold text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! ui-focus-ring h-auto border-0 rounded-full! font-bold! active:translate-y-0!"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Coba lagi
        </Button>
      )}
    </div>
  );
}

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
    // Blok "Lokasi Lainnya" dikelompokkan per area, bukan grid datar: judul
    // grup menyebut area + jumlah agendanya, sehingga subjudul section cukup
    // menyebut total area/agenda (tidak ada lagi "+N lainnya" yang tidak
    // dijelaskan isi grid). Event tanpa area tetap tampil di grup sendiri.
    const otherGroups = [
      ...ordered.slice(1).map(group => ({ key: group.area.id, name: group.area.name, events: group.events })),
      ...(unmapped.length > 0
        ? [{ key: '__unmapped', name: 'Area belum ditentukan', events: unmapped }]
        : []),
    ];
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
    <div className="events-landing min-h-screen overflow-x-clip bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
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
        {/* Split Studio hero */}
        <RevealSection
          className="border-b border-black/5 "
          refreshKey={isLoading ? 'loading' : highlight?.id ?? 'empty'}
        >
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch lg:gap-10 lg:py-24">
            <div className="flex min-w-0 flex-col justify-center">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                Metropolitan Mall Bekasi
              </p>
              <h1 className="font-display mt-3 max-w-xl text-[clamp(2rem,5vw,3.25rem)] font-bold leading-[1.08] tracking-tight text-[var(--wf-ink)]">
                Jadwal event
              </h1>
              <p className="mt-4 max-w-md text-base leading-8 text-[var(--wf-ink-muted)]">
                Jadwal event yang sedang berlangsung dan akan datang di Metropolitan Mall Bekasi.
              </p>

              {!isLoading && !error && (
                <dl className="mt-8 grid max-w-md grid-cols-3 gap-2 sm:gap-3">
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-ink-muted)]">Total event</dt>
                    <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-ink)] sm:text-2xl">{displayEvents.length}</dd>
                  </div>
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-live)]">
                      <span className="size-1.5 rounded-full bg-[var(--wf-live)]" aria-hidden="true" />
                      Berlangsung
                    </dt>
                    <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-live)] sm:text-2xl">{ongoing.length}</dd>
                  </div>
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-action)]">
                      <span className="size-1.5 rounded-full bg-[var(--wf-action)]" aria-hidden="true" />
                      Mendatang
                    </dt>
                    <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-action)] sm:text-2xl">{upcoming.length}</dd>
                  </div>
                </dl>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#calendar"
                  className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)] ui-focus-ring"
                >
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  Kalender lengkap
                </a>
                <Link
                  to="/daftar"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)] ui-focus-ring"
                >
                  Daftar ikut acara
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsCalendarSyncOpen(true)}
                  disabled={isLoading}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board)]! px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)]! disabled:cursor-not-allowed disabled:opacity-50 ui-focus-ring h-auto! rounded-full! leading-normal active:translate-y-0! disabled:pointer-events-auto! hover:text-[var(--wf-ink)]!"
                >
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  Sinkron kalender
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsExportOptionsOpen(true)}
                  disabled={isLoading || liveEvents.length === 0}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board)]! px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)]! disabled:cursor-not-allowed disabled:opacity-50 ui-focus-ring h-auto! rounded-full! leading-normal active:translate-y-0! disabled:pointer-events-auto! hover:text-[var(--wf-ink)]!"
                  aria-label="Unduh jadwal event sebagai PDF"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Unduh brosur PDF
                </Button>
              </div>

              {/* Anchor dalam halaman. Tujuan rute (Daftar/Ajukan/Sponsor) sudah
                  ada di panel menu header; menuliskannya lagi di sini membuat
                  satu layar memuat dua daftar tujuan yang sama. */}
              <nav className="mt-6 flex flex-wrap gap-2 md:hidden" aria-label="Navigasi section">
                <a
                  href="#featured"
                  className="inline-flex min-h-11 items-center rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] ui-focus-ring"
                >
                  Sorotan
                </a>
                <a
                  href="#calendar"
                  className="inline-flex min-h-11 items-center rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] ui-focus-ring"
                >
                  Kalender
                </a>
              </nav>
            </div>

            <div className="min-w-0">
              {isLoading ? (
                <div className="h-full min-h-[22rem] animate-pulse rounded-[var(--radius-campaign-card)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
              ) : error ? (
                <div className="flex h-full min-h-[22rem] flex-col items-center justify-center rounded-[var(--radius-campaign-card)] border border-red-200 bg-[var(--wf-board)]/70 px-6 py-12 text-center  ">
                  <EventsErrorState message={error} onRetry={onRetry} />
                </div>
              ) : highlight ? (
                <HighlightEventCard
                  event={highlight}
                  promoImageUrl={highlightPromoUrl}
                  onDetail={onDetail}
                />
              ) : (
                <div className="flex h-full min-h-[22rem] flex-col items-center justify-center rounded-[var(--radius-campaign-card)] border border-dashed border-[var(--wf-rule-strong)] bg-[var(--wf-board)]/70 px-6 py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--brand-tosca)_12%,white)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_22%,black)]">
                    <CalendarDays className="h-7 w-7 text-[var(--brand-tosca)]" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-[var(--wf-ink-muted)]">Belum ada event</p>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-[var(--wf-ink-muted)]">
                    Jadwal akan muncul di sini setelah event dipublikasikan.
                  </p>
                </div>
              )}
            </div>
          </div>
        </RevealSection>

        {/* Filter URL-shareable — preset waktu (riset Skedda "today/this weekend") */}
        <section id="filter" aria-label="Filter jadwal event" className="sticky top-[calc(4rem+1px)] z-30 border-y border-black/5 bg-[var(--wf-page)]/95 px-4 py-2 backdrop-blur-sm sm:px-6 sm:py-4">
          <div className="mx-auto flex max-w-7xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            {/* Satu kontrol satu-of (`radiogroup` Radix): tab tidak membungkus
                (4 tab butuh ~361px di 390px), jadi strip tetap pendek dan
                anchor `scroll-margin-top` 13rem sah. Sentinel `Aktif` (bukan
                `Semua`) karena halaman ini memang hanya memuat event yang
                belum selesai — label "Semua" akan menjanjikan arsip yang
                sengaja tidak dirender. Tiap segmen `min-h-11` (44px). */}
            <ToggleGroup
              type="single"
              value={waktu ?? 'aktif'}
              onValueChange={(value) => setParam('waktu', value && value !== 'aktif' ? value : null)}
              aria-label="Filter waktu"
              className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] p-1"
            >
              {([['aktif', 'Aktif'], ['hari-ini', 'Hari ini'], ['besok', 'Besok'], ['akhir-pekan', 'Akhir pekan ini']] as const).map(([value, label]) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="h-auto min-h-11 shrink-0 rounded-full px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] transition-colors whitespace-nowrap hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] aria-checked:bg-[var(--wf-accent)]! aria-checked:text-[var(--wf-accent-ink)]! aria-checked:hover:bg-[var(--wf-accent-hover)]! aria-checked:hover:text-[var(--wf-accent-ink)]! ui-focus-ring"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            {/* Kolom cari: menyaring nama, lokasi, dan keterangan acara lewat `?q=`. */}
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--wf-ink-muted)]"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Cari event"
                placeholder="Cari nama lomba, workshop, kajian..."
                className="ui-focus-ring h-11! w-full! rounded-lg border border-[var(--wf-rule)]! bg-[var(--wf-board)]! pl-9! pr-8! text-sm! text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-accent)]! dark:bg-[var(--wf-board)]!"
              />
              {searchInput && (
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={clearSearch}
                    aria-label="Hapus pencarian"
                    className="relative touch-target-hit rounded-full! text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink)]!"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Event rail */}
        <RevealSection id="featured" className="px-4 py-16 sm:px-6 sm:py-24 lg:py-32" refreshKey={`${liveEvents.length}:${filteredEvents.length}`}>
          <div className="mx-auto max-w-7xl">
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className="h-36 animate-pulse rounded-[var(--radius-campaign-card)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-[var(--radius-card-lg)] border border-red-200 bg-[var(--wf-board)]/60 px-6 py-10  ">
                <EventsErrorState message={error} onRetry={onRetry} />
              </div>
            ) : isFilterActive || primaryVenue ? (
              <>
                {/* Satu H2 menjaga kerangka dokumen; venue jadi H3 di bawahnya
                    dan judul kartu H4 — tiga level, tiga tag berbeda.
                    Filter aktif hanya mengganti judul dan aksi kanan — isinya
                    tetap pengelompokan venue yang sama, bukan grid datar kedua. */}
                <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                      Agenda per lokasi
                    </p>
                    <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--wf-ink)] sm:text-4xl lg:text-5xl">
                      {isFilterActive
                        ? `${displayFilteredEvents.length} acara ditemukan`
                        : 'Mendatang dan berlangsung'}
                    </h2>
                  </div>
                  {isFilterActive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={resetFilter}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board)] px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! ui-focus-ring h-auto! rounded-full! active:translate-y-0! hover:text-[var(--wf-ink)]!"
                    >
                      <X className="size-3.5" aria-hidden="true" /> Reset filter
                    </Button>
                  ) : (
                    <p className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)]">
                      {displayFilteredEvents.length} event
                    </p>
                  )}
                </div>

                {isFilterActive && displayFilteredEvents.length === 0 ? (
                  <div className="rounded-[var(--radius-card-lg)] border border-dashed border-[var(--wf-rule)] bg-[var(--wf-board)]/60 px-6 py-10 text-center">
                    <p className="text-sm font-medium text-[var(--wf-ink-muted)]">
                      {qParam.trim()
                        ? `Tidak ada acara yang cocok dengan pencarian "${qParam.trim()}".`
                        : 'Tidak ada acara yang cocok dengan filter ini.'}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={resetFilter}
                      className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-tosca-600)] hover:text-[var(--brand-tosca-dark)]! dark:text-[var(--brand-tosca-soft)] ui-focus-ring rounded-sm! h-auto border-0 p-0! active:translate-y-0! hover:bg-transparent dark:hover:bg-transparent dark:hover:text-[var(--brand-tosca-soft)]!"
                    >
                      Tampilkan semua event
                    </Button>
                  </div>
                ) : (
                  <>
                    {primaryVenue && (
                      <div className="mb-12">
                        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-2 size-3 shrink-0 rounded-full bg-[var(--wf-accent)]"
                              aria-hidden="true"
                            />
                            <div>
                              <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
                                {primaryVenue.area.name}
                              </h3>
                              <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)]">
                                {primaryVenue.events.length} acara dijadwalkan
                                {primaryVenue.area.description ? ` · ${primaryVenue.area.description}` : ''}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--wf-accent)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--wf-accent-ink)]">
                            Area Utama
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {primaryVenue.events.map(ev => (
                            <EventRailCard key={ev.id} event={ev} posterUrl={venuePosters.get(ev.id) ?? ''} onDetail={onDetail} />
                          ))}
                        </div>
                      </div>
                    )}

                    {others.length > 0 && (
                      <div>
                        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-2 size-3 shrink-0 rounded-full bg-[color-mix(in_srgb,var(--wf-accent)_45%,transparent)]"
                              aria-hidden="true"
                            />
                            <div>
                              {/* Label blok, bukan heading: level heading di sini
                                  milik area (h3) lalu kartu (h4). Label yang ikut
                                  jadi heading akan membuat dua level berbeda
                                  memakai tag yang sama. */}
                              <p className="font-display text-xl font-bold tracking-tight text-[var(--wf-ink)] sm:text-2xl">
                                Lokasi Lainnya di Metmal
                              </p>
                              <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)]">
                                {others.length} agenda di {otherVenueGroups.length} area
                              </p>
                            </div>
                          </div>
                          {/* Pengganti strip "Update berkala per minggu" (`code.html:259-261`):
                              paritas struktur, bukan kontrol — tidak ada tab stop/44px target. */}
                          <span
                            data-weekly-update-badge=""
                            className="shrink-0 rounded-full bg-[var(--wf-accent)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--wf-accent-ink)]"
                          >
                            Diperbarui setiap minggu
                          </span>
                        </div>
                        <div className="space-y-10">
                          {otherVenueGroups.map(group => (
                            <div key={group.key}>
                              <h3 className="font-display flex flex-wrap items-baseline gap-x-3 text-xl font-bold tracking-tight text-[var(--wf-ink)]">
                                <span>{group.name}</span>
                                <span className="font-mono text-xs font-medium uppercase tracking-[0.08em] text-[var(--wf-ink-muted)]">
                                  {group.events.length} agenda
                                </span>
                              </h3>
                              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {group.events.map(ev => (
                                  <EventRailCard key={ev.id} event={ev} posterUrl={venuePosters.get(ev.id) ?? ''} onDetail={onDetail} />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : railEvents.length > 0 ? (
              <>
                <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                      Agenda per lokasi
                    </p>
                    <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--wf-ink)] sm:text-4xl lg:text-5xl">
                      Mendatang dan berlangsung
                    </h2>
                  </div>
                  <p className="font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)]">
                    {railRest.length} event
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {railEvents.map(ev => (
                    <EventRailCard key={ev.id} event={ev} posterUrl={railPosters.get(ev.id) ?? ''} onDetail={onDetail} />
                  ))}
                </div>
                {railOverflow > 0 && (
                  <div className="mt-6 text-center">
                    <a
                      href="#calendar"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-tosca-600)] transition hover:text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)] ui-focus-ring rounded-sm"
                    >
                      +{railOverflow} event lain di kalender
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-[var(--radius-card-lg)] border border-dashed border-[var(--wf-rule)] bg-[var(--wf-board)]/60 px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--wf-ink-muted)]">
                  Lihat kalender untuk jadwal lengkap.
                </p>
                <a
                  href="#calendar"
                  className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--brand-tosca-600)] hover:text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)] ui-focus-ring rounded-sm"
                >
                  Lihat kalender <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        </RevealSection>

        {/* Calendar */}
        <RevealSection id="calendar" tabIndex={-1} className="border-t border-black/5 bg-[var(--wf-board)]/50 px-4 py-16 outline-none   sm:px-6 sm:py-24 lg:py-32" refreshKey={liveEvents.length}>
          <div className="mx-auto max-w-7xl space-y-8">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                Buku agenda bulanan
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--wf-ink)] sm:text-4xl lg:text-5xl">
                Jadwal lengkap
              </h2>
              <p className="mt-3 text-base leading-8 text-[var(--wf-ink-muted)]">
                Tampilan bulanan. Klik event untuk melihat detail.
              </p>
            </div>

            {isLoading ? (
              <div className="h-[28rem] animate-pulse rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
            ) : error ? (
              <div className="rounded-[var(--radius-card-lg)] border border-red-200 bg-[var(--wf-board)]/60 px-6 py-10  ">
                <EventsErrorState message={error} onRetry={onRetry} />
              </div>
            ) : (
              <CalendarView events={filteredEvents} areas={areas} holidays={holidays} onDetail={onDetail} variant="public" />
            )}
          </div>
        </RevealSection>

        {/* Pendaftaran organisasi — halaman khusus */}
        <RevealSection className="border-t border-black/5 py-14 sm:py-16 ">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                Ruang komunitas Metmal
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--wf-ink)] sm:text-3xl">Mau mengadakan event di Metmal?</h2>
              <p className="mt-2 text-sm leading-7 ui-text-secondary">
                EO, sekolah, komunitas, kampus, perusahaan, hingga instansi. Daftarkan organisasimu dan tim Marcomm akan menghubungimu.
              </p>
            </div>
            <Link
              to="/daftar"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-7 py-3.5 text-sm font-bold text-[var(--wf-accent-ink)] shadow-lg transition hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
            >
              Daftarkan organisasi
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </RevealSection>
      </main>

      <footer className="relative isolate overflow-hidden px-4 py-14 sm:px-6 sm:py-18">
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-reasoning-tosca" />
        <div aria-hidden="true" className="site-grain absolute inset-0" />
        <div className="relative z-10 mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-white">Metropolitan Mall Bekasi</p>
            <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-white/70">Jadwal event</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-white/80">
            <Link to="/" className="transition hover:text-white ui-focus-ring rounded-sm">
              Komunitas
            </Link>
            <Link to="/gallery" className="transition hover:text-white ui-focus-ring rounded-sm">
              Galeri
            </Link>
            <Link to="/sponsor" className="transition hover:text-white ui-focus-ring rounded-sm">
              Sponsor
            </Link>
            <Link to="/docs" className="transition hover:text-white ui-focus-ring rounded-sm">
              Dokumentasi
            </Link>
            <a href="#calendar" className="transition hover:text-white ui-focus-ring rounded-sm">
              Kalender
            </a>
            <Link to="/ajukan-event" className="transition hover:text-white ui-focus-ring rounded-sm">
              Ajukan event
            </Link>
            <Link to="/daftar" className="transition hover:text-white ui-focus-ring rounded-sm">
              Daftar event
            </Link>
          </div>
        </div>
      </footer>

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
