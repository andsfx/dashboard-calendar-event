import { useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from '../lib/download';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CalendarPlus, CalendarSync, Check, Download, Link2, MapPin, MessageCircle, RefreshCw, Zap } from 'lucide-react';
import { buildGoogleCalendarUrl, buildIcsBlob, icsFileName } from '../utils/calendarLinks';
import { CalendarSyncDialog } from '../components/events/CalendarSyncDialog';
import { EventPhotoGallery } from '../components/events/EventPhotoGallery';
import { EventDetailContent, getEventAccentColor } from '../components/events/EventDetailContent';
import { EventPosterBanner } from '../components/events/EventPosterBanner';
import { EventTenantParticipationSection } from '../components/events/EventTenantParticipationSection';
import { resolveEventPoster } from '../utils/eventPoster';
import { CategoryBadges } from '../components/ui/CategoryBadges';
import { StatusBadge } from '../components/ui/StatusBadge';
import type { EventItem, PhotoAlbum } from '../types';
import { fetchEventById, fetchAlbums, fetchSurveyStatus, isSurveyPromoted } from '../utils/domainApi';
import { isMultiDayEvent, getEventDuration, isRecurringEvent } from '../utils/eventUtils';
import { usePageMeta } from '../utils/pageMeta';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { Button } from '../components/shadcn/button';

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function EventPublicDetailPage({ isDark, onToggleDark }: Props) {
  const { id } = useParams<{ id: string }>();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isCalendarSyncOpen, setIsCalendarSyncOpen] = useState(false);
  // Album foto dipakai sebagai fallback poster bila event belum punya poster unggahan.
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  /** Status discoverability survey kepuasan — hanya untuk event yang sudah lewat. */
  const [surveyStatus, setSurveyStatus] = useState<{ isActive: boolean; hasConfig: boolean } | null>(null);

  useEffect(() => {
    if (!id) {
      // Parameter kosong: jangan biarkan skeleton berjalan selamanya.
      setEvent(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    setEvent(null);
    fetchEventById(id)
      .then((row) => {
        if (cancelled) return;
        setEvent(row);
      })
      .catch(() => {
        if (!cancelled) {
          setEvent(null);
          setFetchError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [id, retryCount]);

  useEffect(() => {
    let cancelled = false;
    fetchAlbums()
      .then((rows) => { if (!cancelled) setAlbums(rows); })
      .catch(() => { /* fallback opsional — abaikan bila gagal */ });
    return () => { cancelled = true; };
  }, []);

  // Ajakan survei hanya relevan untuk event yang sudah lewat. Status yang gagal
  // dimuat dibiarkan null → aturan legacy-safe menampilkan CTA (tautan lama
  // memang tetap bisa diisi). Hanya penonaktifan eksplisit yang menyembunyikan.
  useEffect(() => {
    if (!event || event.status !== 'past') {
      setSurveyStatus(null);
      return;
    }
    let cancelled = false;
    fetchSurveyStatus(event.id)
      .then((status) => { if (!cancelled) setSurveyStatus(status); })
      .catch(() => { if (!cancelled) setSurveyStatus(null); });
    return () => { cancelled = true; };
  }, [event]);

  // ─── Meta client-side (tab title; OG server-side via api/event-og.js) ───
  const metaDescription = useMemo(() => {
    if (!event) return undefined;
    const parts = [event.tanggal, event.lokasi, event.jam].filter(Boolean);
    return parts.length > 0 ? `${event.acara} - ${parts.join(' · ')} di Metropolitan Mall Bekasi.` : `${event.acara} di Metropolitan Mall Bekasi.`;
  }, [event]);
  usePageMeta({
    title: event ? `${event.acara} - Jadwal event Metropolitan Mall Bekasi` : 'Jadwal event - Metropolitan Mall Bekasi',
    description: metaDescription,
  });

  const shareUrl = typeof window !== 'undefined' && event ? `${window.location.origin}/events/${event.id}` : '';
  const waShareUrl = useMemo(() => {
    if (!event) return '';
    const text = `${event.acara}\n${[event.tanggal, event.jam, event.lokasi].filter(Boolean).join(' · ')}\n${shareUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [event, shareUrl]);

  // Tombol kalender hanya untuk event yang belum lewat (tanggal valid diperiksa util).
  const googleCalendarUrl = useMemo(() => {
    if (!event || event.status === 'past') return null;
    return buildGoogleCalendarUrl(event);
  }, [event]);
  const icsBlobAvailable = useMemo(() => {
    if (!event || event.status === 'past') return false;
    return buildIcsBlob(event) !== null;
  }, [event]);

  const copiedTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => { if (copiedTimerRef.current !== undefined) window.clearTimeout(copiedTimerRef.current); }, []);

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      if (copiedTimerRef.current !== undefined) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const handleDownloadIcs = () => {
    if (!event) return;
    const blob = buildIcsBlob(event);
    if (!blob) return;
    downloadBlob(blob, icsFileName(event));
  };

  const isMultiDay = event ? isMultiDayEvent(event) : false;
  const isRecurring = event ? isRecurringEvent(event) : false;
  const accent = event ? getEventAccentColor(event) : 'var(--brand-tosca)';
  const posterUrl = resolveEventPoster(event, albums);

  return (
    <div className="events-landing min-h-screen overflow-x-clip bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      {/* Header — konsisten EventsLandingPage */}
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>

      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12 outline-none">
        {/* Loading skeleton */}
        {isLoading && (
          <div className="animate-pulse" aria-label="Memuat detail event">
            <div className="mb-3 flex gap-2">
              <div className="h-6 w-24 rounded-full bg-[var(--wf-rule)]" />
              <div className="h-6 w-20 rounded-full bg-[var(--wf-rule)]" />
            </div>
            <div className="mb-6 h-9 w-3/4 rounded-xl bg-[var(--wf-rule)]" />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="h-20 rounded-xl bg-[var(--wf-board-2)]" />
              ))}
            </div>
          </div>
        )}

        {/* Error state */}
        {!isLoading && fetchError && (
          <div role="alert" className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <RefreshCw className="h-7 w-7 text-red-500 dark:text-red-400" aria-hidden="true" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Gagal memuat event</p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">Terjadi kesalahan saat memuat data. Periksa koneksi internet kamu.</p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRetryCount(c => c + 1)}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-medium text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent)]! ui-focus-ring h-auto border-0 rounded-full! active:translate-y-0! hover:text-[var(--wf-accent-ink)]!"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Coba lagi
            </Button>
          </div>
        )}

        {/* 404 state — termasuk draft/internal (fetch sudah exclude) */}
        {!isLoading && !fetchError && !event && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <CalendarDays className="h-7 w-7 text-[var(--wf-ink-muted)]" aria-hidden="true" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Event tidak ditemukan</p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">Event yang kamu cari tidak tersedia atau sudah dihapus.</p>
            <Link
              to="/events"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-medium text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent)] ui-focus-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Jadwal event
            </Link>
          </div>
        )}

        {/* Event detail */}
        {!isLoading && !fetchError && event && (
          <article className="space-y-6">
            {/* Header card */}
            <div
              className="relative overflow-hidden rounded-[2rem] border border-[var(--border-subtle)] bg-[var(--wf-board)] px-5 pb-6 pt-7 shadow-[var(--shadow-card-soft)] sm:px-8  "
              style={{ '--event-color': accent } as React.CSSProperties}
            >
              <div className="absolute top-0 left-0 right-0 h-1" style={{ background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 27%, transparent))` }} />
              <div className="absolute inset-0 opacity-[0.06] dark:opacity-[0.04]" style={{ background: accent }} />

              {posterUrl && (
                <div className="relative -mx-5 -mt-7 mb-5 sm:-mx-8">
                  <EventPosterBanner src={posterUrl} alt={event.acara} eager className="rounded-t-[2rem]" />
                </div>
              )}

              <div className="relative mb-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={event.status} />
                <CategoryBadges categories={event.categories} />
                {event.status === 'ongoing' && (
                  <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Zap className="h-3 w-3" aria-hidden="true" /> Berlangsung
                  </span>
                )}
                {isMultiDay && (
                  <span className="flex items-center gap-1 rounded-full bg-[var(--wf-accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--wf-accent)]">
                    <CalendarDays className="h-3 w-3" aria-hidden="true" /> Rangkaian {getEventDuration(event.dateStr, event.dateEnd)} hari
                  </span>
                )}
                {isRecurring && (
                  <span className="rounded-full bg-[var(--wf-accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--wf-accent)]">
                    Event reguler
                  </span>
                )}
              </div>
              <h1 className="relative font-display text-2xl font-bold leading-tight text-[var(--wf-ink)] sm:text-3xl">
                {event.acara}
              </h1>
              {event.lokasi && (
                <p className="relative mt-2 flex items-center gap-1.5 text-sm text-[var(--wf-ink-muted)]">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {event.lokasi}
                </p>
              )}
            </div>

            {/* Detail body — shared dengan modal */}
            <EventDetailContent event={event} isAdmin={false} />

            {/* Share row */}
            <div className="flex flex-wrap items-center gap-2.5">
              {waShareUrl && (
                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-5 py-2.5 text-sm font-semibold text-green-700 transition hover:bg-green-100 active:scale-95 dark:border-green-900/50 dark:bg-green-900/20 dark:text-green-300 dark:hover:bg-green-900/40 ui-focus-ring"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Bagikan via WhatsApp
                </a>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-2 rounded-full border border-black/10! bg-[var(--wf-board)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! active:scale-95 ui-focus-ring h-auto rounded-full! active:translate-y-0! hover:text-[var(--wf-ink-muted)]!"
              >
                {copied ? <Check className="size-4 text-emerald-500" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
                {copied ? 'Tautan tersalin' : 'Salin tautan'}
              </Button>
              {googleCalendarUrl && (
                <a
                  href={googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-5 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 active:scale-95 dark:border-blue-900/50 dark:bg-blue-900/20 dark:text-blue-300 dark:hover:bg-blue-900/40 ui-focus-ring"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  Google Calendar
                </a>
              )}
              {icsBlobAvailable && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-2 rounded-full border border-black/10! bg-[var(--wf-board)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! active:scale-95 ui-focus-ring h-auto rounded-full! active:translate-y-0! hover:text-[var(--wf-ink-muted)]!"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Unduh .ics
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsCalendarSyncOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-black/10! bg-[var(--wf-board)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! active:scale-95 ui-focus-ring h-auto rounded-full! active:translate-y-0! hover:text-[var(--wf-ink-muted)]!"
              >
                <CalendarSync className="size-4" aria-hidden="true" />
                Ikuti semua jadwal
              </Button>
            </div>

            {/* Survey CTA untuk event past */}
            {event.status === 'past' && isSurveyPromoted(surveyStatus) && (
              <Link
                to={`/survey/${event.id}`}
                className="flex items-center gap-3 rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] p-3.5 transition hover:bg-[var(--wf-accent-soft)]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--wf-accent-soft)]">
                  <Check className="h-4 w-4 text-[var(--wf-accent)]" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--wf-accent)]">Isi survei kepuasan</p>
                  <p className="text-[11px] text-[var(--wf-accent)]">Bantu kami meningkatkan kualitas layanan</p>
                </div>
                <span className="shrink-0 rounded-lg bg-[var(--wf-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--wf-accent-ink)]">Isi survei</span>
              </Link>
            )}

            {event.status === 'past' && surveyStatus?.hasConfig === true && surveyStatus.isActive === false && (
              <p className="rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-3.5 py-3 text-xs text-[var(--wf-ink-muted)]">
                Survei kepuasan untuk event ini sedang tidak dibuka.
              </p>
            )}

            {/* Foto event (read-only) */}
            <div className="rounded-[1.5rem] border border-[var(--border-subtle)] bg-[var(--wf-board)] p-4  ">
              <EventPhotoGallery eventId={event.id} canUpload={false} />
            </div>

            {/* Tenant di event ini — booth & voucher approved (fitur partisipasi tenant) */}
            <EventTenantParticipationSection eventId={event.id} isPast={event.status === 'past'} />

            <div className="flex justify-center pt-2">
              <Link
                to="/events"
                className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-[var(--wf-board)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)] ui-focus-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Jadwal event
              </Link>
            </div>
          </article>
        )}
      </main>

      <CalendarSyncDialog
        isOpen={isCalendarSyncOpen}
        onClose={() => setIsCalendarSyncOpen(false)}
      />
    </div>
  );
}
