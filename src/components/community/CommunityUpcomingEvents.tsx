import React, { useState, useEffect, CSSProperties } from 'react';
import { Clock, MapPin, CalendarDays, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EventItem, PhotoAlbum } from '../../types';
import { CATEGORY_COLORS, FALLBACK_CATEGORY_COLOR, STATUS_LABEL } from '../../utils/eventUtils';
import { parseStartTime, parseTimeRange } from '../../utils/eventDateTime';
import { resolveEventPoster } from '../../utils/eventPoster';
import { EventPosterBanner } from '../events/EventPosterBanner';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../shadcn/empty';
import { RevealSection } from './CommunityRevealPrimitives';

function EmptyEvents() {
  return (
    <Empty className="mt-8 rounded-[var(--radius-card-lg)] border border-dashed border-[var(--wf-rule)] bg-[var(--wf-board)]/60 py-16">
      <EmptyMedia className="h-16 w-16 rounded-2xl bg-[color-mix(in_srgb,var(--brand-tosca)_10%,white)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_20%,black)]">
        <CalendarDays className="h-8 w-8 text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]" aria-hidden="true" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle className="text-base font-semibold text-[var(--wf-ink-muted)]">Jadwal baru sedang disiapkan</EmptyTitle>
        <EmptyDescription className="max-w-sm text-sm text-[var(--wf-ink-muted)]">Punya rencana kegiatan? Jadilah yang pertama mengisi jadwal bulan depan.</EmptyDescription>
      </EmptyHeader>
      <a
        href="#register"
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] transition-colors hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
      >
        Ajukan acaramu <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </Empty>
  );
}

/**
 * HI-6: target countdown = jam mulai event (bukan tengah malam).
 * `jam` format "10:00 - 12:00"; jika kosong, fallback ke tengah malam hari H.
 */
function getCountdownTarget(dateStr: string, jam?: string): number {
  const start = jam ? parseTimeRange(jam) : null;
  const base = new Date(`${dateStr}T00:00:00`).getTime();
  if (!start) return base;
  return base + start.startHour * 3_600_000 + start.startMin * 60_000;
}

function getCountdownFromDiff(diff: number) {
  const safeDiff = Math.max(0, diff);
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;
  const minuteMs = 60 * 1000;
  return {
    days: Math.floor(safeDiff / dayMs),
    hours: Math.floor((safeDiff % dayMs) / hourMs),
    minutes: Math.floor((safeDiff % hourMs) / minuteMs),
  };
}

/**
 * Jam tampilan kartu: "06:00 - 10:00" → "06.00 - 10.00 WIB",
 * "13:00" → "13.00 WIB". Nilai `jam` di DB tidak diubah.
 *
 * Prosa yang sengaja disimpan apa adanya ("Setelah Isya", "Sepanjang hari",
 * "11.00 WIB - selesai") dikembalikan utuh: sufiks "WIB" hanya ditambahkan
 * setelah nilai terbukti berupa rentang atau jam tunggal.
 */
function formatEventTime(jam: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const range = parseTimeRange(jam);
  if (range) {
    return `${pad(range.startHour)}.${pad(range.startMin)} - ${pad(range.endHour)}.${pad(range.endMin)} WIB`;
  }
  // Hanya bila SELURUH nilai berupa satu jam; "11.00 WIB - selesai" tidak cocok.
  if (!/^([01]?\d|2[0-3])[:.]([0-5]\d)$/.test(jam.trim())) return jam;
  const start = parseStartTime(jam);
  return start ? `${pad(start.startHour)}.${pad(start.startMin)} WIB` : jam;
}

