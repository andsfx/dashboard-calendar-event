import { useEffect } from 'react';

interface PageMetaOptions {
  title: string;
  description?: string;
  robots?: string;
}

function setMetaContent(name: string, content: string): () => void {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  const existed = el !== null;
  const previousContent = el?.getAttribute('content') ?? null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
  const node = el;
  return () => {
    if (!existed) node.remove();
    else if (previousContent === null) node.removeAttribute('content');
    else node.setAttribute('content', previousContent);
  };
}

/**
 * usePageMeta — set document.title + meta description per halaman (client-side).
 * Untuk UX tab title / a11y; BUKAN untuk OG/crawler (crawler WA/FB tidak jalankan JS —
 * itu ditangani server-side di server/src/routes/extra.js). Restore saat unmount.
 * Robots di sini melengkapi X-Robots-Tag pada respons HTML viewer surat.
 */
export function usePageMeta({ title, description, robots }: PageMetaOptions) {
  useEffect(() => {
    const prevTitle = document.title;

    document.title = title;
    const restoreDescription = description !== undefined ? setMetaContent('description', description) : undefined;
    const restoreRobots = robots !== undefined ? setMetaContent('robots', robots) : undefined;

    return () => {
      document.title = prevTitle;
      restoreDescription?.();
      restoreRobots?.();
    };
  }, [title, description, robots]);
}
