import { useCallback, useState, useEffect } from 'react';
import { ArrowRight, ArrowUpRight, Newspaper } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../shadcn/button';
import { NewsArticle } from '../../types';
import { fetchNewsArticles } from '../../utils/domainApi';
import { RevealSection } from './CommunityRevealPrimitives';

const focusRing = 'ui-focus-ring';

function formatNewsDate(value?: string): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function SkeletonNews() {
  return (
    <div className="mx-auto max-w-7xl">
      <div className="max-w-2xl">
        <div className="h-10 w-72 max-w-full rounded-lg bg-[var(--wf-rule)]" />
        <div className="mt-4 h-4 w-96 max-w-full rounded bg-[var(--wf-rule)]" />
      </div>
      <div className="mt-10 border-t border-[var(--wf-rule)]">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="grid grid-cols-[2rem_minmax(0,1fr)_2.75rem] items-start gap-3 border-b border-[var(--wf-rule)] py-6 sm:grid-cols-[2.5rem_minmax(0,1fr)_2.75rem] sm:gap-5 sm:py-7">
            <div className="h-7 w-7 rounded bg-[var(--wf-rule)]" />
            <div>
              <div className="h-3 w-32 rounded bg-[var(--wf-rule)]" />
              <div className="mt-3 h-6 w-3/4 rounded bg-[var(--wf-rule)]" />
              <div className="mt-3 h-4 w-11/12 rounded bg-[var(--wf-board-2)]" />
            </div>
            <div className="h-11 w-11 rounded-full bg-[var(--wf-rule)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CommunityNews() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadArticles = useCallback(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(false);
    fetchNewsArticles()
      .then((data) => { if (!cancelled) setArticles(data); })
      .catch(() => { if (!cancelled) { setArticles([]); setLoadError(true); } })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => loadArticles(), [loadArticles]);

  if (isLoading) {
    return (
      <section id="news" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
        <SkeletonNews />
      </section>
    );
  }

  return (
    <section id="news" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <RevealSection as="div" className="max-w-2xl" refreshKey={`${articles.length}:${loadError}`}>
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[var(--wf-ink)]">
            Kabar terbaru dari Metmal Bekasi
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
            Info kegiatan mall, komunitas, hingga program tenant Metmal Bekasi.
          </p>
        </RevealSection>

        {articles.length > 0 && (
          <div className="mt-10 sm:mt-14">
            <ol className="border-t border-[var(--wf-rule)]">
              {articles.slice(0, 3).map((article, index) => (
                <li
                  key={article.id}
                  data-reveal-item
                  className="grid grid-cols-[2rem_minmax(0,1fr)_2.75rem] items-start gap-3 border-b border-[var(--wf-rule)] py-6 sm:grid-cols-[2.5rem_minmax(0,1fr)_2.75rem] sm:gap-5 sm:py-7"
                >
                  <span className="pt-0.5 font-display text-xl font-medium leading-7 text-[var(--wf-accent)]" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm leading-6 text-[var(--wf-ink-muted)]">
                      {formatNewsDate(article.publishedAt || article.createdAt)}
                      {article.author && <><span aria-hidden="true"> · </span>{article.author}</>}
                      <span aria-hidden="true"> · </span>
                      <Link to={`/news/${article.slug}`} className={`inline-flex items-center gap-1 font-semibold text-[var(--wf-accent)] underline-offset-4 hover:underline ${focusRing}`}>
                        Baca berita
                      </Link>
                    </p>
                    <h3 className="mt-2 text-xl font-semibold leading-tight tracking-[-0.025em] sm:text-2xl">
                      <Link to={`/news/${article.slug}`} className={`rounded-sm text-[var(--wf-ink)] underline-offset-4 hover:text-[var(--wf-accent)] hover:underline ${focusRing}`}>
                        {article.title}
                      </Link>
                    </h3>
                    {article.excerpt && (
                      <p className="mt-3 max-w-[70ch] text-base leading-7 text-[var(--wf-ink-muted)]">{article.excerpt}</p>
                    )}
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="icon"
                    className={`mt-1 h-11! w-11! rounded-full! border-[var(--wf-rule)]! bg-transparent! text-[var(--wf-accent)]! hover:bg-[var(--wf-board-2)]! active:translate-y-0! ${focusRing}`}
                  >
                    <Link to={`/news/${article.slug}`} aria-label={`Baca ${article.title}`}>
                      <ArrowUpRight className="size-5" aria-hidden="true" />
                    </Link>
                  </Button>
                </li>
              ))}
            </ol>

            <div className="mt-8">
              <Button
                asChild
                variant="outline"
                className={`h-auto! min-h-11 rounded-[var(--radius-control)]! border-[var(--wf-rule)]! bg-transparent! px-5! py-2.5! text-sm font-semibold text-[var(--wf-ink)]! hover:bg-[var(--wf-board-2)]! active:translate-y-0! ${focusRing}`}
              >
                <Link to="/news">
                  <Newspaper className="size-4" aria-hidden="true" />
                  Lihat semua berita
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        )}

        {!isLoading && loadError && (
          <div className="mt-10 sm:mt-14" role="alert">
            <p className="text-base leading-7 text-[var(--wf-ink-muted)]">Berita belum bisa dimuat. Periksa koneksi kamu, lalu coba lagi.</p>
            <Button
              type="button"
              variant="outline"
              onClick={loadArticles}
              className={`mt-4 h-auto! min-h-11 rounded-[var(--radius-control)]! border-[var(--wf-rule)]! bg-transparent! px-5! py-2.5! text-sm font-semibold text-[var(--wf-ink)]! hover:bg-[var(--wf-board-2)]! active:translate-y-0! ${focusRing}`}
            >
              Coba lagi
            </Button>
          </div>
        )}

        {!isLoading && !loadError && articles.length === 0 && (
          <div className="mt-10 sm:mt-14">
            <p className="text-base leading-7 text-[var(--wf-ink-muted)]">Belum ada berita.</p>
          </div>
        )}
      </div>
    </section>
  );
}
