import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { PUBLIC_CTA } from '../nav/publicNav';
import { ArrowRight, CalendarDays, CheckCircle2, Music, Users } from 'lucide-react';
import heroFallbackImage from '../../assets/landing/hero-fallback.webp';
import heroFallbackImageSm from '../../assets/landing/hero-fallback-800.webp';
import { imgUrl } from '../../utils/imageOptim';
import { formatDateRange } from '../../utils/eventUtils';
import type { EventItem } from '../../types';
import { formatCount, formatStat } from './countFormat';
import { useHeroParallax } from './useHeroParallax';
import { CommunityScheduleError } from './CommunityScheduleError';
import { Button } from '../shadcn/button';
/* Hero prototipe (2026-11-29): dua kolom warm paper, papan foto radius
   kampanye di kanan. Copy mengikuti naskah v4: badge atas memakai metrik
   kumulatif, papan kanan memakai hitungan jadwal harian. */

const focusRing = 'ui-focus-ring';

const HIGHLIGHTS: Array<{ icon: typeof CheckCircle2; label: string }> = [
  { icon: CheckCircle2, label: 'Pilihan area & venue tanpa biaya sewa (sesuai review)' },
  { icon: Music, label: 'Sound system hingga 10.000 watt' },
  { icon: Users, label: 'Terbuka untuk semua komunitas & instansi' },
];

interface CommunityHeroProps {
  heroImageUrl?: string;
  stats?: { completed?: number; organizers?: number; total?: number };
  events?: EventItem[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function CommunityHero({ heroImageUrl, stats, events = [], isLoading = false, error, onRetry }: CommunityHeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const { isStatic: isHeroStatic } = useHeroParallax(heroRef);
  const loadError = isLoading ? null : error;
  const loading = !loadError && (isLoading || stats === undefined);
  // Foto terkonfigurasi menang; varian WebP bawaan menutupi setting kosong.
  const heroImgProps = heroImageUrl
    ? {
        src: imgUrl(heroImageUrl, { w: 1280, q: 78 }),
        srcSet: `
        ${imgUrl(heroImageUrl, { w: 768, q: 74 })} 768w,
        ${imgUrl(heroImageUrl, { w: 1280, q: 78 })} 1280w,
        ${imgUrl(heroImageUrl, { w: 1920, q: 80 })} 1920w
      `,
        sizes: '100vw',
      }
    : {
        src: heroFallbackImage,
        srcSet: `${heroFallbackImageSm} 800w, ${heroFallbackImage} 1600w`,
        sizes: '100vw',
      };

  // Daftar live: ongoing selalu punya tanggal <= hari ini, jadi urut naik =
  // ongoing dulu, baru upcoming terdekat.
  const liveEvents = loading || loadError ? [] : events
    .filter(event => event.status === 'ongoing' || event.status === 'upcoming')
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr))
    .slice(0, 3);
  const ongoingCount = events.filter(event => event.status === 'ongoing').length;
  const now = new Date();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  // Papan kanan: hitungan jadwal harian (tanpa `+`), bukan angka seumur hidup —
  // angka kumulatif milik CommunitySocialProof di bawah hero.
  const metrics: Array<{ label: string; value: number }> = [
    { label: 'Berlangsung', value: ongoingCount },
    { label: 'Mendatang', value: events.filter(event => event.status === 'upcoming').length },
    { label: 'Event bulan ini', value: events.filter(event => event.dateStr.startsWith(monthPrefix)).length },
  ];

