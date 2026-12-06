import { ReactNode } from 'react';
import { Armchair, Gavel, Lightbulb, MapPin, Mic2, Speaker } from 'lucide-react';
import { Card } from '../shadcn/card';
import { RevealSection } from './CommunityRevealPrimitives';

const FACILITIES: Array<{ icon: ReactNode; title: string; detail: string }> = [
  { icon: <MapPin className="h-5 w-5" aria-hidden="true" />, title: 'Pilihan area indoor & outdoor', detail: 'Bebas pilih suasana yang pas, mulai dari area panggung di dalam mall, koridor pameran, sampai ruang terbuka.' },
  { icon: <Mic2 className="h-5 w-5" aria-hidden="true" />, title: 'Panggung & rangka latar', detail: 'Tersedia di area panggung, lengkap dengan rangka latar siap pasang. Kamu cukup siapkan materi cetaknya sesuai tema acaramu.' },
  { icon: <Speaker className="h-5 w-5" aria-hidden="true" />, title: 'Sound system 10.000 watt', detail: 'Daya audio hingga 10.000 watt lengkap dengan operator berpengalaman untuk kebutuhan acara di area panggung.' },
  { icon: <Lightbulb className="h-5 w-5" aria-hidden="true" />, title: 'Lighting acara', detail: 'Tata cahaya di area panggung untuk mendukung kenyamanan dan suasana kegiatan kamu.' },
  { icon: <Armchair className="h-5 w-5" aria-hidden="true" />, title: '50 kursi penonton', detail: 'Tata letak fleksibel yang bisa diatur ulang menyesuaikan format acaramu.' },
  { icon: <Gavel className="h-5 w-5" aria-hidden="true" />, title: 'Meja juri', detail: 'Siap dipakai khusus untuk kebutuhan kompetisi, audisi, lomba, atau ujian kenaikan kelas.' },
];

export function CommunityFacilities() {
  return (
    <RevealSection id="facilities" className="scroll-mt-28 border-b border-[var(--border-subtle)] bg-[var(--surface-base)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Tinggal bawa konsep, perlengkapannya kami bantu siapkan
          </h2>
          <p className="mt-4 max-w-[65ch] text-base leading-7 text-[var(--wf-ink-muted)]">
            Dari pilihan area acara sampai peralatan teknis, fasilitas dasar siap dipakai tanpa biaya sewa.
          </p>
          <p className="mt-3 max-w-[65ch] text-sm leading-7 text-[var(--wf-ink-muted)]">
            Jenis fasilitas seperti panggung dan sound system menyesuaikan area pilihanmu, hasil review tim, dan jadwal yang tersedia.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:mt-14 lg:mt-16 lg:grid-cols-3 lg:gap-5">
          {FACILITIES.map((f, index) => (
            <Card role="article" key={f.title} data-reveal-item className="flex min-w-0 flex-col items-start gap-0! overflow-visible! rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-4! break-words shadow-[var(--wf-shadow)] ring-0! lg:p-6!">
              <div className="mb-9 flex w-full items-start justify-between gap-3">
                <span className="text-[var(--wf-accent)] [&_svg]:h-10 [&_svg]:w-10">{f.icon}</span>
                <span className="text-sm tabular-nums text-[var(--wf-ink-muted)]">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="mt-auto w-full min-w-0">
                <h3 className="text-2xl font-bold leading-tight text-[var(--wf-ink)]">{f.title}</h3>
                <p className="mt-3 text-[0.9375rem] leading-6 text-[var(--wf-ink-muted)]">{f.detail}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </RevealSection>
  );
}
