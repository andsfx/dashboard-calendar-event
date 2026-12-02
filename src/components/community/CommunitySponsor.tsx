import { Link } from 'react-router-dom';
import { Button } from '../shadcn/button';
import { RevealSection } from './CommunityRevealPrimitives';

/**
 * Peluang sponsor adalah section sendiri, bukan baris di dalam Keuntungan
 * (keputusan pengguna 2026-11-29, `docs/AUDIT-landing-prototype-2026-11-29.md`
 * §3.4). Prototipe merendernya sebagai satu tumpukan vertikal sederhana, jadi
 * tidak ada grid dua kolom di sini: satu fokus, satu CTA ke `/sponsor`.
 */
export function CommunitySponsor() {
  return (
    <RevealSection id="sponsor" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-5">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--wf-ink-muted)]">
          Peluang tambahan (opsional)
        </p>
        <h2 className="max-w-2xl text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
          Dukungan promosi sampai peluang Lead Sponsor
        </h2>
        <p className="max-w-[60ch] text-base leading-7 text-[var(--wf-ink-muted)]">
          Kami bisa bantu menghubungkan acaramu dengan mitra atau tenant yang sejalan untuk kolaborasi promosi maupun peluang Lead Sponsor.
        </p>
        <Button
          asChild
          className="h-auto! min-h-11 rounded-[var(--radius-control)] bg-[var(--wf-cta)]! px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)]! transition-colors hover:bg-[var(--wf-accent-hover)]! ui-focus-ring"
        >
          <Link to="/sponsor">Lihat peluang Lead Sponsor</Link>
        </Button>
        <p className="max-w-[60ch] text-sm leading-6 text-[var(--wf-ink-muted)]">
          Dukungan sponsor berbentuk kolaborasi promosi atau koneksi mitra, bukan dana tunai dari mall. Ketersediaannya mengikuti hasil review.
        </p>
      </div>
    </RevealSection>
  );
}
