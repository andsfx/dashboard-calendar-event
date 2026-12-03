import { RevealSection } from './CommunityRevealPrimitives';
import { MIN_RECOMMENDED_DAYS } from '../../constants/sop';

const STEPS: Array<{ num: string; title: string; desc: string }> = [
  { num: '01', title: 'Kirim konsep acaramu', desc: `Pilih tipe organisasi, isi formulir, lalu tulis konsep beserta preferensi area dan tanggal. Disarankan mengajukan minimal ${MIN_RECOMMENDED_DAYS} hari sebelum acara.` },
  { num: '02', title: 'Review tim Metmal Bekasi', desc: 'Tim kami meninjau kecocokan konsep dan mengecek jadwal dalam 5 hari kerja. Penanggung jawab acara (PIC) akan kami hubungi lewat WhatsApp untuk diskusi.' },
  { num: '03', title: 'Jadwal resmi terkunci', desc: 'Tanggal, area, dan daftar fasilitas resmi dikunci setelah ada konfirmasi bersama. Tim kami langsung bantu persiapannya.' },
  { num: '04', title: 'Hari H, acara jalan', desc: 'Kamu fokus menjalankan kegiatan dan bikin pengunjung senang, sementara tim kami mendukung kebutuhan teknis sesuai kesepakatan.' },
];

export function CommunitySteps() {
  return (
    <RevealSection id="how" className="scroll-mt-28 border-b border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-[clamp(64px,7.5vw,112px)] sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[clamp(2.25rem,3.7vw,3rem)] font-bold leading-tight text-[var(--wf-ink)]">
            Cuma 4 langkah biar acaramu tayang di sini
          </h2>
        </div>

        <ol className="mt-10 grid gap-x-8 gap-y-8 sm:mt-14 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {STEPS.map(s => (
            <li key={s.num} data-reveal-item className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 sm:block before:absolute before:left-6 before:top-12 before:-bottom-8 before:w-px before:bg-[var(--wf-rule-strong)] last:before:hidden sm:before:hidden lg:before:block lg:before:left-12 lg:before:right-[-2rem] lg:before:top-6 lg:before:bottom-auto lg:before:h-px lg:before:w-auto">
              <span className="relative z-10 flex size-12 items-center justify-center rounded-full border border-[var(--wf-accent)] bg-[var(--wf-board-2)] text-xl font-semibold tabular-nums text-[var(--wf-accent)] sm:mb-6">
                {s.num}
              </span>
              <div>
                <h3 className="mb-3 text-xl font-bold text-[var(--wf-ink)]">{s.title}</h3>
                <p className="max-w-[36ch] text-[0.9375rem] leading-6 text-[var(--wf-ink-muted)]">{s.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </RevealSection>
  );
}
