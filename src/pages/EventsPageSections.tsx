import type { EventItem, HolidayItem, EventArea } from '../types';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CalendarView } from '../components/views/CalendarView';
import { EventsErrorState } from './EventsRailSection';

export function EventsCalendarSection({
  isLoading, error, onRetry, filteredEvents, areas, holidays, onDetail,
}: {
  isLoading: boolean;
  error: string | null;
  onRetry?: () => void;
  filteredEvents: EventItem[];
  areas: EventArea[];
  holidays: HolidayItem[];
  onDetail: (ev: EventItem) => void;
}) {
  return (
        <section id="calendar" tabIndex={-1} className="border-t border-black/5 bg-[var(--wf-board)]/50 px-4 py-16 outline-none   sm:px-6 sm:py-24 lg:py-32">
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
        </section>

  );
}

export function EventsCtaSection() {
  return (
        <section className="border-t border-black/5 py-14 sm:py-16 ">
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
        </section>
  );
}

export function EventsFooter() {
  return (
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
  );
}
