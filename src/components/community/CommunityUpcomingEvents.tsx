import { useState, useEffect, CSSProperties } from 'react';
import { Clock, MapPin, CalendarDays, ArrowRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PUBLIC_CTA } from '../nav/publicNav';
import { EventItem, PhotoAlbum } from '../../types';
import { CATEGORY_COLORS, FALLBACK_CATEGORY_COLOR, STATUS_LABEL } from '../../utils/eventUtils';
import { parseStartTime, parseTimeRange } from '../../utils/eventDateTime';
import { resolveEventPoster } from '../../utils/eventPoster';
import { Button } from '../shadcn/button';
import { Card } from '../shadcn/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../shadcn/empty';

function EmptyEvents() {
  return (
    <Empty className="mt-8 rounded-2xl border border-dashed border-[var(--border-subtle)]! bg-[var(--surface-card)]! py-16">
      <EmptyMedia className="h-16 w-16 rounded-2xl bg-[color-mix(in_srgb,var(--brand-tosca)_10%,white)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_20%,black)]">
        <CalendarDays className="h-8 w-8 text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]" aria-hidden="true" />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle className="text-base font-semibold text-[var(--wf-ink-muted)]">Jadwal baru sedang disiapkan</EmptyTitle>
        <EmptyDescription className="max-w-sm text-sm text-[var(--wf-ink-muted)]">Punya rencana kegiatan? Jadilah yang pertama mengisi jadwal bulan depan.</EmptyDescription>
      </EmptyHeader>
      <Button
        asChild
        className="h-auto min-h-11 gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] transition-colors hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
      >
        <a href="#register">
          {PUBLIC_CTA.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </Button>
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
  /** Pesan galat fetch jadwal; bila terisi, section merender status error, bukan "belum ada event". */
  error?: string | null;
  onRetry?: () => void;
}

function ErrorEvents({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 dark:bg-red-900/30">
        <CalendarDays className="h-7 w-7 text-red-600 dark:text-red-400" aria-hidden="true" />
      </div>
      <p className="mt-4 text-base font-semibold text-[var(--wf-ink-muted)]">Gagal memuat jadwal</p>
      <p className="mt-2 max-w-xs text-sm leading-6 text-[var(--wf-ink-muted)]">{message}</p>
      {onRetry && (
        <Button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] transition-colors hover:bg-[var(--wf-accent-hover)] ui-focus-ring h-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Coba lagi
        </Button>
      )}
    </div>
  );
}

function UpcomingEventsSkeleton() {
  return (
    <section id="upcoming-events" tabIndex={-1} className="scroll-mt-28 border-t border-[var(--border-subtle)] bg-[var(--surface-warm)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
          Event yang siap meramaikan Metmal Bekasi
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
          Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
        </p>
        <div className="mt-8 overflow-hidden rounded-3xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]!" aria-hidden="true">
          <div className="p-6 sm:p-10 lg:p-12">
            <span className="inline-block h-6 w-36 animate-pulse rounded-full bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-6 block h-10 w-3/4 animate-pulse rounded-lg bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-4 block h-10 w-1/2 animate-pulse rounded-lg bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-8 block h-4 w-full animate-pulse rounded bg-[var(--wf-rule)] motion-reduce:animate-none" />
            <span className="mt-3 block h-4 w-5/6 animate-pulse rounded bg-[var(--wf-rule)] motion-reduce:animate-none" />
          </div>
          <div className="border-t border-[var(--wf-rule)] bg-[var(--surface-card)] p-6 sm:p-10">
            <div className="grid max-w-md grid-cols-3 gap-3">
              {[0, 1, 2].map(i => (
                <span key={i} className="h-20 animate-pulse rounded-2xl bg-[var(--wf-rule)] motion-reduce:animate-none" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
const MAIN_CARD_CLASS =
  'grid w-full grid-cols-1 gap-0 overflow-hidden rounded-3xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! py-0 text-left text-[var(--wf-ink)] shadow-[var(--wf-shadow)] ring-0! lg:grid-cols-12 dark:ring-0!';
const OTHER_CARD_CLASS =
  'relative flex h-full min-w-0 flex-row items-start gap-4 rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-4 text-left text-[var(--wf-ink)] shadow-[var(--wf-shadow)] ring-0! sm:p-5 md:flex-col dark:ring-0!';

function getCalendarDate(dateStr: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
    return null;
  }

  return {
    day: Number(day),
    month: new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(date).replace(/\.$/, ''),
  };
}

function CompanionEventThumbnail({ event, albums }: { event: EventItem; albums: PhotoAlbum[] }) {
  const posterUrl = resolveEventPoster(event, albums);
  const albumUrl = albums.find(album => album.eventId === event.id)?.coverPhotoUrl || '';
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const imageUrl = posterUrl && !failedUrls.includes(posterUrl)
    ? posterUrl
    : albumUrl && albumUrl !== posterUrl && !failedUrls.includes(albumUrl)
      ? albumUrl
      : '';
  const calendarDate = getCalendarDate(event.dateStr);

  if (!imageUrl) {
    return (
      <div
        role="img"
        aria-label={`Tanggal acara: ${event.tanggal || event.dateStr}`}
        className="flex size-20 shrink-0 flex-col items-center justify-center rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-accent-soft)] px-1 text-center text-[var(--wf-ink)]"
      >
        <span className="text-[9px] font-semibold uppercase leading-none text-[var(--wf-accent)]">Tanggal</span>
        {calendarDate ? (
          <>
            <span className="mt-1 text-2xl font-bold leading-none tabular-nums">{calendarDate.day}</span>
            <span className="mt-1 text-xs font-medium leading-none text-[var(--wf-ink-muted)]">{calendarDate.month}</span>
          </>
        ) : (
          <span className="mt-1 line-clamp-2 text-[10px] font-medium leading-tight [overflow-wrap:anywhere]">
            {event.tanggal || event.dateStr}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="size-20 shrink-0 overflow-hidden rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board-2)]">
      <img
        src={imageUrl}
        alt=""
        width={80}
        height={80}
        className="h-full w-full object-contain"
        loading="lazy"
        decoding="async"
        onError={() => setFailedUrls(urls => urls.includes(imageUrl) ? urls : [...urls, imageUrl])}
      />
    </div>
  );
}

function companionThumbnailKey(event: EventItem, albums: PhotoAlbum[]) {
  return JSON.stringify([
    event.id,
    resolveEventPoster(event, albums),
    albums.find(album => album.eventId === event.id)?.coverPhotoUrl || '',
  ]);
}
export function CommunityUpcomingEvents({ events, albums, onDetail, isLoading = false, error = null, onRetry }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [failedPosters, setFailedPosters] = useState<string[]>([]);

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
      <section id="upcoming-events" tabIndex={-1} className="scroll-mt-28 border-t border-[var(--border-subtle)] bg-[var(--surface-warm)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Event yang siap meramaikan Metmal Bekasi
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
            Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
          </p>
          {error ? <ErrorEvents message={error} onRetry={onRetry} /> : <EmptyEvents />}
        </div>
      </section>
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
  const hasPoster = Boolean(promoImageUrl && !failedPosters.includes(promoImageUrl));

  return (
    <section id="upcoming-events" tabIndex={-1} className="scroll-mt-28 border-t border-[var(--border-subtle)] bg-[var(--surface-warm)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
          Event yang siap meramaikan Metmal Bekasi
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
          Intip beragam kegiatan komunitas, hiburan, sampai olahraga pagi yang segera berlangsung. Acaramu juga bisa tampil di jadwal ini.
        </p>
        <article className="mt-8 min-w-0">
          <Card className={MAIN_CARD_CLASS}>
            {hasPoster && (
              <div className="flex min-w-0 items-center justify-center border-b border-[var(--border-subtle)]! bg-[var(--wf-board-2)] p-4 sm:p-6 lg:order-2 lg:col-span-5 lg:border-b-0 lg:border-l">
                <img
                  src={promoImageUrl}
                  alt={`Promo ${mainEvent.acara}`}
                  className="aspect-[4/5] max-h-[28rem] w-full object-contain sm:max-h-[32rem] lg:max-h-[40rem]"
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedPosters(urls => [...urls, promoImageUrl])}
                />
              </div>
            )}
            <div className={`flex min-w-0 flex-col lg:order-1 ${hasPoster ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
              <div className="p-6 sm:p-8">
                <span className="inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold text-[var(--wf-ink)]" style={{ borderColor: `${catColor}40`, backgroundColor: `${catColor}10` }}>
                  {showOngoing && (
                    <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }}></span>
                    </span>
                  )}
                  {STATUS_LABEL[mainEvent.status]}
                </span>
                <h3 className="mt-5 text-2xl font-bold leading-[1.2] tracking-tight text-[var(--wf-ink)] [overflow-wrap:anywhere] sm:text-3xl">
                  {mainEvent.acara}
                </h3>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-medium text-[var(--wf-ink-muted)]">
                  <span className="inline-flex min-h-11 min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
                    <CalendarDays className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> {mainEvent.tanggal}
                  </span>
                  {mainEvent.jam && (
                    <span className="inline-flex min-h-11 min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
                      <Clock className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> {formatEventTime(mainEvent.jam)}
                    </span>
                  )}
                  {mainEvent.lokasi && (
                    <span className="inline-flex min-h-11 min-w-0 items-center gap-2">
                      <MapPin className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> <span className="min-w-0 [overflow-wrap:anywhere]">{mainEvent.lokasi}</span>
                    </span>
                  )}
                </div>
                {mainEvent.keterangan && (
                  <p className="mt-6 max-w-2xl text-base leading-8 text-[var(--wf-ink-muted)] line-clamp-3 [overflow-wrap:anywhere]">
                    {mainEvent.keterangan}
                  </p>
                )}
              </div>
              <div className="mt-auto border-t border-[var(--wf-rule)] p-6 sm:p-8">
                {showCountdown && countdown ? (
                  <>
                    <p className="mb-3 text-xs font-bold tracking-wide text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]">Dimulai dalam</p>
                    <div className="grid max-w-md grid-cols-3 gap-3">
                      <CountdownPill label="Hari" value={countdown.days} color={catColor} />
                      <CountdownPill label="Jam" value={countdown.hours} color={catColor} />
                      <CountdownPill label="Menit" value={countdown.minutes} color={catColor} />
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border px-5 py-4" style={{ borderColor: `${catColor}40`, backgroundColor: `${catColor}12` }}>
                    <p className="text-xl font-bold text-[var(--wf-ink)] sm:text-2xl">
                      {STATUS_LABEL[mainEvent.status]}
                    </p>
                  </div>
                )}
                <Button
                  asChild={!onDetail}
                  type={onDetail ? 'button' : undefined}
                  onClick={onDetail ? () => onDetail(mainEvent) : undefined}
                  aria-label={`Lihat detail ${mainEvent.acara}`}
                  aria-haspopup={onDetail ? 'dialog' : undefined}
                  className="mt-5 h-auto min-h-11 max-w-full gap-2 whitespace-normal rounded-full bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold text-[var(--wf-accent-ink)] transition-colors hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
                >
                  {onDetail ? (
                    <>Lihat detail acara <ArrowRight className="size-4" aria-hidden="true" /></>
                  ) : (
                    <Link to={`/events/${mainEvent.id}`}>
                      Lihat detail acara <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        </article>

        {otherEvents.length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {otherEvents.map(ev => {
              const evCat = (ev.categories?.length ? ev.categories[0] : ev.category) || 'Umum';
              const color = CATEGORY_COLORS[evCat] ?? FALLBACK_CATEGORY_COLOR;
              return (
                <article key={ev.id} className="min-w-0">
                  <Card className={OTHER_CARD_CLASS}>
                    <CompanionEventThumbnail key={companionThumbnailKey(ev, albums)} event={ev} albums={albums} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex min-h-8 items-center rounded-md px-2 py-1 text-xs font-semibold text-[var(--wf-ink)]" style={{ backgroundColor: `${color}15` }}>
                          {STATUS_LABEL[ev.status]}
                        </span>
                        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-[var(--wf-ink-muted)] [overflow-wrap:anywhere]">
                          <CalendarDays className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
                          {ev.tanggal}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-bold leading-tight text-[var(--wf-ink)]">
                        <Button
                          asChild={!onDetail}
                          variant="ghost"
                          type={onDetail ? 'button' : undefined}
                          onClick={onDetail ? () => onDetail(ev) : undefined}
                          aria-label={`Lihat detail ${ev.acara}`}
                          aria-haspopup={onDetail ? 'dialog' : undefined}
                          className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal rounded-md p-0 text-left text-lg font-bold leading-tight text-[var(--wf-ink)] hover:bg-transparent hover:text-[var(--wf-accent)] [overflow-wrap:anywhere] ui-focus-ring"
                        >
                          {onDetail ? ev.acara : <Link to={`/events/${ev.id}`}>{ev.acara}</Link>}
                        </Button>
                      </h3>
                      {(ev.jam || ev.lokasi) && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm leading-5 text-[var(--wf-ink-muted)]">
                          {ev.jam && <span className="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]"><Clock className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> {formatEventTime(ev.jam)}</span>}
                          {ev.lokasi && <span className="flex min-w-0 items-center gap-1.5"><MapPin className="size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" /> <span className="min-w-0 [overflow-wrap:anywhere]">{ev.lokasi}</span></span>}
                        </div>
                      )}
                    </div>
                  </Card>
                </article>
              );
            })}
          </div>
        )}

        <div className="mt-8 flex flex-col items-center gap-3">
          <Button
            asChild
            variant="outline"
            className="h-auto min-h-11 max-w-full gap-2 whitespace-normal rounded-full border-[var(--wf-rule)] bg-transparent px-6 py-3 text-sm font-semibold text-[var(--wf-ink-muted)] transition-colors hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] ui-focus-ring"
          >
            <Link to="/events">
              Lihat semua Jadwal Event
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="text-center text-sm leading-6 text-[var(--wf-ink-muted)]">
            Punya konsep serupa atau beda sama sekali?{' '}
            <a href="#register" className="font-semibold text-[var(--wf-accent)] hover:underline ui-focus-ring">
              {PUBLIC_CTA.label}
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