  return (
    <>
      <section id="hero" ref={heroRef} className={`bg-[var(--surface-base)]${isHeroStatic ? ' community-hero-static' : ''}`}>
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pt-12 lg:pb-24">
          <div data-hero-copy className="mx-auto min-w-0 max-w-2xl lg:col-span-7 lg:mx-0">
            <p className="community-hero-in inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--wf-accent)] empty:hidden" aria-busy={loading}>
              {loading ? (
                <span className="inline-block h-4 w-36 animate-pulse rounded-full bg-[var(--wf-rule)] motion-reduce:animate-none" aria-hidden="true" />
              ) : !loadError && (
                <>
                  <span className="size-1.5 rounded-full bg-[var(--wf-accent)]" aria-hidden="true" />
                  {formatStat(stats?.completed ?? 0)} Event komunitas sudah digelar di sini
                </>
              )}
            </p>
            <h1 className="community-hero-in mt-5 text-balance text-[clamp(2.5rem,4.8vw,3.75rem)] font-extrabold leading-[1.05] tracking-tight text-[var(--wf-ink)]">
              Bikin acaramu di <strong className="text-[var(--wf-accent)]">venue &amp; area</strong> Metmal Bekasi
            </h1>
            <p className="community-hero-in mt-5 max-w-xl text-lg leading-8 text-[var(--wf-ink-muted)]">
              Pilih area indoor atau outdoor di Metropolitan Mall Bekasi. Dukungan venue dan promosi tanpa biaya sewa tersedia sesuai review tim dan ketersediaan jadwal.
            </p>
            <ul aria-label="Ringkasan fasilitas event" className="community-hero-in mt-6 grid gap-2.5 text-sm leading-6 text-[var(--wf-ink-muted)]">
              {HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-start gap-2.5">
                  <Icon className="mt-1 size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
            <div className="community-hero-in mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Button asChild className={`group h-auto! min-h-11 rounded-full bg-[var(--wf-accent)]! px-7 py-3.5 text-base font-bold text-[var(--wf-accent-ink)]! transition hover:bg-[var(--wf-accent-hover)]! active:scale-[0.98] active:translate-y-0! motion-reduce:active:scale-100 ${focusRing}`}>
                <Link to={PUBLIC_CTA.to}>
                {PUBLIC_CTA.label}
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" className={`h-auto! min-h-11 rounded-full border-[var(--wf-rule-strong)]! bg-transparent! px-7 py-3.5 text-base font-semibold text-[var(--wf-ink)]! transition hover:bg-[var(--wf-board-2)]! active:translate-y-0! ${focusRing}`}>
                <a href="#upcoming-events">
                Intip Jadwal Event
                </a>
              </Button>
            </div>
          </div>

          <aside aria-label="Ringkasan Jadwal Event" className="community-hero-in w-full overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--wf-shadow)] lg:col-span-5">
            <figure className="relative aspect-[4/3] overflow-hidden rounded-t-3xl bg-[var(--surface-warm)]">
              {/* Parallax menggeser lapisan ini yPercent -6..+6 (12% tinggi
                  elemen). Lapisan dibuat 120% tinggi dengan offset -10% supaya
                  pergeseran itu tidak pernah membuka pita latar di dalam frame
                  (sisa aman ~2,8% tinggi frame di kedua ujung). */}
              <div data-hero-media className="absolute inset-x-0 -top-[10%] h-[120%]">
                <img {...heroImgProps} alt="Suasana event komunitas di Metropolitan Mall Bekasi" className="h-full w-full object-cover" width="1600" height="1067" fetchPriority="high" decoding="async" />
              </div>
            </figure>

            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--wf-ink)]">
                  {loadError ? 'Jadwal event' : 'Agenda ramai di Metmal Bekasi'}
                </h2>
                {!loadError && ongoingCount > 0 && (
                  <span className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold text-[var(--wf-ink-muted)]">
                    <span className="size-2 rounded-full bg-[var(--wf-live)]" aria-hidden="true" />
                    Berlangsung
                  </span>
                )}
              </div>
              {!loadError && (
                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-[var(--wf-rule)] pt-4" aria-busy={loading}>
                  {metrics.map(metric => (
                    <div key={metric.label} className="min-w-0">
                      {loading ? (
                        <span className="block h-8 w-12 animate-pulse rounded-md bg-[var(--wf-rule)] motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <p className="font-display text-2xl font-semibold leading-none tabular-nums text-[var(--wf-ink)]">{formatCount(metric.value)}</p>
                      )}
                      <p className="mt-2 text-xs leading-4 text-[var(--wf-ink-muted)]">{metric.label}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-5 border-t border-[var(--wf-rule)] pt-4" aria-busy={loading}>
                {!loadError && <p className="text-sm font-semibold text-[var(--wf-ink)]">Berlangsung &amp; segera hadir</p>}
                {loadError ? (
                  <CommunityScheduleError message={loadError} onRetry={onRetry} />
                ) : loading ? (
                  <>
                    <span className="sr-only">Memuat jadwal event…</span>
                    <ul className="mt-3 space-y-3" aria-hidden="true">
                      {[0, 1].map(index => <li key={index} className="h-10 animate-pulse rounded-md bg-[var(--wf-rule)] motion-reduce:animate-none" />)}
                    </ul>
                  </>
                ) : liveEvents.length > 0 ? (
                  <ul className="mt-3 divide-y divide-[var(--wf-rule)]">
                    {liveEvents.map(event => (
                      <li key={event.id} className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <CalendarDays className="mt-0.5 size-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--wf-ink)]">{event.acara}</p>
                          <p className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">
                            <span className={event.status === 'ongoing' ? 'font-semibold text-[var(--wf-cta)]' : ''}>{event.status === 'ongoing' ? 'Berlangsung' : 'Mendatang'}</span>
                            {' · '}{formatDateRange(event.dateStr, event.dateEnd)}
                            {event.jam ? ` · ${event.jam}` : ''}
                            {(event.eo || event.pic) ? ` · ${event.eo || event.pic}` : ''}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-[var(--wf-ink-muted)]">Belum ada acara hari ini. Intip jadwal minggu depan atau ajukan acaramu.</p>
                )}
              </div>
              {!loadError && (
                <a href="#upcoming-events" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--wf-accent)] hover:underline">
                  Lihat jadwal lengkapnya
                </a>
              )}
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
