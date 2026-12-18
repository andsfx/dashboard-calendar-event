/**
 * Image Optimization Utility
 *
 * Uses wsrv.nl (free, open-source image CDN) to resize and convert
 * R2 photos to WebP on-the-fly. Results are cached at wsrv.nl's edge.
 *
 * Savings: ~7MB JPG originals → ~27KB WebP thumbnails (99.6% reduction)
 *
 * Future: Can be migrated to Cloudflare Workers Image Resizing
 * when enabled on the metmalcommunityspace.web.id zone.
 */

const R2_PUBLIC_URL = (import.meta.env.VITE_R2_PUBLIC_URL || '').replace(/\/$/, '');

interface ImgOptions {
  /** Target width in pixels */
  w?: number;
  /** Target height in pixels (omit for auto) */
  h?: number;
  /** Quality 1-100 */
  q?: number;
  /** Fit mode: cover | contain | inside | outside */
  fit?: 'cover' | 'contain' | 'inside' | 'outside';
}

function isR2Url(url: string): boolean {
  if (!url || !R2_PUBLIC_URL) return false;
  return url.startsWith(R2_PUBLIC_URL);
}

/** Normalize R2 URL by removing double slashes in path */
function normalizeUrl(url: string): string {
  // Fix double slashes in path (e.g. https://cdn.example.com//gallery/... → https://cdn.example.com/gallery/...)
  // `_match` = parameter posisional pertama callback replace; wajib ada
  // (dengan prefiks `_`) supaya `protocol` tetap menerima grup kedua.
  return url.replace(/(https?:\/\/)|(\/)+/g, (_match, protocol) => protocol || '/');
}

/**
 * Generate an optimized image URL via wsrv.nl image proxy.
 * Falls back to the original URL if it's not from R2.
 */
export function imgUrl(originalUrl: string, options: ImgOptions = {}): string {
  if (!isR2Url(originalUrl)) return originalUrl;

  const normalized = normalizeUrl(originalUrl);
  const params = new URLSearchParams();
  params.set('url', normalized);
  if (options.w) params.set('w', String(options.w));
  if (options.h) params.set('h', String(options.h));
  if (options.q) params.set('q', String(options.q));
  if (options.fit) params.set('fit', options.fit);
  params.set('output', 'webp');

  return `https://wsrv.nl/?${params.toString()}`;
}

/** Gallery index cover thumbnail (480px) */
export function thumbUrl(url: string): string {
  return imgUrl(url, { w: 480, q: 70, fit: 'cover' });
}

/**
 * Poster/flyer event (4:3, 768×576).
 *
 * Mayoritas poster & cover album yang diunggah admin adalah 4:3 (terukur:
 * 5328×4000 = 1.333). Sebelumnya banner memakai `thumbUrl()` (hanya `w=480`,
 * tanpa `h`) sehingga CDN mengembalikan 480×360 dan pemotongan 16:10
 * sepenuhnya terjadi di CSS — plus hero meng-upscale 480 px ke >1000 px CSS.
 * Helper ini meminta 4:3 eksplisit pada 768 px agar poster 4:3 tampil utuh
 * di kotak banner yang juga 4:3, dan cukup tajam untuk hero.
 */
export function posterThumbUrl(url: string): string {
  return imgUrl(url, { w: 768, h: 576, q: 75, fit: 'cover' });
}

/** Album grid photo (640px) */
export function gridUrl(url: string): string {
  return imgUrl(url, { w: 640, q: 75 });
}

/** Lightbox full-view (1600px, higher quality) */
export function lightboxUrl(url: string): string {
  return imgUrl(url, { w: 1600, q: 85 });
}

/** Admin thumbnail (200px) */
export function adminThumbUrl(url: string): string {
  return imgUrl(url, { w: 200, q: 65 });
}
