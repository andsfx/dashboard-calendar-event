import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, CalendarDays, MapPin, RefreshCw, FileDown } from 'lucide-react';
import { PhotoAlbum, AnnualTheme } from '../types';
import { fetchAlbums, fetchAnnualThemesPublic } from '../utils/domainApi';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { PublicSiteFooter } from '../components/nav/PublicSiteFooter';
import { Button } from '../components/shadcn/button';
import { Card } from '../components/shadcn/card';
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
  const [hasOpenedExportModal, setHasOpenedExportModal] = useState(false);
  useEffect(() => {
    if (showExportModal) setHasOpenedExportModal(true);
  }, [showExportModal]);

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
    <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>
      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="public-main outline-none">
        {/* Back button */}
        <Link
          to="/"
          className="ui-focus-ring mb-6 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-medium text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>

        {/* Page title */}
        <div className="public-intro flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <RevealSection as="div" className="min-w-0 flex-1" refreshKey={albums.length}>
            <div>
              <h1 className="public-title break-words">
                Galeri event
              </h1>
              <p className="public-lead">
                Dokumentasi event di Metropolitan Mall Bekasi
              </p>
            </div>
          </RevealSection>
          {albums.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowExportModal(true)}
              className="ui-focus-ring inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-normal! rounded-[var(--radius-control)]! bg-[var(--wf-accent)] px-5 py-3 text-sm font-semibold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! sm:w-auto h-auto border-0 active:translate-y-0!"
            >
              <FileDown className="size-4" />
              Ekspor PDF
            </Button>
          )}
        </div>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="public-card animate-pulse gap-0 rounded-3xl py-0 ring-0">
                <div className="aspect-[16/9] bg-[var(--wf-rule)]" />
                <div className="p-5 sm:p-6">
                  <div className="h-4 w-3/4 rounded bg-[var(--wf-rule)]" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-[var(--wf-board-2)]" />
                </div>
              </Card>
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
              className="ui-focus-ring mt-6 inline-flex min-h-11 items-center gap-2 whitespace-normal! rounded-[var(--radius-control)]! bg-[var(--wf-accent)] px-5 py-3 text-sm font-medium text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! h-auto border-0 active:translate-y-0! hover:text-[var(--wf-accent-ink)]!"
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
                  className="mb-6 rounded-[var(--radius-control)] border-l-4 px-5 py-4"
                  style={{
                    borderLeftColor: theme?.color || 'var(--wf-rule-strong)',
                    backgroundColor: theme ? `${theme.color}08` : 'color-mix(in_srgb, var(--wf-rule-strong) 8%, transparent)',
                  }}
                >
                  <h2 className="break-words text-2xl font-bold tracking-tight text-[var(--wf-ink)]">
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
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {groupAlbums.map((album) => (
                    <Link
                      key={album.id}
                      to={`/gallery/${album.slug}`}
                      data-reveal-item
                      className="public-card ui-focus-ring group min-w-0 cursor-pointer overflow-hidden text-left transition-shadow hover:shadow-lg"
                    >
                      {/* Cover image */}
                      <div className="relative aspect-[16/9] overflow-hidden bg-[var(--wf-rule)]">
                        {album.coverPhotoUrl ? (
                          <img
                            src={thumbUrl(album.coverPhotoUrl)}
                            alt={album.name}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105 motion-reduce:transform-none"
                            loading="lazy"
                            width={640}
                            height={360}
                            onError={(e) => { const img = e.currentTarget; img.onerror = null; img.src = album.coverPhotoUrl; }}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[var(--wf-accent-soft)]">
                            <Camera className="h-10 w-10 text-[var(--wf-accent)]" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden="true" />
                      </div>

                      {/* Card body */}
                      <div className="p-5 sm:p-6">
                        <h3 className="break-words text-lg font-bold leading-snug text-[var(--wf-ink)] line-clamp-2">
                          {album.name}
                        </h3>
                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--wf-ink-muted)]">
                          {album.eventDate && (
                            <span className="flex min-w-0 items-start gap-1.5 break-words">
                              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                              {album.eventDate}
                            </span>
                          )}
                          {album.lokasi && (
                            <span className="flex min-w-0 items-start gap-1.5 break-words">
                              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                              {album.lokasi}
                            </span>
                          )}
                          {typeof album.photoCount === 'number' && (
                            <span className="flex items-center gap-1.5">
                              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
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

      <PublicSiteFooter />

      {/* ─── Export PDF Modal ───────────────────────────────── */}
      {hasOpenedExportModal && (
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
