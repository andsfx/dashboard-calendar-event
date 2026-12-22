import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  Baby,
  Briefcase,
  CalendarDays,
  Clock,
  Clock3,
  Clapperboard,
  Cpu,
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
  Repeat,
  Shirt,
  Sparkles,
  Store,
  Timer,
  Trophy,
  Users,
  UtensilsCrossed,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { countdownLabel, relativeDayLabel } from '../utils/eventDateTime';
import { CATEGORY_COLORS, isRecurringEvent, recurringScheduleLabel } from '../utils/eventUtils';
import { EventPosterBanner } from '../components/events/EventPosterBanner';
import { Button } from '../components/shadcn/button';
import { CategoryBadges } from '../components/ui/CategoryBadges';
import type { EventItem } from '../types';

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

export function HighlightEventCard({
  event,
  promoImageUrl,
  onDetail,
}: {
  event: EventItem;
  promoImageUrl: string;
  onDetail: (ev: EventItem) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const isLive = event.status === 'ongoing';
  const isRecurring = isRecurringEvent(event);

  useEffect(() => {
    // Sel "Detik" hanya tampil pada event mendatang yang bukan seri reguler.
    // Tanpa keduanya tidak ada yang perlu berdetak; interval per detik hanya
    // membangunkan komponen (dan seluruh subtree kartu) tanpa perubahan visual.
    if (isLive || isRecurring) return;
    const t = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(t);
  }, [isLive, isRecurring]);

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

      <div className="flex flex-1 flex-col p-4 sm:p-8">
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
              } as CSSProperties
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

        {event.keterangan && (
          <p className="mt-4 hidden line-clamp-2 text-sm leading-7 text-[var(--wf-ink-muted)] sm:block sm:text-base sm:leading-8">
            {event.keterangan}
          </p>
        )}
      </div>

      <div className="border-t border-black/5 bg-[var(--wf-board)] p-4 sm:p-8">
        {/* Status dan tombol sengaja ditumpuk, bukan sebaris: keduanya
            `inline-flex` dan tanpa pembungkus mereka mengalir satu baris
            dengan jarak 0px — teks "Sedang berlangsung" menempel persis di
            tepi tombol (terukur gap 0px di 768–1440px). `items-start` menjaga
            tombol tetap selebar kontennya, tidak melar penuh. */}
        <div className="flex flex-col items-start gap-4">
          {/* Fakta acara (tanggal/jam/lokasi) tinggal di band aksi, bukan di
              blok konten: di mobile ia tampil SETELAH tombol supaya tombol
              tetap masuk layar pertama (terukur tombol naik dari y=860 ke
              bawah 812); di `sm` ke atas urutannya kembali seperti semula
              (fakta → hitung mundur → tombol) lewat `order`. */}
          <div className="order-3 flex w-full flex-wrap gap-2 text-sm font-semibold text-[var(--wf-ink-muted)] sm:order-1">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3 py-1.5 sm:px-3.5 sm:py-2">
              {isRecurring ? (
                <Repeat className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
              ) : (
                <CalendarDays className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
              )}
              {isRecurring ? recurringScheduleLabel(event) : event.tanggal}
            </span>
            {event.jam && (
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3 py-1.5 sm:px-3.5 sm:py-2">
                <Clock className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
                {event.jam}
              </span>
            )}
            {event.lokasi && (
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)]/80 px-3 py-1.5 sm:px-3.5 sm:py-2">
                <MapPin className="h-4 w-4 shrink-0" style={{ color: catColor }} aria-hidden="true" />
                <span className="line-clamp-1">{event.lokasi}</span>
              </span>
            )}
          </div>
          {!isLive && !isRecurring && (
            <>
              <p
                className="order-2 hidden font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--wf-ink-muted)] sm:order-2 sm:block"
                data-chip-tone=""
                style={
                  {
                    color: darkenChipText(catColor),
                    '--chip-tone-dark': lightenChipText(catColor),
                  } as CSSProperties
                }
              >
                Hitung mundur acara
              </p>
              <div
                role="group"
                aria-label={`Hitung mundur menuju ${event.acara}, ${event.tanggal}`}
                className="order-3 hidden w-full max-w-sm grid-cols-4 gap-2 sm:order-3 sm:grid"
              >
                <CountdownCell label="Hari" value={countdown.days} />
                <CountdownCell label="Jam" value={countdown.hours} />
                <CountdownCell label="Menit" value={countdown.minutes} />
                <CountdownCell label="Detik" value={countdown.seconds} />
              </div>
            </>
          )}
          {isLive && (
            <p className="order-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--wf-ink)] sm:order-4">
              <Zap className="h-4 w-4 animate-pulse motion-reduce:animate-none text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Sedang berlangsung
            </p>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => onDetail(event)}
            className="group order-2 inline-flex items-center gap-2 rounded-full bg-[var(--wf-cta)] px-6 py-3 text-sm font-bold text-[var(--wf-accent-ink)] shadow-sm transition sm:order-5 hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! ui-focus-ring h-auto border-0 rounded-full! font-bold! active:translate-y-0!"
          >
            Lihat detail event
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </article>
  );
}

export function EventRailCard({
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
      className="group relative flex min-w-0 flex-col items-start overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--border-subtle)] bg-[var(--wf-board)] text-left shadow-[var(--shadow-card-soft)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-raised)] motion-reduce:hover:translate-y-0"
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
              } as CSSProperties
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
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDetail(event)}
              aria-label={event.acara}
              aria-haspopup="dialog"
              className="block h-auto w-full overflow-visible whitespace-normal rounded-sm p-0 text-left text-inherit ui-focus-ring after:absolute after:inset-0 after:content-[''] hover:bg-transparent active:translate-y-0"
            >
              {/* Clamp di span, bukan di tombol: `overflow: hidden` milik
                  `line-clamp` akan memotong overlay `after:inset-0` sehingga
                  area klik menyusut jadi seukuran judul. */}
              <span className="line-clamp-2">{event.acara}</span>
            </Button>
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
