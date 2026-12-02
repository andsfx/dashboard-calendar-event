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

/**
 * Statistik ringkas + aksi halaman. Dirender DUA kali secara sengaja:
 * di kolom kiri hero pada `lg` ke atas, dan di bawah daftar acara pada layar
 * lebih kecil (`EventsLandingPage`). Satu salinan selalu `display:none`
 * lewat `hidden lg:block` / `lg:hidden`, jadi hanya satu yang masuk pohon
 * aksesibilitas dan urutan tab. Tujuannya: di mobile layar pertama tidak
 * dihabiskan untuk statistik dan empat tombol sebelum satu acara pun terlihat
 * (terukur sebelum perubahan: acara pertama baru muncul di y=2238 dari
 * viewport 812).
 */
export function EventsHeroSupport({
  isLoading,
  error,
  displayEvents,
  ongoing,
  upcoming,
  liveEventCount,
  onOpenCalendarSync,
  onOpenExport,
  afterList = false,
}: Omit<EventsHeroSectionProps, 'highlight' | 'highlightPromoUrl' | 'onDetail' | 'onRetry'> & {
  /** Salinan yang dirender DI BAWAH daftar acara: ancor "Jelajahi jadwal"
   *  tidak masuk akal karena targetnya sudah di atas pengguna, jadi aksi
   *  primer bergeser ke niat berikutnya (daftar ikut acara). */
  afterList?: boolean;
}) {
  return (
    <>
      {!isLoading && !error && (
        <dl className="grid max-w-md grid-cols-3 gap-2 sm:gap-3 [&>div]:min-w-0">
          <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
            <dt className="font-mono text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-ink-muted)] sm:text-[11px] sm:tracking-[0.14em]">Seri acara</dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-ink)] sm:text-2xl">{displayEvents.length}</dd>
          </div>
          <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
            <dt className="flex min-w-0 items-center gap-1 font-mono text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-live)] sm:text-[11px] sm:gap-1.5 sm:tracking-[0.14em]">
              <span className="size-1.5 rounded-full bg-[var(--wf-live)]" aria-hidden="true" />
              Berlangsung
            </dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-live)] sm:text-2xl">{ongoing.length}</dd>
          </div>
          <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-2.5 py-3 sm:px-3">
            <dt className="flex min-w-0 items-center gap-1 font-mono text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-[var(--wf-action)] sm:text-[11px] sm:gap-1.5 sm:tracking-[0.14em]">
              <span className="size-1.5 rounded-full bg-[var(--wf-action)]" aria-hidden="true" />
              Mendatang
            </dt>
            <dd className="font-mono mt-1 text-xl font-bold tabular-nums text-[var(--wf-action)] sm:text-2xl">{upcoming.length}</dd>
          </div>
        </dl>
      )}

      {/* Satu aksi primer (solid `--wf-cta`), satu sekunder (outline),
          dua utility (tanpa bingkai). Sebelumnya keempatnya identik: 13px,
          44px, latar board, border 1px — tidak ada jawaban visual untuk
          "langkah berikutnya apa". */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {afterList ? (
          <Link
            to="/daftar"
            className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-cta)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-accent-ink)] shadow-[var(--shadow-card-soft)] transition hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
          >
            Daftar ikut acara
          </Link>
        ) : (
          <a
            href="#featured"
            className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-cta)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-accent-ink)] shadow-[var(--shadow-card-soft)] transition hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
          >
            Jelajahi jadwal
          </a>
        )}
        <a
          href="#calendar"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)] ui-focus-ring"
        >
          <CalendarDays className="size-4" aria-hidden="true" />
          Kalender lengkap
        </a>
        {!afterList && (
          <Link
            to="/daftar"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board)] px-5 py-2.5 text-[13px] font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board-2)] ui-focus-ring"
          >
            Daftar ikut acara
          </Link>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
        <Button
          type="button"
          variant="ghost"
          onClick={onOpenCalendarSync}
          disabled={isLoading}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border-0 bg-transparent px-0 py-2 text-[13px] font-semibold text-[var(--wf-ink-muted)] transition hover:bg-transparent! hover:text-[var(--wf-ink)]! disabled:cursor-not-allowed disabled:opacity-50 ui-focus-ring h-auto! leading-normal active:translate-y-0! disabled:pointer-events-auto!"
        >
          <CalendarPlus className="size-4" aria-hidden="true" />
          Sinkron kalender
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onOpenExport}
          disabled={isLoading || liveEventCount === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border-0 bg-transparent px-0 py-2 text-[13px] font-semibold text-[var(--wf-ink-muted)] transition hover:bg-transparent! hover:text-[var(--wf-ink)]! disabled:cursor-not-allowed disabled:opacity-50 ui-focus-ring h-auto! leading-normal active:translate-y-0! disabled:pointer-events-auto!"
          aria-label="Unduh jadwal event sebagai PDF"
        >
          <Download className="size-4" aria-hidden="true" />
          Unduh brosur PDF
        </Button>
      </div>
    </>
  );
}

export function EventsHeroSection({
  isLoading, error, onRetry, displayEvents, ongoing, upcoming, liveEventCount,
  highlight, highlightPromoUrl, onDetail, onOpenCalendarSync, onOpenExport,
}: EventsHeroSectionProps) {
  return (
        <section className="border-b border-black/5 ">
          {/* Anak grid diurutkan menurut kepentingan pengunjung di mobile:
              judul → kartu acara sorotan → navigasi seksi. Statistik + aksi
              halaman TIDAK di sini untuk layar <lg; keduanya dirender
              `EventsHeroSupport` di bawah daftar acara (lihat
              `EventsLandingPage`), supaya layar pertama tidak habis untuk
              angka dan tombol sebelum satu acara pun terlihat. Di `lg` ke
              atas blok itu kembali ke kolom kiri (baris kedua grid). */}
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10 lg:gap-y-6 lg:py-24">
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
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
            </div>

            <div className="order-2 min-w-0 lg:order-none lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-stretch">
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

            {/* Anchor dalam halaman. Tujuan rute (Daftar/Ajukan/Sponsor) sudah
                ada di panel menu header; menuliskannya lagi di sini membuat
                satu layar memuat dua daftar tujuan yang sama. */}
            <nav className="order-3 flex flex-wrap gap-2 md:hidden" aria-label="Navigasi section">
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

            <div className="hidden min-w-0 lg:col-start-1 lg:row-start-2 lg:block">
              <EventsHeroSupport
                isLoading={isLoading}
                error={error}
                displayEvents={displayEvents}
                ongoing={ongoing}
                upcoming={upcoming}
                liveEventCount={liveEventCount}
                onOpenCalendarSync={onOpenCalendarSync}
                onOpenExport={onOpenExport}
              />
            </div>
          </div>
        </section>

  );
}
