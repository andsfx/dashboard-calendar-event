import type { EventItem } from '../types';
import { AlertTriangle, ArrowRight, RefreshCw, X } from 'lucide-react';
import { Button } from '../components/shadcn/button';
import { EventRailCard } from './EventsLandingCards';

type VenueGroup = { key: string; name: string; events: EventItem[] };
type PrimaryVenue = { area: { name: string; description?: string }; events: EventItem[] };

export function EventsErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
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

export interface EventsRailSectionProps {
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
  isFilterActive: boolean;
  qParam: string;
  displayFilteredEvents: EventItem[];
  primaryVenue: PrimaryVenue | null;
  others: EventItem[];
  otherVenueGroups: VenueGroup[];
  venuePosters: Map<string, string>;
  railEvents: EventItem[];
  railRest: EventItem[];
  railOverflow: number;
  railPosters: Map<string, string>;
  onDetail: (ev: EventItem) => void;
  resetFilter: () => void;
}

/** Rail agenda per lokasi — diekstrak dari EventsLandingPage (FE-21). */
export function EventsRailSection({
  isLoading, error, onRetry, isFilterActive, qParam, displayFilteredEvents,
  primaryVenue, others, otherVenueGroups, venuePosters, railEvents, railRest,
  railOverflow, railPosters, onDetail, resetFilter,
}: EventsRailSectionProps) {
  return (
    <section id="featured" className="px-4 py-6 sm:px-6 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-7xl">
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className="h-36 animate-pulse rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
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
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-8">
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
                    <p className="hidden font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] sm:block">
                      {displayFilteredEvents.length} seri acara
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
                      <div className="mb-8 sm:mb-12">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-2 size-3 shrink-0 rounded-full bg-[var(--wf-accent)]"
                              aria-hidden="true"
                            />
                            <div>
                              <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
                                {primaryVenue.area.name}
                              </h3>
                              <p className="mt-1 font-mono text-xs uppercase tracking-[0.08em] text-[var(--wf-ink-muted)] line-clamp-1 sm:line-clamp-none">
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
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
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
                              <div className="mt-3 grid gap-4 sm:mt-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                    {railRest.length} seri acara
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
    </section>
  );
}
