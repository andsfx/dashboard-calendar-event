import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Camera, ChevronDown, Loader2, X } from 'lucide-react';
import { lightboxUrl } from '../../utils/imageOptim';
import { Button } from '../shadcn/button';
import { useBackgroundInert } from './overlayLayer';

/** Shape minimal foto lightbox — struktural cocok untuk EventPhoto & AreaPhoto. */
export interface LightboxPhoto {
  url: string;
  caption: string;
  eventDate?: string;
}

/* ─── Standalone Lightbox (shared: galeri publik + foto area event) ─── */
export function PhotoLightbox({ photos, currentIndex, onClose, onPrev, onNext, hideCaption = false, title, isLoading = false, error }: {
  photos: LightboxPhoto[];
  currentIndex: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  /** Sembunyikan caption & tanggal (mis. caption area = nama file mentah); counter tetap tampil. */
  hideCaption?: boolean;
  /** Judul aksesibilitas dialog saat caption disembunyikan (mis. nama area). */
  title?: string;
  isLoading?: boolean;
  error?: string;
}) {
  const photo = photos[currentIndex];
  const active = Boolean(photo || isLoading || error);
  const showingPhoto = Boolean(photo) && !isLoading && !error;
  const statusId = useId();
  const lightboxRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  // Simpan elemen pembuka saat dialog dibuka. Pengembalian fokus ada di efek
  // terpisah SESUDAH `useBackgroundInert`: cleanup berjalan sesuai urutan
  // deklarasi, jadi `#root` harus dilepas dari `inert` lebih dulu — `focus()`
  // pada elemen di dalam subtree `inert` diabaikan browser dan fokus jatuh ke
  // `<body>`.
  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  useBackgroundInert(active);

  // Kembalikan fokus ke pembuka saat dialog ditutup (termasuk lewat Escape).
  useEffect(() => () => {
    const opener = openerRef.current;
    if (opener?.isConnected) opener.focus();
  }, []);

  // Keyboard navigation
  useEffect(() => {
    if (!active) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (showingPhoto && e.key === 'ArrowLeft') onPrev();
      if (showingPhoto && e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [active, showingPhoto, onClose, onPrev, onNext]);

  // Focus trap
  useEffect(() => {
    if (!active || !lightboxRef.current) return;
    const container = lightboxRef.current;
    const focusableSelector = 'button:not([disabled]), [tabindex]:not([tabindex="-1"])';

    // Auto-focus close button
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
  }, [active]);

  if (!active) return null;

  // Portal ke `document.body`: overlay `fixed` tidak boleh terjebak di dalam
  // ancestor ber-`transform` (RevealSection) dan latar `#root` bisa di-`inert`.
  return createPortal(
    <div
      ref={lightboxRef}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85"
      onClick={onClose}
      role={error ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-busy={isLoading || undefined}
      aria-describedby={error ? statusId : undefined}
      aria-label={error ? `Foto ${title || 'area'} gagal dimuat` : isLoading ? `Memuat foto${title ? ` ${title}` : ''}` : `Foto: ${hideCaption ? title || photo?.caption : photo?.caption}`}
    >
      {/* Close button */}
      <Button
        variant="ghost"
        data-lightbox-close
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        className="absolute right-4 top-4 h-auto! rounded-full border-0 bg-white/10 p-2.5 text-white transition hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:translate-y-0! focus-visible:border-transparent"
        aria-label="Tutup pratinjau foto"
      >
        <X className="size-6" />
      </Button>

      {/* Prev / Next — min 44x44 touch target */}
      {showingPhoto && photos.length > 1 && (
        <>
          <Button
            variant="ghost"
            onClick={(e) => { e.stopPropagation(); onPrev(); }}
            className="absolute left-4 top-1/2 h-auto! -translate-y-1/2 rounded-full border-0 bg-white/10 p-4! text-white transition hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:-translate-y-1/2! focus-visible:border-transparent"
            aria-label="Foto sebelumnya"
          >
            <ChevronDown className="size-6 rotate-90" />
          </Button>
          <Button
            variant="ghost"
            onClick={(e) => { e.stopPropagation(); onNext(); }}
            className="absolute right-4 top-1/2 h-auto! -translate-y-1/2 rounded-full border-0 bg-white/10 p-4! text-white transition hover:bg-white/20 hover:text-white dark:hover:bg-white/20 active:-translate-y-1/2! focus-visible:border-transparent"
            aria-label="Foto berikutnya"
          >
            <ChevronDown className="size-6 -rotate-90" />
          </Button>
        </>
      )}

      {error ? (
        <div className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
          <Camera className="h-8 w-8 text-white/80" aria-hidden="true" />
          <p id={statusId} className="max-w-sm px-6 text-center text-sm text-white/80">{error}</p>
          <Button type="button" onClick={onClose} className="mt-2 h-auto rounded-full px-5 py-2.5 text-sm font-semibold">
            Tutup
          </Button>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col items-center gap-3" role="status" onClick={(e) => e.stopPropagation()}>
          <Loader2 className="h-8 w-8 animate-spin text-white/80" aria-hidden="true" />
          <p className="text-sm text-white/70">Memuat foto…</p>
        </div>
      ) : photo && (
      <div className="max-w-4xl px-16" onClick={(e) => e.stopPropagation()}>
        <img
          src={lightboxUrl(photo.url)}
          alt={hideCaption ? `${title || 'Foto'} - ${currentIndex + 1}` : photo.caption}
          className="max-h-[80vh] w-full rounded-lg object-contain"
          onError={(e) => { (e.target as HTMLImageElement).src = photo.url; }}
        />
        <div className="mt-4 text-center">
          {!hideCaption && <p className="text-lg font-semibold text-white">{photo.caption}</p>}
          {!hideCaption && photo.eventDate && <p className="mt-1 text-sm text-white/60">{photo.eventDate}</p>}
          {/* text-white/40 failed AA: 3.33:1 measured over the slate-950/85
              overlay (axe: 3.34, minimum alpha to reach 4.5:1 is 0.522).
              /70 gives 6.72:1 worst-case (white page behind the overlay) and
              keeps the counter subdued relative to the full-white caption. */}
          <p className="text-xs text-white/70">{currentIndex + 1} / {photos.length}</p>
        </div>
      </div>
      )}
    </div>,
    document.body,
  );
}
