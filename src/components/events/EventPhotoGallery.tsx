import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Upload, Trash2, Loader2, X, ImagePlus, Link2, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  fetchEventGallery,
  uploadToR2,
  createEventPhotoRecord,
  deleteEventPhoto,
  linkAlbumToEvent,
  fetchAlbums,
} from '../../utils/domainApi';
import type { EventPhoto, PhotoAlbum } from '../../types';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';
import { useConfirmDialog } from '../modals/useConfirmDialog';
import { useBackgroundInert } from '../media/overlayLayer';

interface EventPhotoGalleryProps {
  eventId: string;
  canUpload?: boolean;
}

function GalleryErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-[var(--radius-card)] border border-red-200 bg-red-50 px-4 py-6 text-center dark:border-red-800 dark:bg-red-950/30">
      <Camera className="mx-auto h-6 w-6 text-red-700 dark:text-red-300" aria-hidden="true" />
      <p className="mt-2 text-sm font-semibold text-[var(--wf-ink)]">Gagal memuat foto</p>
      <p className="mt-1 text-xs text-[var(--wf-ink-muted)]">{message}</p>
      <Button
        type="button"
        variant="default"
        onClick={onRetry}
        className="mt-3 h-auto! min-h-11 gap-2 rounded-full border-0 bg-[var(--wf-accent)] px-5 py-2.5 text-xs font-bold! text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! active:translate-y-0! focus-visible:ring-0 ui-focus-ring"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Coba lagi
      </Button>
    </div>
  );
}

