import { ReactNode } from 'react';
import { Megaphone, PackageCheck, Sprout } from 'lucide-react';
import { Card } from '../shadcn/card';
import { RevealSection } from './CommunityRevealPrimitives';

const BENEFITS: Array<{ icon: ReactNode; title: string; desc: string }> = [
  {
    icon: <Megaphone className="h-6 w-6" aria-hidden="true" />,
    title: 'Dibantu promosi',
    desc: 'Materi promosi dari acaramu kami bantu tayangkan di media sosial, layar informasi mall, dan kanal resmi Metmal Bekasi.',
  },
  {
    icon: <Sprout className="h-6 w-6" aria-hidden="true" />,
    title: 'Jejaring & kolaborasi',
    desc: 'Jangkau ribuan pengunjung mall setiap hari sekaligus buka peluang kolaborasi bareng komunitas dan penyelenggara lain.',
  },
  {
    icon: <PackageCheck className="h-6 w-6" aria-hidden="true" />,
    title: 'Area & fasilitas tanpa biaya sewa',
    desc: 'Mulai dari pilihan area strategis sampai perlengkapan penunjang acara bisa dipakai tanpa biaya sewa sesuai hasil review.',
  },
];

/**
 * Naskah revisi v2 §5: `#benefits` = H2 "Keuntungan mengadakan acara di
 * Metmal." + subjudul + tiga kartu keuntungan. Peluang sponsor TIDAK ada di
 * sini — ia section sendiri (`#sponsor`, CommunitySponsor) setelah bagian ini
 * (keputusan pengguna 2026-11-29, audit §3.4). Kartu inline lama dihapus agar
 * H2 dan link `/sponsor` tidak tampil dua kali di satu halaman.
 */
export function CommunityBenefits() {
  return (
    <RevealSection id="benefits" className="scroll-mt-28 border-b border-[var(--border-subtle)] bg-[var(--surface-tint)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[var(--wf-ink)]">
            Kenapa banyak yang pilih bikin acara di Metmal Bekasi
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--wf-ink-muted)]">
            Bukan cuma dapat tempat, acaramu juga ikut kami bantu ramaikan biar makin banyak yang datang.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:mt-14 md:grid-cols-3">
          {BENEFITS.map((b) => (
            <Card key={b.title} data-reveal-item className="gap-0! rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-6! shadow-[var(--wf-shadow)] ring-0!">
              <span className="flex size-12 items-center justify-center rounded-[var(--radius-control)] bg-[var(--wf-tint)] text-[var(--wf-accent)]">
                {b.icon}
              </span>
              <h3 className="mt-4 text-lg font-semibold leading-tight text-[var(--wf-ink)]">{b.title}</h3>
              <p className="mt-2 text-base leading-7 text-[var(--wf-ink-muted)]">{b.desc}</p>
            </Card>
          ))}
        </div>
      </div>
    </RevealSection>
  );
}
