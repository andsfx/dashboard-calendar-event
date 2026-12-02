import { ReactNode } from 'react';
import { Armchair, Gavel, Lightbulb, MapPin, Mic2, Speaker } from 'lucide-react';
import { RevealSection } from './CommunityRevealPrimitives';

const FACILITIES: Array<{ icon: ReactNode; title: string; detail: string }> = [
  { icon: <Mic2 className="h-5 w-5" aria-hidden="true" />, title: 'Panggung dan rangka latar', detail: 'Panggung siap pakai dengan rangka latar yang materinya sesuai tema acara kamu.' },
  { icon: <Speaker className="h-5 w-5" aria-hidden="true" />, title: 'Sound system 10.000 watt', detail: 'Sound system 10.000 watt lengkap dengan operator berpengalaman.' },
  { icon: <Lightbulb className="h-5 w-5" aria-hidden="true" />, title: 'Lighting', detail: 'Tata cahaya panggung yang mendukung jalannya acara kamu.' },
  { icon: <Armchair className="h-5 w-5" aria-hidden="true" />, title: '50 kursi penonton', detail: '50 kursi penonton yang bisa ditata ulang sesuai kebutuhan acara kamu.' },
  { icon: <MapPin className="h-5 w-5" aria-hidden="true" />, title: 'Area lantai 3', detail: 'Lokasi strategis di lantai 3 Metropolitan Mall Bekasi dan mudah diakses pengunjung.' },
  { icon: <Gavel className="h-5 w-5" aria-hidden="true" />, title: 'Meja juri', detail: 'Meja juri tersedia untuk kompetisi, audisi, atau ujian kenaikan kelas.' },
];

export function CommunityFacilities() {
  return (
    <RevealSection id="facilities" className="scroll-mt-28 border-b border-[var(--wf-rule)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Semua sudah disiapkan.
          </h2>
          <p className="mt-4 max-w-[65ch] text-base leading-7 text-[var(--wf-ink-muted)]">
            Dari panggung sampai meja juri, fasilitas siap pakai tanpa biaya sewa.
          </p>
          <p className="mt-3 max-w-[65ch] text-sm leading-7 text-[var(--wf-ink-muted)]">
            Berlaku sesuai review dan jadwal. Kamu cukup fokus menyiapkan konsep acara.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:mt-14 sm:grid-cols-2 lg:mt-16 lg:grid-cols-3">
          {FACILITIES.map((f, index) => (
            <article key={f.title} data-reveal-item className="flex min-h-64 flex-col items-start rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-6 sm:p-8">
              <div className="mb-9 flex w-full items-start justify-between gap-3">
                <span className="text-[var(--wf-accent)] [&_svg]:h-10 [&_svg]:w-10">{f.icon}</span>
                <span className="text-sm tabular-nums text-[var(--wf-ink-muted)]">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="mt-auto">
                <h3 className="text-2xl font-bold leading-tight text-[var(--wf-ink)]">{f.title}</h3>
                <p className="mt-3 text-[0.9375rem] leading-6 text-[var(--wf-ink-muted)]">{f.detail}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </RevealSection>
  );
}
