import { useEffect, useRef, useState } from 'react';
import { createIntersectionObserver } from '../utils/intersectionObserver';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiGet } from '../lib/rest';
import { EventItem, PhotoAlbum, EventArea } from '../types';
import { filterUpcomingForMonth } from '../components/community/upcomingFilter';
import mallLogo from '../assets/brand/LOGOMETMAL2016-01.svg';
import { CommunityHero } from '../components/community/CommunityHero';
import { CommunityBenefits } from '../components/community/CommunityBenefits';
import { CommunitySponsor, type PromotionPost } from '../components/community/CommunitySponsor';
import { CommunityFacilities } from '../components/community/CommunityFacilities';
import { CommunityEventAreas } from '../components/community/CommunityEventAreas';
import { CommunitySteps } from '../components/community/CommunitySteps';
import { CommunityRegistrationForm } from '../components/community/CommunityRegistrationForm';
import { CommunityFAQ } from '../components/community/CommunityFAQ';
import { CommunitySocialProof } from '../components/community/CommunitySocialProof';
import { CommunityUpcomingEvents } from '../components/community/CommunityUpcomingEvents';
import { CommunityGallery } from '../components/community/CommunityGallery';
import { CommunityNews } from '../components/community/CommunityNews';
import { CommunityContact } from '../components/community/CommunityContact';
import { usePageMeta } from '../utils/pageMeta';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { COMMUNITY_SECTION_LINKS } from '../components/nav/publicNav';
import { MARCOMM_WHATSAPP, OFFICE_PHONE } from '../constants/sop';
import { Button } from '../components/shadcn/button';
import type { CommunityStats } from '../components/community/communityStats';

function LogoMark({ className = '' }: { className?: string }) {
  return <img src={mallLogo} alt="Metropolitan Mall Bekasi" className={className} />;
}


interface CommunityLandingProps {
  isDark: boolean;
  onToggleDark: () => void;
  instagramPosts?: string[];
  events?: EventItem[];
  onEventDetail?: (ev: EventItem) => void;
  heroImageUrl?: string;
  albums?: PhotoAlbum[];
  areas?: EventArea[];
  isLoading?: boolean;
  /** Pesan galat fetch jadwal; bila terisi, section jadwal merender status error + aksi coba lagi. */
  error?: string | null;
  /** Dipanggil tombol "Coba lagi" pada status error (di-wire ke refreshEvents). */
  onRetry?: () => void;
  stats?: CommunityStats;
}

