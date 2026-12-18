/**
 * Helper validasi URL sisi klien agar tautan & iframe dari DB atau konfigurasi
 * tidak pernah memuat skema berbahaya (javascript:, data:, vbscript:) atau host asing.
 */

export function toSafeHttpUrl(raw: string | null | undefined): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // URL tidak valid
  }
  return undefined;
}

export interface InstagramEmbedTarget {
  embedSrc: string;
  safeHref: string;
}

/**
 * Validasi URL post/reel Instagram dengan `new URL()` + whitelist hostname
 * `instagram.com` / `*.instagram.com`. Mendukung `/p/<kode>` dan `/reel/<kode>`.
 */
export function parseInstagramEmbedUrl(raw: string | null | undefined): InstagramEmbedTarget | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'instagram.com' && !host.endsWith('.instagram.com')) return null;
    const match = parsed.pathname.match(/^\/(p|reel)\/([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const kind = match[1];
    const code = match[2];
    if (!kind || !code) return null;
    return {
      embedSrc: `https://www.instagram.com/${kind}/${code}/embed/captioned`,
      safeHref: `https://www.instagram.com/${kind}/${code}/`,
    };
  } catch {
    return null;
  }
}
