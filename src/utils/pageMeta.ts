import { useEffect } from 'react';

interface PageMetaOptions {
  title: string;
  description?: string;
  /**
   * Konten `<meta name="robots">`, mis. `'noindex, nofollow'` untuk halaman
   * yang memuat data pribadi (viewer surat). Tidak diisi = meta dibiarkan.
   */
  robots?: string;
}

function setMetaContent(name: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * usePageMeta — set document.title + meta description per halaman (client-side).
 * Untuk UX tab title / a11y; BUKAN untuk OG/crawler (crawler WA/FB tidak jalankan JS —
 * itu ditangani server-side di api/event-og.js). Restore nilai awal saat unmount.
 */
export function usePageMeta({ title, description, robots }: PageMetaOptions) {
  useEffect(() => {
    const prevTitle = document.title;
    const descEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prevDescription = descEl?.getAttribute('content') || '';
    const robotsEl = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const prevRobots = robotsEl?.getAttribute('content') || null;

    document.title = title;
    if (description) setMetaContent('description', description);
    if (robots) setMetaContent('robots', robots);

    return () => {
      document.title = prevTitle;
      if (description) setMetaContent('description', prevDescription);
      // Kembalikan meta robots ke keadaan semula: elemen yang tadinya tidak
      // ada dihapus supaya noindex tidak menempel di halaman berikutnya.
      if (robots) {
        const el = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
        if (prevRobots === null) el?.remove();
        else if (el) el.setAttribute('content', prevRobots);
      }
    };
  }, [title, description, robots]);
}
