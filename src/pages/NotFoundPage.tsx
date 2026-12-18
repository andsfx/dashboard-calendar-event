import { ArrowLeft, SearchX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/shadcn/button';
import { Card } from '../components/shadcn/card';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { PublicSiteFooter } from '../components/nav/PublicSiteFooter';
interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

/** Fallback route untuk URL yang tidak dikenal — cegah blank page di SPA. */
export function NotFoundPage({ isDark, onToggleDark }: Props) {
  const navigate = useNavigate();
  return (
    <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)]">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>
      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />
      <main id="konten-utama" tabIndex={-1} className="public-main public-main--reading flex min-h-[60vh] items-center justify-center outline-none">
        <div className="w-full max-w-xl text-center">
        <Card className="public-card block! overflow-visible! rounded-3xl! border-[var(--wf-rule)]! bg-[var(--wf-board)]! p-6! text-[var(--wf-ink)] shadow-[var(--wf-shadow)]! ring-0! sm:p-10!">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-accent-soft)]">
          <SearchX className="h-7 w-7 text-[var(--wf-accent)]" />
        </div>
        <h1 className="public-title mt-6">Halaman tidak ditemukan</h1>
        <p className="mt-4 text-base leading-7 text-[var(--wf-ink-muted)]">
          Halaman yang kamu cari tidak ada atau sudah dipindah. Kembali ke beranda untuk lanjut jelajah.
        </p>
        <Button
          type="button"
          variant="ghost"
          onClick={() => navigate('/')}
          className="ui-focus-ring mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold text-[var(--wf-accent-ink)] shadow-lg transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! h-auto border-0 rounded-full! font-bold! active:translate-y-0!"
        >
          <ArrowLeft className="size-4" />
          Kembali ke beranda
        </Button>
        </Card>
        </div>
      </main>
      <PublicSiteFooter />
    </div>
  );
}