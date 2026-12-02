import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Loader2, MapPin } from 'lucide-react';
import { Skeleton } from '../shadcn/skeleton';
import { Button } from '../shadcn/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../shadcn/empty';
import type { AreaPhoto, EventArea } from '../../types';
import { RevealSection } from './CommunityRevealPrimitives';
import { PhotoLightbox } from '../media/PhotoLightbox';
import { thumbUrl } from '../../utils/imageOptim';
import { fetchAreaPhotos } from '../../utils/domainApi';
import { MARCOMM_WHATSAPP } from '../../constants/sop';

const AREA_INQUIRY_URL = `${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(
  'Halo tim Marcomm Metmal Bekasi, saya ingin tanya foto & kapasitas area acara.',
)}`;

interface Props {
  areas: EventArea[];
  isLoading?: boolean;
}

function SkeletonAreas() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
      {[0, 1, 2].map(i => (
        <Skeleton key={i} className="h-56 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
      ))}
    </div>
  );
}

/**
 * Media kartu area. Saat area punya foto, media dibungkus kontrol nyata
 * (shadcn `Button` ghost yang merender `<button>` asli) dengan chrome primitif
 * dinetralkan; kalau tidak ada aksi, media dirender polos tanpa kontrol.
 *
 * Sebelumnya seluruh `<figure>` diberi `role="button"` + onClick + onKeyDown —
 * ARIA melarang `role="button"` di atas `<figure>` (axe: `aria-allowed-role`).
 * `figure`/`figcaption` tetap dipertahankan sebagai pembungkus semantik.
 */
function AreaMedia({ area, photoCount, clickable, onOpen }: {
  area: EventArea;
  photoCount: number;
  clickable: boolean;
  onOpen: () => void;
}) {
  const media = (
    <div className="relative aspect-[16/10] overflow-hidden bg-[var(--wf-rule)]">
      {area.coverPhotoUrl ? (
        <img
          src={thumbUrl(area.coverPhotoUrl)}
          alt={area.name}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05] motion-reduce:transform-none"
        />
      ) : (
        <div className="flex h-full items-center justify-center bg-[color-mix(in_srgb,var(--brand-tosca)_12%,white)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_30%,black)]">
          <Camera className="size-9 text-[var(--brand-tosca)] dark:text-[var(--brand-tosca-soft)]" aria-hidden="true" />
        </div>
      )}
      {photoCount > 0 && (
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
          <Camera className="size-3" aria-hidden="true" />
          {photoCount} foto
        </span>
      )}
    </div>
  );

  if (!clickable) return media;

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      aria-label={`Lihat ${photoCount} foto ${area.name}`}
      className="flex! flex-col! items-stretch! h-auto! w-full! gap-0! rounded-none border-0! p-0! cursor-pointer text-left! whitespace-normal! font-normal! hover:bg-transparent! dark:hover:bg-transparent! focus-visible:outline-none focus-visible:ring-2! focus-visible:ring-[var(--brand-tosca)]! focus-visible:ring-offset-2 active:translate-y-0!"
    >
      {media}
    </Button>
  );
}