export function EventPhotoGallery({ eventId, canUpload = false }: EventPhotoGalleryProps) {
  const [photos, setPhotos] = useState<EventPhoto[]>([]);
  const { confirm, dialog: confirmDialogEl } = useConfirmDialog();
  const [linkedAlbum, setLinkedAlbum] = useState<PhotoAlbum | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);

  // Muat via albumsApi.fetchEventGallery — mapper snake_case tinggal di
  // modul API, bukan di komponen (dulunya duplikat tipe Db* di sini).
  const fetchPhotos = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { photos, linkedAlbum } = await fetchEventGallery(eventId);
      setPhotos(photos);
      setLinkedAlbum(linkedAlbum);
    } catch {
      setLoadError('Foto tidak bisa dimuat. Periksa koneksi lalu coba lagi.');
    }
    finally { setLoading(false); }
  }, [eventId]);

  useEffect(() => { fetchPhotos(); }, [fetchPhotos]);

  // Writes go through auth'd admin proxy + R2 presign
  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setActionError(null);

    try {
      for (const file of Array.from(files).slice(0, 10)) {
        const url = await uploadToR2(file, `events/${eventId}/`);
        await createEventPhotoRecord({
          url,
          caption: '',
          event_id: eventId,
          event_date: '',
        });
      }
      await fetchPhotos();
    } catch (err) {
      console.error('[EventPhotoGallery] upload failed:', err);
      setActionError('Foto gagal diunggah. Periksa koneksi lalu coba lagi.');
    } finally {
      setUploading(false);
    }
  }, [eventId, fetchPhotos]);

  const handleDelete = useCallback(async (photoId: string) => {
    const ok = await confirm({ title: 'Hapus foto ini?', message: 'Foto akan dihapus permanen dari galeri event.' });
    if (!ok) return;
    const photo = photos.find((p) => p.id === photoId);
    setActionError(null);
    try {
      await deleteEventPhoto(photoId, photo?.url || '');
      await fetchPhotos();
    } catch (err) {
      console.error('[EventPhotoGallery] delete failed:', err);
      setActionError('Foto gagal dihapus. Coba lagi.');
    }
  }, [confirm, photos, fetchPhotos]);

  const handleLinkAlbum = useCallback(async (albumId: string) => {
    setActionError(null);
    try {
      await linkAlbumToEvent(albumId, eventId);
      setShowLinkForm(false);
      await fetchPhotos();
    } catch (err) {
      console.error('[EventPhotoGallery] link album failed:', err);
      setActionError('Album gagal ditautkan ke event. Coba lagi.');
    }
  }, [eventId, fetchPhotos]);

  useEffect(() => {
    if (!showLinkForm) return;
    let cancelled = false;
    fetchAlbums()
      .then((data) => { if (!cancelled) setAlbums(data); })
      .catch(() => { if (!cancelled) setActionError('Daftar album gagal dimuat. Tutup dan buka lagi tautan album.'); });
    return () => { cancelled = true; };
  }, [showLinkForm]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-6" role="status">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--wf-accent)]" aria-hidden="true" />
        <p className="text-xs text-[var(--wf-ink-muted)]">Memuat foto...</p>
      </div>
    );
  }

  const hasContent = photos.length > 0 || linkedAlbum;

  // Gagal muat dibedakan dari kosong: publik mendapat sebab + aksi coba lagi,
  // bukan ruang kosong senyap.
  if (loadError && !hasContent && !canUpload) {
    return <GalleryErrorState message={loadError} onRetry={() => { void fetchPhotos(); }} />;
  }

  if (!hasContent && !canUpload) return null;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-[var(--wf-accent)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--wf-ink)]">
            Dokumentasi Foto
          </h2>
          {photos.length > 0 && (
<span className="rounded-full bg-[var(--wf-board-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--wf-ink-muted)]">
              {photos.length}
            </span>
          )}
        </div>
        {!!canUpload && (
          <div className="flex gap-1.5">
            <Label className="flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--wf-accent)] px-2.5 py-1.5 text-[10px] leading-normal font-semibold text-[var(--wf-accent-ink)] transition-colors hover:bg-[var(--wf-accent-hover)]">
              <Upload className="h-3 w-3" aria-hidden="true" />
              Upload
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => handleUpload(e.target.files)}
                disabled={uploading}
              />
            </Label>
            {!linkedAlbum && (
              <Button
                variant="ghost"
                onClick={() => setShowLinkForm(!showLinkForm)}
                className="h-auto! gap-1 rounded-lg border border-[var(--wf-rule)]! px-2.5 py-1.5 text-[10px] text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)]! hover:text-[var(--wf-ink-muted)]! active:translate-y-0!"
              >
                <Link2 className="size-3" />
                Link Album
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Upload progress */}
      {uploading && (
        <div className="flex items-center gap-2 rounded-lg bg-[var(--wf-accent-soft)] px-3 py-2 text-xs text-[var(--wf-accent)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Mengunggah foto…
        </div>
      )}
      {actionError && (
        <p role="alert" className="rounded-lg border border-[var(--wf-danger)]/40 bg-[var(--wf-danger)]/10 px-3 py-2 text-xs font-medium text-[var(--wf-danger)]">
          {actionError}
        </p>
      )}
      {/* Galat muat untuk admin: sebab + retry, upload tetap tersedia */}
      {!!canUpload && loadError && (
        <GalleryErrorState message={loadError} onRetry={() => { void fetchPhotos(); }} />
      )}

      {/* Link album form */}
      {showLinkForm && (
        <div className="rounded-xl border border-[var(--wf-accent)]/40 bg-[var(--wf-accent-soft)] p-3">
          <p className="mb-2 text-xs font-medium text-[var(--wf-ink-muted)]">Tautkan ke album:</p>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {albums.filter(a => !a.eventId || a.eventId === eventId).map(a => (
              <Button
                key={a.id}
                variant="ghost"
                onClick={() => handleLinkAlbum(a.id)}
                className="h-auto! w-full justify-start! gap-2 rounded-lg border-0 px-2 py-1.5 text-left text-xs font-normal text-[var(--wf-ink-muted)] hover:bg-[var(--wf-accent-soft)]! hover:text-[var(--wf-ink-muted)]! active:translate-y-0!"
              >
                {a.coverPhotoUrl && <img src={a.coverPhotoUrl} alt="" className="h-8 w-8 rounded object-cover" />}
                <span className="truncate">{a.name}</span>
              </Button>
            ))}
            {albums.length === 0 && <p className="text-[10px] text-[var(--wf-ink-muted)]">Belum ada album</p>}
          </div>
        </div>
      )}

      {/* Linked album */}
      {linkedAlbum && (
        <a
          href={`/gallery/${linkedAlbum.slug}`}
          className="flex items-center gap-3 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-2.5 transition hover:border-[var(--wf-accent)]"
        >
          {linkedAlbum.coverPhotoUrl && (
            <img src={linkedAlbum.coverPhotoUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-[var(--wf-ink-muted)]">{linkedAlbum.name}</p>
            <p className="text-[10px] text-[var(--wf-ink-muted)]">{linkedAlbum.photoCount || 0} foto · Lihat album →</p>
          </div>
        </a>
      )}

      {/* Photo grid */}
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
          {photos.map((photo, idx) => (
            <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-xl">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setLightboxIdx(idx)}
                data-gallery-thumb={idx}
                className="block! h-full w-full cursor-pointer rounded-xl border-0 p-0! hover:bg-transparent dark:hover:bg-transparent active:translate-y-0! focus-visible:ring-0 ui-focus-ring"
                aria-label={`Buka foto ${idx + 1} dari ${photos.length}${photo.caption ? `: ${photo.caption}` : ''}`}
              >
                <img
                  src={photo.url}
                  alt={photo.caption || `Foto ${idx + 1}`}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                  loading="lazy"
                />
              </Button>
              {!!canUpload && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={(e) => { e.stopPropagation(); handleDelete(photo.id); }}
                  aria-label={`Hapus foto ${idx + 1}`}
                  className="absolute right-1 top-1 h-11! w-11! rounded-full border-0 bg-black/60 p-0! text-white transition hover:bg-black/70! hover:text-white active:translate-y-0! focus-visible:ring-0 opacity-100 md:right-1.5 md:top-1.5 md:h-6! md:w-6! md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!hasContent && !!canUpload && (
        <Label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[var(--wf-rule)] py-8 font-normal leading-normal transition hover:border-[var(--wf-accent)]">
          <ImagePlus className="h-8 w-8 text-[var(--wf-rule-strong)]" aria-hidden="true" />
          <p className="text-xs text-[var(--wf-ink-muted)]">Klik untuk mengunggah foto dokumentasi</p>
          <p className="text-[10px] text-[var(--wf-ink-muted)]">JPG, PNG, WebP · Maksimal 10 foto</p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => handleUpload(e.target.files)}
            disabled={uploading}
          />
        </Label>
      )}

      {/* Lightbox */}
      {lightboxIdx !== null && (
        <Lightbox
          photos={photos}
          currentIdx={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onPrev={() => setLightboxIdx(i => i !== null && i > 0 ? i - 1 : i)}
          onNext={() => setLightboxIdx(i => i !== null && i < photos.length - 1 ? i + 1 : i)}
        />
      )}
      {confirmDialogEl}
    </div>
  );
}

/* ─── Lightbox ─────────────────────────────────────────────────── */

function Lightbox({ photos, currentIdx, onClose, onPrev, onNext }: {
  photos: EventPhoto[];
  currentIdx: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const photo = photos[currentIdx];
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const idxRef = useRef(currentIdx);
  useEffect(() => { idxRef.current = currentIdx; }, [currentIdx]);

  // Simpan pembuka untuk pengembalian fokus saat dialog ditutup.
  // Kembali ke thumbnail posisi terakhir (bukan selalu pembuka awal).
  // Pengembaliannya di efek terpisah SESUDAH `useBackgroundInert` — cleanup
  // berjalan sesuai urutan deklarasi, jadi `#root` harus dilepas dari `inert`
  // lebih dulu; `focus()` di dalam subtree `inert` diabaikan browser.
  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  useBackgroundInert(Boolean(photo));

  useEffect(() => () => {
    const current = document.querySelector<HTMLElement>(`[data-gallery-thumb="${idxRef.current}"]`);
    (current ?? openerRef.current)?.focus();
  }, []);

  // Tutup via Escape, navigasi via panah kiri/kanan.
  useEffect(() => {
    if (!photo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [photo, onClose, onPrev, onNext]);

  // Trap fokus di dalam dialog + fokus awal ke tombol tutup.
  useEffect(() => {
    if (!photo || !dialogRef.current) return;
    const container = dialogRef.current;
    const focusableSelector = 'button:not([disabled])';

    const closeBtn = container.querySelector<HTMLElement>('[data-lightbox-close]');
    closeBtn?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey) {
        if (first && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      } else {
        if (last && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', handleTab);
    return () => document.removeEventListener('keydown', handleTab);
  }, [photo]);

  if (!photo) return null;

  // Portal ke `document.body`: latar `#root` bisa di-`inert`, dan overlay
  // `fixed` tidak terjebak di ancestor ber-`transform`.
  return createPortal(
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption ? `Foto: ${photo.caption}` : `Foto ${currentIdx + 1} dari ${photos.length}`}
    >
      <Button
        type="button"
        variant="ghost"
        data-lightbox-close
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        className="ui-focus-ring absolute right-4 top-4 h-11! w-11! rounded-full border-0 bg-white/10 p-0! text-white hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:translate-y-0! focus-visible:ring-0"
        aria-label="Tutup lightbox"
      >
        <X className="size-5" aria-hidden="true" />
      </Button>

      {currentIdx > 0 && (
        <Button
          type="button"
          variant="ghost"
          onClick={(e) => { e.stopPropagation(); onPrev(); }}
          className="ui-focus-ring absolute left-4 top-1/2 h-11! w-11! -translate-y-1/2 rounded-full border-0 bg-white/10 p-0! text-white hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:-translate-y-1/2! focus-visible:ring-0"
          aria-label="Foto sebelumnya"
        >
          <ChevronLeft className="size-6" aria-hidden="true" />
        </Button>
      )}

      <img
        src={photo.url}
        alt={photo.caption || ''}
        className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />

      {currentIdx < photos.length - 1 && (
        <Button
          type="button"
          variant="ghost"
          onClick={(e) => { e.stopPropagation(); onNext(); }}
          className="ui-focus-ring absolute right-4 top-1/2 h-11! w-11! -translate-y-1/2 rounded-full border-0 bg-white/10 p-0! text-white hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:-translate-y-1/2! focus-visible:ring-0"
          aria-label="Foto berikutnya"
        >
          <ChevronRight className="size-6" aria-hidden="true" />
        </Button>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs text-white">
        {currentIdx + 1} / {photos.length}
      </div>
    </div>,
    document.body,
  );
}

