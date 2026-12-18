import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, Camera, Globe, Maximize2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PhotoAlbum } from '../../types';
import { RevealSection } from './CommunityRevealPrimitives';
import { PhotoLightbox } from '../media/PhotoLightbox';
import { Button } from '../shadcn/button';
import { thumbUrl } from '../../utils/imageOptim';
import { createIntersectionObserver } from '../../utils/intersectionObserver';
import { formatDateRange } from '../../utils/eventUtils';
import { parseInstagramEmbedUrl, type InstagramEmbedTarget } from '../../utils/safeUrl';

const focusRing = 'ui-focus-ring';

interface CachedInstagramPost {
  shortCode?: string;
  postUrl?: string;
  imageUrl?: string;
  cachedImageUrl?: string;
  caption?: string;
}

function SkeletonGalleryAlbums() {
  return (
    <div className="mx-auto max-w-7xl">
      <div className="max-w-2xl">
        <div className="h-10 w-72 max-w-full rounded-lg bg-[var(--wf-rule)]" />
        <div className="mt-4 h-4 w-96 max-w-full rounded bg-[var(--wf-rule)]" />
      </div>
      <div className="mt-10 grid grid-cols-2 gap-6 sm:mt-14 lg:grid-cols-3">
        {[...Array(3)].map((_, i) => (
          <div key={i}>
            <div className="aspect-[4/3] rounded-[var(--radius-card-lg)] bg-[var(--wf-rule)]" />
            <div className="mt-4 h-4 w-3/4 rounded bg-[var(--wf-rule)]" />
            <div className="mt-2 h-3 w-1/2 rounded bg-[var(--wf-board)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

function LazyInstagramEmbed({ target }: { target: InstagramEmbedTarget }) {
  const [isVisible, setIsVisible] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = createIntersectionObserver(
      (entries) => { const entry = entries[0]; if (entry?.isIntersecting) { setIsVisible(true); observer?.disconnect(); } },
      { rootMargin: '200px' }
    );
    // No IntersectionObserver: load the embed immediately rather than never.
    if (!observer) {
      setIsVisible(true);
      return;
    }
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load Instagram embed script when visible
  useEffect(() => {
    if (!isVisible) return;
    const existing = document.querySelector('script[src*="instagram.com/embed"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.instagram.com/embed.js';
      script.async = true;
      document.body.appendChild(script);
    } else if (window.instgrm) {
      window.instgrm.Embeds.process();
    }
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible || hasError) return;
    const timer = setTimeout(() => setTimedOut(true), 10000);
    return () => clearTimeout(timer);
  }, [isVisible, hasError]);

  return (
    <div ref={containerRef} className="min-h-[350px] overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)]">
      {!isVisible ? (
        <div className="flex h-[350px] items-center justify-center" role="status" aria-label="Memuat konten Instagram">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--wf-rule)] border-t-[var(--brand-tosca)] motion-reduce:animate-none" />
        </div>
      ) : hasError || timedOut ? (
        <a
          href={target.safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex h-[350px] flex-col items-center justify-center gap-3 text-sm text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)] ${focusRing}`}
        >
          <Globe className="h-8 w-8 text-[var(--wf-accent)]" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5">Lihat di Instagram <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
        </a>
      ) : (
        <div className="relative">
          <iframe
            src={target.embedSrc}
            sandbox="allow-scripts allow-same-origin allow-popups"
            referrerPolicy="no-referrer"
            className="h-[480px] w-full md:h-[520px]"
            style={{ maxWidth: '100%' }}
            title="Instagram post"
            loading="lazy"
            onError={() => setHasError(true)}
          />
        </div>
      )}
    </div>
  );
}

/* ─── Cached Instagram card (no external embeds) ────────── */
function InstagramCachedCard({ post }: { post: CachedInstagramPost }) {
  const [imgFailed, setImgFailed] = useState(false);
  const imgSrc = post.cachedImageUrl || post.imageUrl;
  return (
    <a
      href={post.postUrl || 'https://instagram.com/metmalbekasi'}
      target="_blank"
      rel="noopener noreferrer"
      className={`group block min-w-0 rounded-[var(--radius-card-lg)] ${focusRing}`}
    >
      <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-card-lg)] bg-[var(--wf-rule)]">
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={post.caption ? '' : 'Instagram post'}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[var(--wf-board)]">
            <Globe className="h-10 w-10 text-[var(--wf-accent)]" aria-hidden="true" />
          </div>
        )}
      </div>
      {post.caption && (
        <div className="mt-4">
          <p className="line-clamp-2 text-sm leading-6 text-[var(--wf-ink-muted)]">{post.caption}</p>
        </div>
      )}
    </a>
  );
}

/* ─── Fallback Instagram card ──────────────────────────── */
function InstagramFallbackCard({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-[var(--wf-accent)] underline-offset-4 hover:underline ${focusRing}`}
    >
      <Globe className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>Lihat di Instagram @metmalbekasi</span>
    </a>
  );
}


interface Props {
  albums: PhotoAlbum[];
  instagramPosts?: string[];
  cachedIgPosts?: CachedInstagramPost[];
  isLoading?: boolean;
}

export function CommunityGallery({ albums, instagramPosts, cachedIgPosts = [], isLoading = false }: Props) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const visibleAlbums = albums.slice(0, 3);
  const photoAlbums = visibleAlbums.filter(album => Boolean(album.coverPhotoUrl));
  const lightboxPhotos = photoAlbums.map(album => ({
    url: album.coverPhotoUrl,
    caption: album.name,
    eventDate: album.eventDate ? formatDateRange(album.eventDate) : undefined,
  }));

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);
  const showPreviousPhoto = useCallback(() => {
    setLightboxIndex(index => index !== null && index > 0 ? index - 1 : index);
  }, []);
  const showNextPhoto = useCallback(() => {
    setLightboxIndex(index => index !== null && index < lightboxPhotos.length - 1 ? index + 1 : index);
  }, [lightboxPhotos.length]);

  if (isLoading) {
    return (
      <section id="gallery" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
        <SkeletonGalleryAlbums />
      </section>
    );
  }

  return (
    <section id="gallery" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <RevealSection as="div" className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[var(--wf-ink)]">
            Intip serunya acara yang sudah jalan
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
            Dokumentasi kegiatan komunitas dan momen seru di Metropolitan Mall Bekasi.
          </p>
        </RevealSection>

        {albums.length > 0 && (
          <div className="mt-10 sm:mt-14">
            <div className="mb-6 flex items-center gap-3">
              <h3 className="text-xs font-bold tracking-wide text-[var(--wf-ink-muted)]">Dokumentasi event</h3>
              <div className="h-px flex-1 bg-[var(--wf-rule)]" />
            </div>
            <div className="grid grid-cols-2 gap-6 lg:grid-cols-3">
              {visibleAlbums.map(album => {
                const photoIndex = photoAlbums.findIndex(photoAlbum => photoAlbum.id === album.id);
                return (
                  <article key={album.id} className="min-w-0" data-reveal-item>
                    {album.coverPhotoUrl ? (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => { if (photoIndex >= 0) setLightboxIndex(photoIndex); }}
                        aria-label={`Lihat foto album ${album.name}`}
                        className={`group relative h-auto! min-h-11 w-full overflow-hidden rounded-[var(--radius-card-lg)]! bg-[var(--wf-rule)]! p-0! hover:bg-[var(--wf-rule)]! active:translate-y-0! ${focusRing}`}
                      >
                        <span className="block aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card-lg)]">
                          <img src={thumbUrl(album.coverPhotoUrl)} alt={album.name} className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none" loading="lazy" />
                        </span>
                        <span className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--wf-board)] text-[var(--wf-ink)]" aria-hidden="true">
                          <Maximize2 className="h-5 w-5" />
                        </span>
                      </Button>
                    ) : (
                      <div className="flex aspect-[4/3] items-center justify-center rounded-[var(--radius-card-lg)] bg-[var(--wf-board)] text-[var(--wf-accent)]">
                        <Camera className="h-8 w-8" aria-hidden="true" />
                      </div>
                    )}
                    <div className="mt-4">
                      <h3 className="text-base font-semibold leading-6 text-[var(--wf-ink)]">
                        <Link to={`/gallery/${album.slug}`} className={`rounded-sm underline-offset-4 hover:text-[var(--wf-accent)] hover:underline ${focusRing}`}>
                          {album.name}
                        </Link>
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                        {album.eventDate && <span>{formatDateRange(album.eventDate)}</span>}
                        {typeof album.photoCount === 'number' && album.photoCount > 0 && (
                          <span>{album.eventDate ? '· ' : ''}{album.photoCount} foto</span>
                        )}
                      </div>
                      <Link to={`/gallery/${album.slug}`} className={`mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--wf-accent)] underline-offset-4 hover:underline ${focusRing}`}>
                        Lihat foto <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-8">
              <Link
                to="/gallery"
                className={`inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--wf-rule)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-ink)] transition hover:bg-[var(--wf-board)] ${focusRing}`}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Lihat semua galeri
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        <div className={albums.length > 0 ? 'mt-14 sm:mt-16' : 'mt-10 sm:mt-14'}>
          <h3 className="mb-6 text-lg font-semibold text-[var(--wf-ink)]">Instagram</h3>

          {cachedIgPosts.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {cachedIgPosts.map((post) => (
                <InstagramCachedCard key={post.shortCode || post.postUrl} post={post} />
              ))}
            </div>
          ) : instagramPosts && instagramPosts.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {instagramPosts.map((url, idx) => {
                const target = parseInstagramEmbedUrl(url);
                if (!target) {
                  return <InstagramFallbackCard key={`fallback-${idx}`} url="https://instagram.com/metmalbekasi" />;
                }
                return <LazyInstagramEmbed key={`${target.embedSrc}-${idx}`} target={target} />;
              })}
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <InstagramFallbackCard url="https://instagram.com/metmalbekasi" />
            </div>
          )}

          <div className="mt-8">
            <a
              href="https://instagram.com/metmalbekasi"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--wf-accent)] underline-offset-4 hover:underline ${focusRing}`}
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              Ikuti @metmalbekasi
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
      {lightboxIndex !== null && lightboxPhotos.length > 0 && (
        <PhotoLightbox
          photos={lightboxPhotos}
          currentIndex={lightboxIndex}
          onClose={closeLightbox}
          onPrev={showPreviousPhoto}
          onNext={showNextPhoto}
        />
      )}
    </section>
  );
}