/** Section "Foto Area Event" — grid area event dengan cover foto (kurasi admin). */
export function CommunityEventAreas({ areas, isLoading = false }: Props) {
  const [lightbox, setLightbox] = useState<{ areaId: string; index: number } | null>(null);
  const [photosByArea, setPhotosByArea] = useState<Record<string, AreaPhoto[]>>({});
  const [photoErrorAreaId, setPhotoErrorAreaId] = useState<string | null>(null);

  const visible = areas.filter(a => a.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const empty = visible.length === 0;
  const lightboxVisible = lightbox !== null && !isLoading && !empty;

  // Lazy-fetch foto area saat kartu diklik (sekali per area)
  const openArea = useCallback(async (area: EventArea) => {
    if (!area.photoCount || area.photoCount <= 0) return;
    setLightbox({ areaId: area.id, index: 0 });
    setPhotoErrorAreaId(null);
    if (photosByArea[area.id]) return;
    try {
      const fetched = await fetchAreaPhotos(area.id);
      setPhotosByArea(m => ({ ...m, [area.id]: fetched }));
      if (fetched.length === 0) setLightbox(cur => (cur?.areaId === area.id ? null : cur));
    } catch {
      // Jangan tutup lightbox diam-diam: pengunjung perlu tahu foto gagal
      // dimuat dan bisa menutup/mencoba lagi sendiri.
      setPhotoErrorAreaId(area.id);
    }
  }, [photosByArea]);

  const closeLightbox = useCallback(() => setLightbox(null), []);

  const photos = lightbox ? photosByArea[lightbox.areaId] ?? [] : [];

  // Lock body scroll saat lightbox terbuka
  useEffect(() => {
    if (!lightboxVisible) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [lightboxVisible]);

  const lightboxLoading = lightboxVisible && photos.length === 0 && !photoErrorAreaId;
  const lightboxArea = lightbox ? visible.find(a => a.id === lightbox.areaId) : undefined;
  const hasPhotoError = lightbox !== null && photoErrorAreaId === lightbox.areaId;
  if (!isLoading && empty) return null;

  return (
    <RevealSection className="border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6" skeleton={<SkeletonAreas />} isLoading={isLoading}>
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <div className="max-w-xl">
            <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
              Pilihan area acara di Metropolitan Mall Bekasi
            </h2>
            <p className="mt-4 text-base leading-7 text-[var(--wf-ink-muted)]">
              Sesuaikan ruang indoor atau outdoor dengan konsep dan skala acaramu.
            </p>
          </div>

          <div>
            {visible.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                {visible.map(area => {
                  const photoCount = area.photoCount ?? 0;
                  const clickable = photoCount > 0;
                  return (
                    <figure
                      key={area.id}
                      className="group overflow-hidden rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)]"
                    >
                      <AreaMedia
                        area={area}
                        photoCount={photoCount}
                        clickable={clickable}
                        onOpen={() => { void openArea(area); }}
                      />
                      <figcaption className="p-5 sm:p-6">
                        <div className="flex items-start gap-2">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
                          <h3 className="text-lg font-bold leading-snug text-[var(--wf-ink)]">{area.name}</h3>
                        </div>
                        {area.description && (
                          <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-[var(--wf-ink-muted)]">{area.description}</p>
                        )}
                        {photoCount === 0 && (
                          <a
                            href={AREA_INQUIRY_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--wf-accent)] underline-offset-2 hover:underline"
                          >
                            Tanya foto &amp; kapasitas
                          </a>
                        )}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            ) : (
              <Empty className="rounded-[var(--radius-card-lg)] border border-dashed border-[var(--wf-rule)] py-14">
                <EmptyMedia>
                  <MapPin className="h-10 w-10 text-[var(--wf-rule-strong)]" aria-hidden="true" />
                </EmptyMedia>
                <EmptyHeader>
                  <EmptyTitle className="text-sm font-medium text-[var(--wf-ink-muted)]">Belum ada foto area</EmptyTitle>
                  <EmptyDescription className="text-xs text-[var(--wf-ink-muted)]">
                    Foto area akan tampil di sini saat admin menambahkannya.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </div>

        {/* Lightbox foto area — klik kartu (portal ke body: RevealSection pakai transform,
            tanpa portal overlay fixed terjebak di dalam section & tidak menutupi header) */}
        {lightboxVisible && lightboxArea && createPortal(
          hasPhotoError ? (
            <div
              className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-slate-950/85"
              onClick={closeLightbox}
              role="alertdialog"
              aria-modal="true"
              aria-label={`Foto ${lightboxArea.name} gagal dimuat`}
            >
              <Camera className="h-8 w-8 text-white/80" aria-hidden="true" />
              <p className="max-w-sm px-6 text-center text-sm text-white/80">
                Foto {lightboxArea.name} belum bisa dimuat. Periksa koneksi kamu, lalu buka lagi kartu area ini.
              </p>
              <Button type="button" onClick={closeLightbox} className="mt-2 h-auto rounded-full px-5 py-2.5 text-sm font-semibold">
                Tutup
              </Button>
            </div>
          ) : lightboxLoading ? (
            <div
              className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-3 bg-slate-950/85"
              onClick={closeLightbox}
              role="dialog"
              aria-modal="true"
              aria-label={`Memuat foto ${lightboxArea.name}`}
            >
              <Loader2 className="h-8 w-8 animate-spin text-white/80" aria-hidden="true" />
              <p className="text-sm text-white/70">Memuat foto…</p>
            </div>
          ) : (
            <PhotoLightbox
              photos={photos}
              currentIndex={lightbox.index}
              hideCaption
              title={lightboxArea.name}
              onClose={closeLightbox}
              onPrev={() => setLightbox(lb => lb ? { ...lb, index: (lb.index - 1 + photos.length) % photos.length } : lb)}
              onNext={() => setLightbox(lb => lb ? { ...lb, index: (lb.index + 1) % photos.length } : lb)}
            />
          ),
          document.body
        )}
      </div>
    </RevealSection>
  );
}