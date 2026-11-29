import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, CalendarDays, MapPin, RefreshCw, FileDown } from 'lucide-react';
import { PhotoAlbum, AnnualTheme } from '../types';
import { fetchAlbums, fetchAnnualThemesPublic } from '../utils/domainApi';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { Button } from '../components/shadcn/button';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
// Modal ekspor dimuat malas: ia memakai ModalWrapper → shadcn Dialog (Radix).
// Impor statis akan menarik Dialog + jsPDF ke halaman PUBLIK ini pada initial
// load, padahal keduanya hanya dipakai saat tombol ekspor ditekan.
const ExportPdfModal = lazy(() =>
  import('../components/modals/ExportPdfModal').then(m => ({ default: m.ExportPdfModal })),
);
import { thumbUrl } from '../utils/imageOptim';

import { usePageMeta } from '../utils/pageMeta';
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

function formatThemeDate(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  const day = d ? parseInt(d) : 0;
  const monthIndex = m ? parseInt(m) - 1 : 0;
  const monthName = MONTH_SHORT[monthIndex] ?? '';
  return `${day} ${monthName} ${y ?? ''}`;
}

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function GalleryIndexPage({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Galeri foto - Metropolitan Mall Bekasi',
    description: 'Galeri foto momen dan kegiatan event di Metropolitan Mall Bekasi.',
  });

  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  const [themes, setThemes] = useState<AnnualTheme[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [showExportModal, setShowExportModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    Promise.all([fetchAlbums(), fetchAnnualThemesPublic()])
      .then(([albumData, themeData]) => {
        if (!cancelled) {
          setAlbums(albumData);
          setThemes(themeData);
        }
      })
      .catch(() => {
        if (!cancelled) { setAlbums([]); setThemes([]); setFetchError(true); }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [retryCount]);

  const groupedByTheme = useMemo(() => {
    const groups: Array<{ theme: AnnualTheme | null; albums: PhotoAlbum[] }> = [];
    const usedAlbumIds = new Set<string>();

    // Sort themes by date_start descending (terbaru di atas)
    const sortedThemes = [...themes].sort((a, b) => b.dateStart.localeCompare(a.dateStart));

    for (const theme of sortedThemes) {
      const themeAlbums = albums.filter(a => {
        if (usedAlbumIds.has(a.id)) return false;
        // Match by theme_id first, then by date range
        if (a.themeId === theme.id) return true;
        if (a.themeId) return false;
        // Auto-match by event_date within theme date range
        if (!a.eventDate) return false;
        return a.eventDate >= theme.dateStart && a.eventDate <= theme.dateEnd;
      });

      if (themeAlbums.length > 0) {
        groups.push({ theme, albums: themeAlbums });
        themeAlbums.forEach(a => usedAlbumIds.add(a.id));
      }
    }

    // "Lainnya" group for unmatched albums
    const unmatched = albums.filter(a => !usedAlbumIds.has(a.id));
    if (unmatched.length > 0) {
      groups.push({ theme: null, albums: unmatched });
    }

    return groups;
  }, [albums, themes]);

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
          to="/"
          className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>

        {/* Page title */}
        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <RevealSection as="div" refreshKey={albums.length}>
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Galeri event
              </h1>
              <p className="mt-2 text-base text-[var(--wf-ink-muted)]">
                Dokumentasi event di Metropolitan Mall Bekasi
              </p>
            </div>
          </RevealSection>
          {albums.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowExportModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] shadow-lg shadow-brand-primary-600/20 transition hover:bg-[var(--wf-accent-hover)]! h-auto border-0 active:translate-y-0!"
            >
              <FileDown className="size-4" />
              Ekspor PDF
            </Button>
          )}
        </div>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-[var(--wf-board)] shadow-sm ">
                <div className="aspect-[16/9] rounded-t-2xl bg-[var(--wf-rule)]" />
                <div className="p-4">
                  <div className="h-4 w-3/4 rounded bg-[var(--wf-rule)]" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-[var(--wf-board-2)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {!isLoading && fetchError && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <RefreshCw className="h-7 w-7 text-red-500 dark:text-red-400" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">
              Gagal memuat data
            </p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">
              Terjadi kesalahan saat memuat album. Periksa koneksi internet kamu.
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

        {/* Empty state */}
        {!isLoading && !fetchError && albums.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <Camera className="h-7 w-7 text-[var(--wf-ink-muted)]" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">
              Belum ada album foto
            </p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">
              Album foto event akan muncul di sini.
            </p>
          </div>
        )}

        {/* Album grid grouped by theme */}
        {!isLoading && albums.length > 0 && (
          <div className="space-y-12">
            {groupedByTheme.map(({ theme, albums: groupAlbums }) => (
              <div key={theme?.id || 'other'}>
                <RevealSection as="div" refreshKey={`${groupAlbums.length}:${groupAlbums[0]?.id ?? ''}`}>
                {/* Theme header */}
                <div
                  className="mb-6 rounded-xl border-l-4 px-5 py-4"
                  style={{
                    borderLeftColor: theme?.color || 'var(--wf-rule-strong)',
                    backgroundColor: theme ? `${theme.color}08` : 'color-mix(in_srgb, var(--wf-rule-strong) 8%, transparent)',
                  }}
                >
                  <h2 className="text-xl font-bold text-[var(--wf-ink)]">
                    {theme?.name || 'Lainnya'}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">
                    {theme
                      ? `${formatThemeDate(theme.dateStart)} sampai ${formatThemeDate(theme.dateEnd)}`
                      : 'Album di luar tema tahunan'
                    }
                    {' · '}{groupAlbums.length} album
                  </p>
                </div>
                </RevealSection>

                {/* Album grid */}
                <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
                  {groupAlbums.map((album) => (
                    <Link
                      key={album.id}
                      to={`/gallery/${album.slug}`}
                      data-reveal-item
                      className="group cursor-pointer overflow-hidden rounded-2xl bg-[var(--wf-board)] text-left shadow-sm transition hover:shadow-lg "
                    >
                      {/* Cover image */}
                      <div className="relative aspect-[16/9] overflow-hidden rounded-t-2xl bg-[var(--wf-rule)]">
                        {album.coverPhotoUrl ? (
                          <img
                            src={thumbUrl(album.coverPhotoUrl)}
                            alt={album.name}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            loading="lazy"
                            onError={(e) => { const img = e.currentTarget; img.onerror = null; img.src = album.coverPhotoUrl; }}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-primary-100 to-brand-primary-200 dark:from-brand-primary-900/40 dark:to-[var(--wf-board-2)]">
                            <Camera className="h-10 w-10 text-[var(--wf-accent)]" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
                      </div>

                      {/* Card body */}
                      <div className="p-3 sm:p-4">
                        <h3 className="text-sm font-semibold leading-snug text-[var(--wf-ink)] line-clamp-2 sm:text-base">
                          {album.name}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                          {album.eventDate && (
                            <span className="flex items-center gap-1">
                              <CalendarDays className="h-3 w-3" />
                              {album.eventDate}
                            </span>
                          )}
                          {album.lokasi && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {album.lokasi}
                            </span>
                          )}
                          {typeof album.photoCount === 'number' && (
                            <span className="flex items-center gap-1">
                              <Camera className="h-3 w-3" />
                              {album.photoCount} foto
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ─── Footer ─────────────────────────────────────────── */}
<footer className="border-t border-[var(--wf-rule)] bg-[var(--wf-page)] px-4 py-8 text-sm text-[var(--wf-ink-muted)] sm:px-6">
        <div className="mx-auto max-w-7xl text-center">
          <p>&copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life</p>
        </div>
      </footer>

      {/* ─── Export PDF Modal ───────────────────────────────── */}
      {showExportModal && (
        <Suspense fallback={null}>
          <ExportPdfModal
            isOpen={showExportModal}
            onClose={() => setShowExportModal(false)}
            albums={albums}
            themes={themes}
          />
        </Suspense>
      )}
    </div>
  );
}
