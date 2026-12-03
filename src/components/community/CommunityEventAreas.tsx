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

const AREA_INQUIRY_URL = `${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent('Halo tim Marcomm Metmal Bekasi, saya ingin konsultasi pilihan area untuk acara.')}`;

function areaInquiryUrl(areaName: string): string {
  const message = `Halo tim Marcomm Metmal Bekasi, saya ingin tanya foto & kapasitas area ${areaName}.`;
  return `${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(message)}`;
}

interface Props {
  areas: EventArea[];
  isLoading?: boolean;
}

function SkeletonAreas() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {[0, 1, 2].map(i => (
        <Skeleton key={i} className={`h-56 rounded-3xl border border-[var(--border-subtle)]! bg-[var(--wf-rule)] ${i === 2 ? 'md:col-span-2' : ''}`} />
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
    <div className="aspect-[16/10] overflow-hidden bg-[var(--wf-rule)]">
      <img
        src={thumbUrl(coverPhotoUrl)}
        alt={area.name}
        loading="lazy"
        decoding="async"
        onError={onError}
        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05] motion-reduce:transform-none"
      />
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

function AreaCard({ area, onOpen, isWide }: { area: EventArea; onOpen: () => void; isWide: boolean }) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const coverPhotoUrl = area.coverPhotoUrl.trim();
  const hasCover = coverPhotoUrl.length > 0 && failedCoverUrl !== coverPhotoUrl;
  const photoCount = area.photoCount ?? 0;
  const clickable = photoCount > 0;
  const capacityLabel = area.capacity != null ? `${area.capacity} orang` : 'Kapasitas belum dicantumkan';
  const spaceTypeLabel = area.spaceType === 'indoor' ? 'Indoor' : area.spaceType === 'outdoor' ? 'Outdoor' : 'Tipe ruang belum dicantumkan';

  return (
    <Card className={`group min-w-0 gap-0 rounded-3xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! py-0 text-[var(--wf-ink)] shadow-none ring-0 ${hasCover ? 'h-full' : 'self-start'} ${isWide ? 'md:col-span-2' : ''}`}>
      <figure className={`flex min-w-0 flex-1 flex-col ${isWide ? 'md:flex-row' : ''}`}>
        {hasCover && (
          <div className={`min-w-0 ${isWide ? 'md:w-1/2 md:shrink-0' : ''}`}>
            <AreaMedia
              area={area}
              coverPhotoUrl={coverPhotoUrl}
              photoCount={photoCount}
              clickable={clickable}
              onOpen={onOpen}
              onError={() => setFailedCoverUrl(coverPhotoUrl)}
            />
          </div>
        )}
        <figcaption className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wf-accent)]" aria-hidden="true" />
            <h3 className="min-w-0 break-words text-lg font-bold leading-snug text-[var(--wf-ink)]">{area.name}</h3>
          </div>
          {area.description && (
            <p className="mt-1.5 break-words text-sm leading-6 text-[var(--wf-ink-muted)]">{area.description}</p>
          )}
          <div className="mt-auto pt-4">
            <div className="grid grid-cols-3 items-stretch gap-2 text-xs text-[var(--wf-ink-muted)]">
              <Badge variant="outline" className="h-auto w-full min-w-0 break-words whitespace-normal rounded-2xl border border-[var(--border-subtle)]! bg-[var(--wf-board-2)]! px-2 py-2.5 text-center font-medium text-[var(--wf-ink-muted)]!">
                {capacityLabel}
              </Badge>
              <Badge variant="outline" className="h-auto w-full min-w-0 break-words whitespace-normal rounded-2xl border border-[var(--border-subtle)]! bg-[var(--wf-board-2)]! px-2 py-2.5 text-center font-medium text-[var(--wf-ink-muted)]!">
                {spaceTypeLabel}
              </Badge>
              <Badge variant="outline" className="h-auto w-full min-w-0 break-words whitespace-normal rounded-2xl border border-[var(--border-subtle)]! bg-[var(--wf-board-2)]! px-2 py-2.5 text-center text-[11px] font-semibold text-[var(--wf-ink-muted)]!">
                <Camera className="size-3 shrink-0" aria-hidden="true" />
                {photoCount} foto
              </Badge>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
              {!hasCover && clickable && (
                <Button
                  type="button"
                  variant="link"
                  onClick={onOpen}
                  aria-label={`Lihat ${photoCount} foto ${area.name}`}
                  className="h-auto min-h-11 max-w-full justify-start px-0 text-left whitespace-normal text-[var(--wf-accent)] focus-visible:ring-[var(--wf-accent)]"
                >
                  <Camera className="size-4" aria-hidden="true" />
                  Lihat {photoCount} foto
                </Button>
              )}
              {(!hasCover || !clickable) && (
                <Button
                  asChild
                  variant="link"
                  className="h-auto min-h-11 max-w-full justify-start px-0 text-left whitespace-normal text-[var(--wf-accent)] focus-visible:ring-[var(--wf-accent)]"
                >
                  <a href={areaInquiryUrl(area.name)} target="_blank" rel="noopener noreferrer">
                    Tanya foto &amp; kapasitas
                  </a>
                </Button>
              )}
              <Button asChild variant="link" className="h-auto min-h-11 max-w-full justify-start px-0 text-left whitespace-normal text-[var(--wf-accent)] focus-visible:ring-[var(--wf-accent)]">
                <a href={`/daftar?area=${encodeURIComponent(area.id)}`}>Ajukan area ini</a>
              </Button>
            </div>
          </div>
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
  const [spaceTypeFilter, setSpaceTypeFilter] = useState<'all' | 'indoor' | 'outdoor'>('all');

  const activeAreas = areas.filter(a => a.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const visible = spaceTypeFilter === 'all' ? activeAreas : activeAreas.filter(area => area.spaceType === spaceTypeFilter);
  const empty = activeAreas.length === 0;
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

  const lightboxArea = lightbox ? activeAreas.find(a => a.id === lightbox.areaId) : undefined;
  const hasPhotoError = lightbox !== null && photoErrorAreaId === lightbox.areaId;
  if (!isLoading && empty) return null;

  return (
    <section className="border-b border-[var(--border-subtle)] bg-[var(--surface-warm)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        {isLoading ? <SkeletonAreas /> : (
          <div className="space-y-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <RevealSection as="div" className="min-w-0 max-w-xl">
                <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
                  Pilihan area acara di Metropolitan Mall Bekasi
                </h2>
                <p className="mt-4 text-base leading-7 text-[var(--wf-ink-muted)]">
                  Sesuaikan ruang indoor atau outdoor dengan konsep dan skala acaramu.
                </p>
              </RevealSection>
              <div role="group" aria-label="Pilihan area indoor & outdoor" className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                {(['all', 'indoor', 'outdoor'] as const).map(filter => (
                  <Button
                    key={filter}
                    type="button"
                    variant="outline"
                    aria-pressed={spaceTypeFilter === filter}
                    onClick={() => setSpaceTypeFilter(filter)}
                    className="h-auto min-h-11 max-w-full cursor-pointer border-[var(--border-subtle)]! bg-[var(--surface-card)]! px-3 py-2.5 whitespace-normal text-[var(--wf-ink-muted)]! hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink)]! aria-pressed:border-[var(--wf-accent)]! aria-pressed:bg-[var(--wf-tint)]! aria-pressed:text-[var(--wf-accent)]! focus-visible:ring-[var(--wf-accent)]"
                  >
                    {filter === 'all' ? 'Pilihan area indoor & outdoor' : filter === 'indoor' ? 'Indoor' : 'Outdoor'}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2">
              {visible.map((area, index) => (
                <AreaCard
                  key={area.id}
                  area={area}
                  isWide={visible.length % 2 === 1 && index === visible.length - 1}
                  onOpen={() => { void openArea(area); }}
                />
              ))}
              <Card className="min-w-0 gap-0 rounded-3xl border border-dashed border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-5 text-[var(--wf-ink)] shadow-none ring-0 sm:p-6 md:col-span-2">
                <h3 className="text-lg font-bold leading-snug">Butuh bantuan memilih area?</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">
                  Diskusikan konsep acara, foto, dan kapasitas area dengan tim Marcomm.
                </p>
                <Button asChild variant="outline" className="mt-4 h-auto min-h-11 max-w-full self-start border-[var(--border-subtle)]! bg-[var(--surface-card)]! px-4 py-2.5 text-left whitespace-normal text-[var(--wf-accent)] hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] focus-visible:ring-[var(--wf-accent)] dark:hover:bg-[var(--wf-board-2)]">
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