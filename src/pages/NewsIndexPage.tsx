import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Newspaper, RefreshCw } from 'lucide-react';
import { NewsArticle } from '../types';
import { fetchNewsArticles } from '../utils/domainApi';
import { thumbUrl } from '../utils/imageOptim';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { PublicSiteFooter } from '../components/nav/PublicSiteFooter';
import { Button } from '../components/shadcn/button';
import { Card } from '../components/shadcn/card';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { usePageMeta } from '../utils/pageMeta';

function formatNewsDate(value?: string): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function NewsIndexPage({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Berita dan pengumuman - Metropolitan Mall Bekasi',
    description: 'Berita terbaru dan pengumuman resmi dari Metropolitan Mall Bekasi.',
  });

  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    fetchNewsArticles()
      .then((data) => { if (!cancelled) setArticles(data); })
      .catch(() => {
        if (!cancelled) { setArticles([]); setFetchError(true); }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [retryCount]);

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

      <main id="konten-utama" tabIndex={-1} className="public-main outline-none">
        {/* Page title */}
        <RevealSection as="div" className="public-intro" refreshKey={articles.length}>
          <div>
            <h1 className="public-title break-words">Berita</h1>
            <p className="public-lead">Kabar dan informasi terbaru dari Metropolitan Mall Bekasi</p>
          </div>
        </RevealSection>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="public-card animate-pulse gap-0 rounded-3xl py-0 ring-0">
                <div className="aspect-[16/9] bg-[var(--wf-rule)]" />
                <div className="p-5 sm:p-6">
                  <div className="h-4 w-3/4 rounded bg-[var(--wf-rule)]" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-[var(--wf-board-2)]" />
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Error state */}
        {!isLoading && fetchError && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <RefreshCw className="h-7 w-7 text-red-500 dark:text-red-400" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Gagal memuat data</p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">Terjadi kesalahan saat memuat berita. Periksa koneksi internet kamu.</p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRetryCount(c => c + 1)}
              className="ui-focus-ring mt-6 inline-flex min-h-11 items-center gap-2 whitespace-normal! rounded-[var(--radius-control)]! bg-[var(--wf-accent)] px-5 py-3 text-sm font-medium text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! h-auto border-0 active:translate-y-0! hover:text-[var(--wf-accent-ink)]!"
            >
              <RefreshCw className="size-4" />
              Coba lagi
            </Button>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !fetchError && articles.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <Newspaper className="h-7 w-7 text-[var(--wf-ink-muted)]" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Belum ada berita</p>
            <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">Artikel berita akan muncul di sini.</p>
          </div>
        )}

        {/* Article grid — kartu berisi <Link>, jadi di luar subtree reveal. */}
        {!isLoading && !fetchError && articles.length > 0 && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <Link
                key={article.id}
                to={`/news/${article.slug}`}
                data-reveal-item
                className="public-card ui-focus-ring group flex min-w-0 flex-col overflow-hidden transition-shadow hover:shadow-lg"
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-[var(--wf-board-2)]">
                  {article.coverImageUrl ? (
                    <img
                      src={thumbUrl(article.coverImageUrl)}
                      alt={article.title}
                      className="h-full w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.05] motion-reduce:transform-none"
                      loading="lazy"
                      width={640}
                      height={360}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[var(--wf-board-2)]">
                      <Newspaper className="h-8 w-8 text-[var(--wf-rule-strong)]" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <h2 className="break-words text-xl font-bold leading-snug text-[var(--wf-ink)] line-clamp-3">{article.title}</h2>
                  {article.excerpt && (
                    <p className="mt-3 break-words text-sm leading-6 text-[var(--wf-ink-muted)] line-clamp-3">{article.excerpt}</p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 text-xs leading-5 text-[var(--wf-ink-muted)]">
                    {article.author && <span className="break-words">{article.author}</span>}
                    {article.author && (article.publishedAt || article.createdAt) && <span>·</span>}
                    <span>{formatNewsDate(article.publishedAt || article.createdAt)}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <PublicSiteFooter />
    </div>
  );
}
