import { useCallback, useEffect, useState } from 'react';
import { Camera, MapPin } from 'lucide-react';
import { Skeleton } from '../shadcn/skeleton';
import { Button } from '../shadcn/button';
import { Card } from '../shadcn/card';
import { Badge } from '../shadcn/badge';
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
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
      {[0, 1, 2].map(i => (
        <Skeleton key={i} className="h-56 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-rule)]" />
      ))}
    </div>
  );
}

/** Photo controls stay separate from the figure caption and consultation link. */
function AreaMedia({ area, coverPhotoUrl, photoCount, clickable, onOpen, onError }: {
  area: EventArea;
  coverPhotoUrl: string;
  photoCount: number;
  clickable: boolean;
  onOpen: () => void;
  onError: () => void;
}) {
  const media = (
    <div className="relative aspect-[16/10] overflow-hidden bg-[var(--wf-rule)]">
      <img
        src={thumbUrl(coverPhotoUrl)}
        alt={area.name}
        loading="lazy"
        decoding="async"
        onError={onError}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05] motion-reduce:transform-none"
      />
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

function AreaCard({ area, onOpen }: { area: EventArea; onOpen: () => void }) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const coverPhotoUrl = area.coverPhotoUrl.trim();
  const hasCover = coverPhotoUrl.length > 0 && failedCoverUrl !== coverPhotoUrl;
  const photoCount = area.photoCount ?? 0;
  const clickable = photoCount > 0;
  const capacityLabel = area.capacity != null ? `${area.capacity} orang` : 'Kapasitas belum dicantumkan';
  const spaceTypeLabel = area.spaceType === 'indoor' ? 'Indoor' : area.spaceType === 'outdoor' ? 'Outdoor' : 'Tipe ruang belum dicantumkan';

  return (
    <Card className="group min-w-0 gap-0 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] py-0 text-[var(--wf-ink)] shadow-none ring-0">
      <figure>
        {hasCover && (
          <AreaMedia
            area={area}
            coverPhotoUrl={coverPhotoUrl}
            photoCount={photoCount}
            clickable={clickable}
            onOpen={onOpen}
            onError={() => setFailedCoverUrl(coverPhotoUrl)}
          />
        )}
        <figcaption className="p-5 sm:p-6">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
            <h3 className="min-w-0 break-words text-lg font-bold leading-snug text-[var(--wf-ink)]">{area.name}</h3>
          </div>
          {area.description && (
            <p className="mt-1.5 break-words text-sm leading-6 text-[var(--wf-ink-muted)]">{area.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--wf-ink-muted)]">
            <Badge variant="outline" className="h-auto shrink whitespace-normal rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board-2)]! px-2 py-0.5 font-medium text-[var(--wf-ink-muted)]!">
              {capacityLabel}
            </Badge>
            <Badge variant="outline" className="h-auto shrink whitespace-normal rounded-full border border-[var(--wf-rule)]! bg-[var(--wf-board-2)]! px-2 py-0.5 font-medium text-[var(--wf-ink-muted)]!">
              {spaceTypeLabel}
            </Badge>
          </div>
          {!hasCover && clickable && (
            <Button
              type="button"
              variant="link"
              onClick={onOpen}
              aria-label={`Lihat ${photoCount} foto ${area.name}`}
              className="mt-2 h-auto min-h-11 max-w-full justify-start px-0 text-left whitespace-normal text-[var(--wf-accent)] focus-visible:ring-[var(--wf-accent)]"
            >
              <Camera className="size-4" aria-hidden="true" />
              Lihat {photoCount} foto
            </Button>
          )}
          {(!hasCover || !clickable) && (
            <Button
              asChild
              variant="link"
              className="mt-2 h-auto min-h-11 max-w-full justify-start px-0 text-left whitespace-normal text-[var(--wf-accent)] focus-visible:ring-[var(--wf-accent)]"
            >
              <a href={AREA_INQUIRY_URL} target="_blank" rel="noopener noreferrer">
                Tanya foto &amp; kapasitas
              </a>
            </Button>
          )}
        </figcaption>
      </figure>
    </Card>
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

  const lightboxArea = lightbox ? visible.find(a => a.id === lightbox.areaId) : undefined;
  const hasPhotoError = lightbox !== null && photoErrorAreaId === lightbox.areaId;
  if (!isLoading && empty) return null;

  return (
    <section className="border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        {isLoading ? <SkeletonAreas /> : (
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div className="h-fit max-w-xl lg:sticky lg:top-[100px] lg:self-start">
              <RevealSection as="div">
                <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
                  Pilihan area acara di Metropolitan Mall Bekasi
                </h2>
                <p className="mt-4 text-base leading-7 text-[var(--wf-ink-muted)]">
                  Sesuaikan ruang indoor atau outdoor dengan konsep dan skala acaramu.
                </p>
              </RevealSection>
            </div>

            <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2 sm:gap-5">
              {visible.map(area => (
                <AreaCard key={area.id} area={area} onOpen={() => { void openArea(area); }} />
              ))}
              <Card className={`min-w-0 gap-0 rounded-[var(--radius-card-lg)] border border-dashed border-[var(--wf-rule-strong)] bg-[var(--wf-board)] p-5 text-[var(--wf-ink)] shadow-none ring-0 sm:p-6 ${visible.length % 2 === 0 ? 'sm:col-span-2' : ''}`}>
                <h3 className="text-lg font-bold leading-snug">Butuh bantuan memilih area?</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">
                  Diskusikan konsep acara, foto, dan kapasitas area dengan tim Marcomm.
                </p>
                <Button asChild variant="outline" className="mt-4 h-auto min-h-11 max-w-full self-start border-[var(--wf-rule-strong)] bg-[var(--wf-board)] px-4 py-2.5 text-left whitespace-normal text-[var(--wf-accent)] hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] focus-visible:ring-[var(--wf-accent)] dark:bg-[var(--wf-board)] dark:hover:bg-[var(--wf-board-2)]">
                  <a href={AREA_INQUIRY_URL} target="_blank" rel="noopener noreferrer">
                    Konsultasi area acara
                  </a>
                </Button>
              </Card>
            </div>
          </div>
        )}

        {/* Keep the lightbox in the body portal, outside the heading reveal. */}
        {lightboxVisible && lightboxArea && (
          <PhotoLightbox
            photos={photos}
            currentIndex={lightbox.index}
            hideCaption
            title={lightboxArea.name}
            isLoading={photos.length === 0 && !hasPhotoError}
            error={hasPhotoError ? `Foto ${lightboxArea.name} belum bisa dimuat. Periksa koneksi kamu, lalu buka lagi kartu area ini.` : undefined}
            onClose={closeLightbox}
            onPrev={() => setLightbox(lb => lb ? { ...lb, index: (lb.index - 1 + photos.length) % photos.length } : lb)}
            onNext={() => setLightbox(lb => lb ? { ...lb, index: (lb.index + 1) % photos.length } : lb)}
          />
        )}
      </div>
    </section>
  );
}