function CountdownPill({ label, value, color }: { label: string; value: number; color?: string }) {
  const pillStyle: CSSProperties = color
    ? { borderColor: `${color}40`, backgroundColor: `${color}12` }
    : {};
  return (
    <div
      className="rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-3 text-center text-[var(--wf-ink)]"
      style={pillStyle}
    >
      <p className="text-2xl font-semibold tabular-nums sm:text-3xl">{String(value).padStart(2, '0')}</p>
      <p className="mt-1 text-xs font-medium text-[var(--wf-ink-muted)]">{label}</p>
    </div>
  );
}

interface Props {
  events: EventItem[];
  albums: PhotoAlbum[];
  onDetail?: (ev: EventItem) => void;
  isLoading?: boolean;
}

function UpcomingEventsSkeleton() {
  return (
    <RevealSection id="upcoming-events" className="scroll-mt-28 border-t border-[var(--wf-rule)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
          Event yang siap meramaikan Metmal Bekasi
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
          Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
        </p>
        <div className="mt-8 overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--border-subtle)] bg-[var(--wf-board)]" aria-hidden="true">
          <div className="p-6 sm:p-10 lg:p-12">
            <span className="inline-block h-6 w-36 animate-pulse rounded-full bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-6 block h-10 w-3/4 animate-pulse rounded-lg bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-4 block h-10 w-1/2 animate-pulse rounded-lg bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-8 block h-4 w-full animate-pulse rounded bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-3 block h-4 w-5/6 animate-pulse rounded bg-[var(--wf-rule)] motion-reduce:animate-none" />
          </div>
          <div className="border-t border-[var(--wf-rule)] bg-[var(--wf-board)]/50 p-6 sm:p-10  ">
            <div className="grid max-w-md grid-cols-3 gap-3">
              {[0, 1, 2].map(i => (
                <span key={i} className="h-20 animate-pulse rounded-2xl bg-[var(--wf-rule)] motion-reduce:animate-none" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </RevealSection>
  );
}
/** Event cards use the shared 24px radius and a restrained raised surface. */
const MAIN_CARD_CLASS =
  'group relative flex w-full flex-col items-stretch rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] text-left shadow-[var(--wf-shadow)] transition-colors hover:bg-[var(--wf-board-2)] lg:justify-between';
const OTHER_CARD_CLASS =
  'group relative flex w-full flex-col items-start justify-start overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] text-left shadow-[var(--wf-shadow)] transition-colors hover:bg-[var(--wf-board-2)]';


export function CommunityUpcomingEvents({ events, albums, onDetail, isLoading = false }: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const mainEvent = events[0];
  if (isLoading) {
    return <UpcomingEventsSkeleton />;
  }
  if (!mainEvent) {
    return (
      <RevealSection id="upcoming-events" className="scroll-mt-28 border-t border-[var(--wf-rule)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Event yang siap meramaikan Metmal Bekasi
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
            Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
          </p>
          <EmptyEvents />
        </div>
      </RevealSection>
    );
  }
  const otherEvents = events.slice(1, 3);

  // Derive category color from mainEvent
  const mainCat = (mainEvent.categories?.length ? mainEvent.categories[0] : mainEvent.category) || 'Umum';
  const catColor = CATEGORY_COLORS[mainCat] ?? FALLBACK_CATEGORY_COLOR;

  const countdownTarget = getCountdownTarget(mainEvent.dateStr, mainEvent.jam);
  const countdownDiff = countdownTarget - now;
  const showCountdown = countdownDiff > 0 && mainEvent.status !== 'ongoing';
  const showOngoing = mainEvent.status === 'ongoing';
  const countdown = showCountdown ? getCountdownFromDiff(countdownDiff) : null;
  const promoImageUrl = resolveEventPoster(mainEvent, albums);

  return (
    <RevealSection id="upcoming-events" className="scroll-mt-28 border-t border-[var(--wf-rule)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        {/* Section tetap punya judul saat data ada. Sebelumnya H2 satu-satunya
            adalah nama event di kartu (`{mainEvent.acara}`), sehingga nama
            bagian ini berubah setiap kali jadwal berganti — sementara state
            skeleton dan kosong sudah memakai "Agenda event". */}
        <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
          Event yang siap meramaikan Metmal Bekasi
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
          Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
        </p>
        <div className={`mt-8 grid gap-6 lg:items-stretch ${promoImageUrl ? 'lg:grid-cols-[1.15fr_0.85fr]' : 'lg:grid-cols-1'}`}>
          {/* Akar kartu `<article>` dan kontrol hanyalah tombol overlay di dalam
              `h3`: `button` tidak menerima heading/blok, jadi `<h3>` di dalam
              `<Button>` tidak sah (axe: nested-interactive). `after:inset-0`
              membuat area klik selebar kartu — tombol sengaja tanpa `relative`
              supaya pseudo-elemennya memakai kartu (positioned ancestor). */}
          <article className={MAIN_CARD_CLASS}>
            <div className="p-6 sm:p-8">
              <span className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold text-[var(--wf-ink)]" style={{ borderColor: `${catColor}40`, backgroundColor: `${catColor}10` }}>
                {showOngoing && (
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:hidden" style={{ backgroundColor: catColor }}></span>
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }}></span>
                  </span>
                )}
                {showOngoing ? 'Berlangsung' : 'Mendatang'}
              </span>
              {/* Satu tingkat di bawah H2 section: sebelumnya judul kartu memakai
                  skala H2 (36/48 px), sehingga setelah "Agenda event" kembali,
                  dua heading berskala sama bertumpuk dan hierarkinya hilang. */}
              <h3 className="mt-5 text-2xl font-bold leading-[1.2] tracking-tight text-[var(--wf-ink)] sm:text-3xl">
                <button
                  type="button"
                  onClick={() => onDetail?.(mainEvent)}
                  aria-label={`Lihat detail ${mainEvent.acara}`}
                  aria-haspopup="dialog"
                  className="flex min-h-11 w-full items-center overflow-visible text-left ui-focus-ring after:absolute after:inset-0 after:content-['']"
                >
                  {mainEvent.acara}
                </button>
              </h3>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-[var(--wf-ink-muted)]">
                <span className="inline-flex min-h-11 items-center gap-2">
                  <CalendarDays className="size-4 text-[var(--wf-accent)]" aria-hidden="true" /> {mainEvent.tanggal}
                </span>
                {mainEvent.jam && (
                  <span className="inline-flex min-h-11 items-center gap-2">
                    <Clock className="size-4 text-[var(--wf-accent)]" aria-hidden="true" /> {formatEventTime(mainEvent.jam)}
                  </span>
                )}
                {mainEvent.lokasi && (
                  <span className="inline-flex min-h-11 min-w-0 items-center gap-2">
                    <MapPin className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> <span className="min-w-0 break-words">{mainEvent.lokasi}</span>
                  </span>
                )}
              </div>
              {mainEvent.keterangan && (
                <p className="mt-6 max-w-2xl text-base leading-8 text-[var(--wf-ink-muted)] line-clamp-3 [overflow-wrap:anywhere]">
                  {mainEvent.keterangan}
                </p>
              )}
            </div>

            <div className="border-t border-[var(--wf-rule)] p-6 sm:p-8">
              {showCountdown && countdown ? (
                <>
                  <p className="mb-3 text-xs font-bold tracking-wide text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]">Dimulai dalam</p>
                  <div className="grid max-w-md grid-cols-3 gap-3">
                    <CountdownPill label="Hari" value={countdown.days} color={catColor} />
                    <CountdownPill label="Jam" value={countdown.hours} color={catColor} />
                    <CountdownPill label="Menit" value={countdown.minutes} color={catColor} />
                  </div>
                </>
              ) : showOngoing ? null : (
                <div className="rounded-xl border px-5 py-4" style={{ borderColor: `${catColor}40`, backgroundColor: `${catColor}12` }}>
                  <p className="text-xl font-bold sm:text-2xl" style={{ color: catColor }}>
                    Hari ini
                  </p>
                </div>
              )}
              {/* Caption ini mengikuti overlay `h3`, bukan tombol tersendiri. */}
              <span className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold text-[var(--wf-accent-ink)] transition-colors group-hover:bg-[var(--wf-accent-hover)]">
                Lihat detail acara <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </div>
          </article>

          {/* Right: promo poster — hidden when no poster/flyer */}
          {promoImageUrl && (
            <div className="flex items-end justify-center mt-4 lg:mt-0 lg:justify-end">
              <div className="w-full max-w-[280px] overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)]">
                <img
                  src={promoImageUrl}
                  alt={`Promo ${mainEvent.acara}`}
                  className="aspect-[3/4] w-full object-cover"
                  loading="lazy"
                />
              </div>
            </div>
          )}
        </div>

        {/* ── Other upcoming events ── */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {otherEvents.map(ev => {
            const evCat = (ev.categories?.length ? ev.categories[0] : ev.category) || 'Umum';
            const color = CATEGORY_COLORS[evCat] ?? FALLBACK_CATEGORY_COLOR;
            const evPoster = resolveEventPoster(ev, albums);
            return (
              <article key={ev.id} className={OTHER_CARD_CLASS}>
                {evPoster && (
                  <div className="w-full shrink-0">
                    <EventPosterBanner src={evPoster} alt="" />
                  </div>
                )}
                <div className="flex flex-col items-start gap-4 p-6">
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-xs font-semibold text-[var(--wf-ink)]" style={{ backgroundColor: `${color}15` }}>
                      {STATUS_LABEL[ev.status]}
                    </span>
                    <span className="inline-flex min-h-11 items-center gap-2 text-xs font-medium text-[var(--wf-ink-muted)]">
                      <CalendarDays className="size-4 text-[var(--wf-accent)]" aria-hidden="true" />
                      {ev.tanggal}
                    </span>
                    <ArrowRight className="size-4 text-[var(--wf-ink-muted)] transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </div>

                <div>
                  <h3 className="text-lg font-bold leading-tight text-[var(--wf-ink)]">
                    <button
                      type="button"
                      onClick={() => onDetail?.(ev)}
                      aria-label={`Lihat detail ${ev.acara}`}
                      aria-haspopup="dialog"
                      className="flex min-h-11 w-full items-center overflow-visible text-left ui-focus-ring after:absolute after:inset-0 after:content-['']"
                    >
                      <span className="line-clamp-2">{ev.acara}</span>
                    </button>
                  </h3>
                  {(ev.jam || ev.lokasi) && (
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm leading-5 text-[var(--wf-ink-muted)]">
                      {ev.jam && <span className="flex min-h-11 items-center gap-1.5"><Clock className="size-4 text-[var(--wf-accent)]" aria-hidden="true" /> {formatEventTime(ev.jam)}</span>}
                      {ev.lokasi && <span className="flex min-h-11 min-w-0 items-center gap-1.5"><MapPin className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> <span className="line-clamp-1 min-w-0 [overflow-wrap:anywhere]">{ev.lokasi}</span></span>}
                    </div>
                  )}
                </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* ── Link ke semua event ── */}
        <div className="mt-8 flex flex-col items-center gap-3">
          <Link
            to="/events"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] px-6 py-3 text-sm font-semibold text-[var(--wf-ink-muted)] transition-colors hover:bg-[var(--wf-board-2)] ui-focus-ring"
          >
            Lihat semua Jadwal Event
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p className="text-center text-sm leading-6 text-[var(--wf-ink-muted)]">
            Punya konsep serupa atau beda sama sekali?{' '}
            <a href="#register" className="font-semibold text-[var(--wf-accent)] hover:underline">
              Ajukan acaramu untuk jadwal berikutnya
            </a>
          </p>
        </div>
      </div>
    </RevealSection>
  );
}
