import type { EventItem } from '../types';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, Download } from 'lucide-react';
import { Button } from '../components/shadcn/button';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { HighlightEventCard } from './EventsLandingCards';
import { EventsErrorState } from './EventsRailSection';

export interface EventsHeroSectionProps {
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
  displayEvents: EventItem[];
  ongoing: EventItem[];
  upcoming: EventItem[];
  liveEventCount: number;
  highlight: EventItem | null;
  highlightPromoUrl: string;
  onDetail: (ev: EventItem) => void;
  onOpenCalendarSync: () => void;
  onOpenExport: () => void;
}

export function EventsHeroSection({
  isLoading, error, onRetry, displayEvents, ongoing, upcoming, liveEventCount,
  highlight, highlightPromoUrl, onDetail, onOpenCalendarSync, onOpenExport,
}: EventsHeroSectionProps) {
  return (
        <section className="border-b border-black/5 ">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch lg:gap-10 lg:py-24">
            <div className="flex min-w-0 flex-col justify-center">
              <RevealSection>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--wf-accent)]">
                Metropolitan Mall Bekasi
              </p>
              <h1 className="font-display mt-3 max-w-xl text-[clamp(2rem,5vw,3.25rem)] font-bold leading-[1.08] tracking-tight text-[var(--wf-ink)]">
                Jadwal event
              </h1>
              <p className="mt-4 max-w-md text-base leading-8 text-[var(--wf-ink-muted)]">
                Jadwal event yang sedang berlangsung dan akan datang di Metropolitan Mall Bekasi.
              </p>
              </RevealSection>

              {!isLoading && !error && (
                <dl className="mt-8 grid max-w-md grid-cols-3 gap-2 sm:gap-3 [&>div]:min-w-0">
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="font-mono text-[9px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-ink-muted)] sm:text-[10px] sm:tracking-[0.14em]">Total event</dt>
                    <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-ink)] sm:text-2xl">{displayEvents.length}</dd>
                  </div>
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="flex min-w-0 items-center gap-1 font-mono text-[9px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-live)] sm:text-[10px] sm:gap-1.5 sm:tracking-[0.14em]">
                      <span className="size-1.5 rounded-full bg-[var(--wf-live)]" aria-hidden="true" />
                      Berlangsung
                    </dt>
                    <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-live)] sm:text-2xl">{ongoing.length}</dd>
                  </div>
                  <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
                    <dt className="flex min-w-0 items-center gap-1 font-mono text-[9px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-action)] sm:text-[10px] sm:gap-1.5 sm:tracking-[0.14em]">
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
                  onClick={onOpenCalendarSync}
                  disabled={isLoading}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board)]! px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)]! disabled:cursor-not-allowed disabled:opacity-50 ui-focus-ring h-auto! rounded-full! leading-normal active:translate-y-0! disabled:pointer-events-auto! hover:text-[var(--wf-ink)]!"
                >
                  <CalendarPlus className="size-4" aria-hidden="true" />
                  Sinkron kalender
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onOpenExport}
                  disabled={isLoading || liveEventCount === 0}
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
        </section>

  );
}
