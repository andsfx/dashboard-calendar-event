import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Newspaper, RefreshCw } from 'lucide-react';
import { NewsArticle } from '../types';
import { fetchNewsArticleBySlug } from '../utils/domainApi';
import { usePageMeta } from '../utils/pageMeta';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { PublicSiteFooter } from '../components/nav/PublicSiteFooter';
import { Button } from '../components/shadcn/button';
import { MarkdownBody } from '../components/shared/MarkdownBody';

function formatNewsDate(value?: string): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function NewsArticlePage({ isDark, onToggleDark }: Props) {
  const { slug } = useParams<{ slug: string }>();
  const [article, setArticle] = useState<NewsArticle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  usePageMeta({
    title: article ? `${article.title} - Berita Metropolitan Mall Bekasi` : 'Berita dan pengumuman - Metropolitan Mall Bekasi',
    description: article?.excerpt || 'Berita terbaru dan pengumuman resmi dari Metropolitan Mall Bekasi.',
  });


  useEffect(() => {
    if (!slug) {
      // Parameter kosong: tanpa ini skeleton loading bertahan selamanya.
      setArticle(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    setNotFound(false);
    fetchNewsArticleBySlug(slug)
      .then((data) => {
        if (cancelled) return;
        setArticle(data);
        setNotFound(!data);
      })
      .catch(() => {
        // Error jaringan bukan 404: artikel lama harus hilang agar detail
        // slug sebelumnya tidak tampil bersama banner gagal.
        if (cancelled) return;
        setArticle(null);
        setFetchError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug, retryCount]);

  return (
    <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      {/* Header */}
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>

      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="public-main public-main--reading outline-none">
        {/* Loading skeleton */}
        {isLoading && (
          <div className="animate-pulse">
            <div className="h-4 w-24 rounded bg-[var(--wf-rule)]" />
            <div className="mt-4 h-9 w-3/4 rounded bg-[var(--wf-rule)]" />
            <div className="mt-3 h-4 w-1/2 rounded bg-[var(--wf-board-2)]" />
            <div className="mt-8 aspect-[16/9] rounded-3xl bg-[var(--wf-rule)]" />
          </div>
        )}

        {/* Error / not found */}
        {!isLoading && (fetchError || notFound || !article) && (
          <div role="alert" className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <Newspaper className="h-7 w-7 text-[var(--wf-ink-muted)]" />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">{fetchError ? 'Berita gagal dimuat' : 'Berita tidak ditemukan.'}</h1>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">{fetchError ? 'Terjadi gangguan saat memuat artikel. Periksa koneksi internet kamu, lalu coba lagi.' : 'Artikel mungkin sudah dihapus atau belum diterbitkan.'}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/news"
                className="ui-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-[var(--wf-accent)] px-5 py-3 text-sm font-medium text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali ke berita
              </Link>
              {fetchError && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRetryCount(c => c + 1)}
                  className="ui-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)]! border border-[var(--wf-rule)]! px-5 py-3 text-sm font-medium text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! h-auto active:translate-y-0! hover:text-[var(--wf-ink-muted)]!"
                >
                  <RefreshCw className="size-4" />
                  Coba lagi
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Article */}
        {!isLoading && !fetchError && article && (
          <article className="min-w-0">
            <header className="public-intro">
              <h1 className="public-title break-words">{article.title}</h1>
              <div className="public-lead flex flex-wrap items-center gap-x-2 gap-y-1">
                {article.author && <span className="break-words font-medium text-[var(--wf-ink-muted)]">{article.author}</span>}
                {article.author && (article.publishedAt || article.createdAt) && <span>·</span>}
                <span>{formatNewsDate(article.publishedAt || article.createdAt)}</span>
              </div>
            </header>

            {article.coverImageUrl && (
              <img
                src={article.coverImageUrl}
                alt={article.title}
                className="public-card h-auto max-h-[70vh] w-full rounded-3xl object-contain"
              />
            )}

            {article.content && (
              <div className="mt-8 min-w-0 break-words sm:mt-10">
                <MarkdownBody content={article.content} />
              </div>
            )}

            <div className="mt-12 border-t border-[var(--wf-rule)] pt-6">
              <Link
                to="/news"
                className="ui-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-[var(--wf-accent)] px-5 py-3 text-sm font-medium text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali ke berita
              </Link>
            </div>
          </article>
        )}
      </main>

      <PublicSiteFooter />
    </div>
  );
}