export function CommunityLandingPage({ isDark, onToggleDark, instagramPosts, events = [], onEventDetail, heroImageUrl, albums = [], areas = [], isLoading = false, error = null, onRetry, stats }: CommunityLandingProps) {
  usePageMeta({
    title: 'Venue Event Gratis & Jadwal Acara - Metropolitan Mall Bekasi',
    description: 'Bikin acaramu di venue dan area gratis Metropolitan Mall Bekasi. Cek jadwal event terbaru dan ajukan konsep acaramu di sini.',
  });
  const [cachedIgPosts, setCachedIgPosts] = useState<PromotionPost[]>([]);
  const [isLoadingIgPosts, setIsLoadingIgPosts] = useState(true);
  const [hasIgError, setHasIgError] = useState(false);
  /** CTA lengket di ponsel tampil setelah hero terlewati. */
  const [showMobileCta, setShowMobileCta] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    // GET /api/v1/instagram → data: { posts } (cache publik site_settings).
    apiGet<{ posts: PromotionPost[] }>('/instagram')
      .then(data => {
        if (cancelled) return;
        if (Array.isArray(data?.posts) && data.posts.length > 0) {
          setCachedIgPosts(data.posts);
        }
      })
      .catch(() => { if (!cancelled) setHasIgError(true); })
      .finally(() => { if (!cancelled) setIsLoadingIgPosts(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const target = sentinelRef.current;
    if (!target) return;

    const observer = createIntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setShowMobileCta(!entry.isIntersecting);
        });
      },
      { threshold: 0.1 }
    );

    // No IntersectionObserver: keep the sticky CTA reachable rather than
    // silently disappearing.
    if (!observer) {
      setShowMobileCta(true);
      return;
    }

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // Tampilkan hanya event di bulan aktif (bulan berjalan), bukan semua event mendatang.
  // P0-3: ongoing selalu tampil; fallback ke event terdekat bila bulan berjalan kosong.
  const now = new Date();
  const activeMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const featuredUpcomingEvents = filterUpcomingForMonth(events, activeMonthKey);

  return (
    <div className="community-landing min-h-screen overflow-x-clip bg-[var(--wf-page)] selection:bg-[color-mix(in_srgb,var(--brand-tosca)_20%,white)] selection:text-[var(--brand-tosca-dark)] dark:selection:bg-[color-mix(in_srgb,var(--brand-tosca)_35%,black)] dark:selection:text-white">
      <a
        href="#register"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke formulir pengajuan event
      </a>
      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} primaryNavigation="sections" sectionLinks={COMMUNITY_SECTION_LINKS} />
      <main id="konten-utama" tabIndex={-1} className="pb-20 sm:pb-0 outline-none">
        <CommunityHero heroImageUrl={heroImageUrl} stats={stats} events={events} isLoading={isLoading} />
        {/* Sentinel CTA lengket: tepat di ujung hero, bukan top-0 dan bukan akhir
            halaman. Saat hero terlewati, CTA ponsel muncul; selama hero terlihat,
            CTA tidak menutupinya. */}
        <div ref={sentinelRef} className="h-px w-px" aria-hidden="true" />
        <CommunitySocialProof totalCompleted={stats?.completed} totalOrganizers={stats?.organizers} isLoading={isLoading} />
        <CommunityUpcomingEvents events={featuredUpcomingEvents} albums={albums} onDetail={onEventDetail} isLoading={isLoading} error={error} onRetry={onRetry} />
        <CommunityBenefits />
        <CommunityFacilities />
        <CommunitySponsor posts={cachedIgPosts} isLoading={isLoadingIgPosts} hasError={hasIgError} />
        {/* Anchor `#areas` harus stabil: CommunityEventAreas mengembalikan null
            saat tidak ada area aktif, sehingga link nav "Area & Fasilitas" jadi
            anchor mati. Wrapper ini selalu membawa id + scroll offset; saat
            section benar-benar dirender, anchor resolve ke wrapper (bukan dobel id). */}
        <div id="areas" tabIndex={-1} className="scroll-mt-28 outline-none">
          <CommunityEventAreas areas={areas} isLoading={isLoading} />
        </div>
        <CommunitySteps />
        <CommunityFAQ />
        <CommunityGallery albums={albums} instagramPosts={instagramPosts} cachedIgPosts={cachedIgPosts} isLoading={isLoading} />
        <CommunityNews />
        <CommunityRegistrationForm />
        <CommunityContact />
        <section className="community-final-cta px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-wrap items-center justify-between gap-8">
              <div className="max-w-[42rem]">
                <h3 className="font-display text-2xl font-bold leading-tight text-white sm:text-3xl">Punya ide acara seru?</h3>
                <p className="mt-3 text-base leading-7">
                  Yuk, wujudkan kegiatan komunitas, kampus, bisnis, atau instansi kamu di Metropolitan Mall Bekasi.
                </p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
                <Button asChild className="h-auto! min-h-11 whitespace-normal rounded-[var(--radius-control)] bg-white! px-5 py-3 text-sm font-bold text-[var(--surface-deep)]! hover:bg-white/90! ui-focus-ring">
                  <Link to="#register">
                    Ajukan acaramu
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-auto! min-h-11 whitespace-normal rounded-[var(--radius-control)] border-white/60! bg-transparent! px-5 py-3 text-sm font-semibold text-white! hover:bg-white/10! ui-focus-ring">
                  <a href={MARCOMM_WHATSAPP.andy} target="_blank" rel="noopener noreferrer">WhatsApp Andy</a>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {showMobileCta && (
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--wf-rule)] bg-[var(--wf-board)]/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:hidden">
            <Link
              to="/daftar"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold whitespace-nowrap text-[var(--wf-accent-ink)] shadow-lg hover:bg-[var(--wf-accent-hover)]"
            >
              Ajukan event
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </main>
      <footer className="community-footer px-4 pt-16 pb-28 sm:px-6 sm:pb-16 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-3">
          <div>
            <LogoMark className="h-auto w-[102px] rounded-lg bg-white p-2" />
            <p className="mt-5 text-sm font-medium">
              &copy; {new Date().getFullYear()} Metropolitan Mall Bekasi
            </p>
          </div>
          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-white">Metropolitan Mall Bekasi</h3>
            <a href="tel:+62218855555;ext=214" className="mt-3 flex min-h-11 w-fit items-center rounded-sm text-sm hover:underline ui-focus-ring">{OFFICE_PHONE}</a>
            <a href="mailto:marketing@malmetropolitan.com" className="flex min-h-11 w-fit max-w-full items-center break-all rounded-sm text-sm hover:underline ui-focus-ring">marketing@malmetropolitan.com</a>
          </div>
          <nav aria-label="Navigasi footer" className="flex flex-col items-start gap-1">
            {COMMUNITY_SECTION_LINKS.map(link => (
              <a key={link.href} href={link.href} className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold hover:underline ui-focus-ring">{link.label}</a>
            ))}
            <Link to="/daftar" className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-white hover:underline ui-focus-ring">Ajukan event</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
