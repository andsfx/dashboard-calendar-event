import { RevealSection } from './CommunityRevealPrimitives';

const STEPS: Array<{ num: string; title: string; desc: string }> = [
  { num: '01', title: 'Daftar dan kirim', desc: 'Pilih tipe organisasi, isi formulir pendaftaran, dan tulis rencana acara kamu.' },
  { num: '02', title: 'Review tim mall', desc: 'Tim kami meninjau pengajuan dalam 5 hari kerja. PIC dihubungi untuk diskusi jadwal.' },
  { num: '03', title: 'Konfirmasi dan persiapan', desc: 'Setelah jadwal disetujui, kami siapkan venue dan peralatan sesuai kesepakatan.' },
  { num: '04', title: 'Hari H', desc: 'Acara dimulai. Kamu fokus menjalankan kegiatan, tim kami mendukung kebutuhan teknis.' },
];

export function CommunitySteps() {
  return (
    <RevealSection id="how" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Cukup 4 langkah untuk mendaftar.
          </h2>
        </div>

        <ol className="mt-10 grid gap-x-8 sm:mt-14 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {STEPS.map((s, index) => (
            <li key={s.num} data-reveal-item className="border-t border-[var(--wf-rule)] pt-5">
              <span className={`mb-6 flex size-12 items-center justify-center rounded-full border text-xl font-semibold tabular-nums ${index === 0 ? 'border-[var(--wf-accent)] bg-[var(--wf-accent)] text-[var(--wf-accent-ink)]' : 'border-[var(--wf-rule-control)] text-[var(--wf-ink)]'}`}>
                {s.num}
              </span>
              <h3 className="mb-3 text-xl font-bold text-[var(--wf-ink)]">{s.title}</h3>
              <p className="max-w-[36ch] text-[0.9375rem] leading-6 text-[var(--wf-ink-muted)]">{s.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </RevealSection>
  );
}
