import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CalendarDays, MapPin, RefreshCw } from 'lucide-react';
import { PhotoAlbum, EventPhoto } from '../types';
import { fetchAlbumBySlug } from '../utils/domainApi';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { Button } from '../components/shadcn/button';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { usePageMeta } from '../utils/pageMeta';
import { PhotoLightbox } from '../components/media/PhotoLightbox';
import { gridUrl } from '../utils/imageOptim';

/* ─── Props ───────────────────────────────────────────────── */
interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function GalleryAlbumPage({ isDark, onToggleDark }: Props) {
  const { slug } = useParams<{ slug: string }>();

  const [album, setAlbum] = useState<PhotoAlbum | null>(null);
  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  usePageMeta({
    title: album ? `${album.name} - Galeri Metropolitan Mall Bekasi` : 'Galeri foto - Metropolitan Mall Bekasi',
    description: album?.description || 'Galeri foto momen dan kegiatan event di Metropolitan Mall Bekasi.',
  });
  useEffect(() => {
    setLightboxIndex(null);
    if (!slug) {
      // Parameter kosong: jangan biarkan skeleton berjalan selamanya.
      setAlbum(null);
      setPhotos([]);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    fetchAlbumBySlug(slug)
      .then((result) => {
        if (cancelled) return;
        if (result) {
          setAlbum(result.album);
          setPhotos(result.photos);
        } else {
          setAlbum(null);
          setPhotos([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAlbum(null);
          setPhotos([]);
          setFetchError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug, retryCount]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (lightboxIndex !== null) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [lightboxIndex]);

  const notFound = !isLoading && !album && !fetchError;

  return (
    <div className="min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>
      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 outline-none">
        {/* Back button */}
        <Link
          to="/gallery"
          className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke galeri
        </Link>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="animate-pulse">
            <div className="mb-2 h-8 w-2/3 rounded bg-[var(--wf-rule)]" />
            <div className="mb-1 h-4 w-1/3 rounded bg-[var(--wf-board-2)]" />
            <div className="mb-8 h-4 w-1/2 rounded bg-[var(--wf-board-2)]" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="aspect-[4/3] rounded-xl bg-[var(--wf-rule)]" />
              ))}
            </div>
          </div>
        )}

        {/* Error state */}
        {!isLoading && fetchError && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <RefreshCw className="h-7 w-7 text-red-500 dark:text-red-400" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">
              Gagal memuat album
            </p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">
              Terjadi kesalahan saat memuat data. Periksa koneksi internet kamu.
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRetryCount(c => c + 1)}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-medium text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent)]! h-auto border-0 rounded-full! active:translate-y-0! hover:text-[var(--wf-accent-ink)]!"
            >
              <RefreshCw className="size-4" />
              Coba lagi
            </Button>
          </div>
        )}

        {/* 404 state */}
        {notFound && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <Camera className="h-7 w-7 text-[var(--wf-ink-muted)]" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">
              Album tidak ditemukan
            </p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">
              Album yang kamu cari tidak tersedia atau sudah dihapus.
            </p>
            <Link
              to="/gallery"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-medium text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke galeri
            </Link>
          </div>
        )}

        {/* Album detail */}
        {!isLoading && album && (
          <div>
            <RevealSection as="div" refreshKey={`${album.id}:${photos.length}`}>
            {/* Album header */}
            <div className="mb-8">
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {album.name}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--wf-ink-muted)]">
                {album.eventDate && (
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4" />
                    {album.eventDate}
                  </span>
                )}
                {album.lokasi && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    {album.lokasi}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Camera className="h-4 w-4" />
                  {photos.length} foto
                </span>
              </div>
              {album.description && (
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--wf-ink-muted)]">
                  {album.description}
                </p>
              )}
            </div>
            </RevealSection>

            {/* Photo grid */}
            {photos.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Camera className="h-10 w-10 text-[var(--wf-rule-strong)]" />
                <p className="mt-3 text-sm text-[var(--wf-ink-muted)]">
                  Belum ada foto di album ini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                {photos.map((photo, idx) => (
                  <Button
                    key={photo.id}
                    type="button"
                    variant="ghost"
                    onClick={() => setLightboxIndex(idx)}
                    data-reveal-item
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[var(--wf-rule)]! bg-[var(--wf-board)] text-left flex! h-auto gap-0! p-0! whitespace-normal! items-stretch hover:bg-[var(--wf-board)]! active:translate-y-0!"
                  >
                    <div className="relative aspect-[4/3] shrink-0 overflow-hidden bg-[var(--wf-rule)]">
                      <img
                        src={gridUrl(photo.url)}
                        alt={photo.caption}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        onError={(e) => { const img = e.currentTarget; img.onerror = null; img.src = photo.url; }}
                      />
                      {/* Scrim on hover only; caption sits below the image (9.F) */}
                      <div className="absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/25" aria-hidden="true" />
                    </div>
                    <div className="p-3 sm:p-4">
                      <p className="text-sm font-semibold text-[var(--wf-ink)] line-clamp-2">{photo.caption}</p>
                      {photo.eventDate && <p className="mt-0.5 text-xs text-[var(--wf-ink-muted)]">{photo.eventDate}</p>}
                    </div>
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ─── Footer ─────────────────────────────────────────── */}
<footer className="border-t border-[var(--wf-rule)] bg-[var(--wf-page)] px-4 py-8 text-sm text-[var(--wf-ink-muted)] sm:px-6">
        <div className="mx-auto max-w-7xl text-center">
          <p>&copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life</p>
        </div>
      </footer>

      {/* ─── Lightbox ───────────────────────────────────────── */}
      {lightboxIndex !== null && photos.length > 0 && (
        <PhotoLightbox
          photos={photos}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onPrev={() => setLightboxIndex((prev) => prev !== null ? (prev - 1 + photos.length) % photos.length : 0)}
          onNext={() => setLightboxIndex((prev) => prev !== null ? (prev + 1) % photos.length : 0)}
        />
      )}
    </div>
  );
}
