import { Link } from 'react-router-dom';
import promotionPhoto from '../../assets/landing/festival-minang.jpg';
import { Button } from '../shadcn/button';
import { Card } from '../shadcn/card';

export function CommunitySponsor() {
  return (
    <section id="sponsor" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="flex min-w-0 flex-col items-start gap-5">
          <p className="text-sm font-semibold text-[var(--wf-ink-muted)]">Peluang tambahan (opsional)</p>
          <h2 className="max-w-2xl text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Dukungan promosi sampai peluang Lead Sponsor
          </h2>
          <p className="max-w-[60ch] text-base leading-7 text-[var(--wf-ink-muted)]">
            Kami bisa bantu menghubungkan acaramu dengan mitra atau tenant yang sejalan untuk kolaborasi promosi maupun peluang Lead Sponsor.
          </p>
          <Button asChild className="h-auto! min-h-11 max-w-full whitespace-normal rounded-[var(--radius-control)] bg-[var(--wf-cta)]! px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)]! transition-colors hover:bg-[var(--wf-accent-hover)]! ui-focus-ring">
            <Link to="/sponsor">Lihat peluang Lead Sponsor</Link>
          </Button>
          <p className="max-w-[60ch] text-sm leading-6 text-[var(--wf-ink-muted)]">
            Dukungan sponsor berbentuk kolaborasi promosi atau koneksi mitra, bukan dana tunai dari mall. Ketersediaannya mengikuti hasil review.
          </p>
        </div>
        <Card className="gap-0! rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)]! p-0! shadow-none! ring-0!">
          <figure className="min-w-0">
            <img src={promotionPhoto} alt="Pengunjung berfoto bersama figur promosi di depan gerai minuman" width={2200} height={1652} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
            <figcaption className="p-5 sm:p-6">
              <p className="text-base font-semibold text-[var(--wf-ink)]">Aktivitas pengunjung di area tenant</p>
              <p className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">Materi acaramu dapat dibantu tayangkan melalui kanal resmi sesuai hasil review.</p>
              <ul aria-label="Kanal dukungan promosi" className="mt-5 grid gap-3 border-t border-[var(--wf-rule)] pt-4 text-sm font-semibold text-[var(--wf-ink)] sm:grid-cols-3">
                <li>Media sosial resmi</li>
                <li>Layar informasi mall</li>
                <li>Kolaborasi tenant</li>
              </ul>
            </figcaption>
          </figure>
        </Card>
      </div>
    </section>
  );
}
