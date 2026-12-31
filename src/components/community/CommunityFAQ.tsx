import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '../shadcn/button';
import { RevealSection } from './CommunityRevealPrimitives';
import { Card } from '../shadcn/card';
import { isGsapMotionLoaded, loadGsapMotion } from '../../lib/gsapMotion';
import { MIN_RECOMMENDED_DAYS } from '../../constants/sop';

const FAQS: Array<[string, string]> = [
  ['Beneran gratis? Ada biaya tersembunyi?', 'Tidak ada biaya sewa area dan fasilitas dasar yang disepakati, selama konsep acaramu lolos review dan jadwal tersedia. Biaya produksi pribadi seperti cetak backdrop, dekorasi tambahan, atau konsumsi tetap menjadi tanggung jawab penyelenggara.'],
  ['Apakah semua area otomatis dapat panggung dan sound system?', 'Tidak semua area sama. Panggung permanen dan sound system hingga 10.000 watt tersedia di area panggung, sedangkan area seperti Lorong Bekasi atau Parkir Timur menyesuaikan ruang dan kesepakatan tim.'],
  ['Kalau sudah kirim formulir, apakah tanggalnya langsung terkunci?', `Belum otomatis terkunci. Mengirim formulir adalah tahap pengajuan awal. Sebaiknya ajukan minimal ${MIN_RECOMMENDED_DAYS} hari sebelum acara; tim kami akan mengecek jadwal dan menghubungi PIC dalam 5 hari kerja untuk konfirmasi resmi.`],
  ['Apakah Lead Sponsor berarti dapat dana tunai dari mall?', 'Bukan dana tunai langsung dari mall. Melalui peluang ini, kami membantu dukungan promosi dan menghubungkan acaramu dengan mitra atau tenant yang relevan sesuai hasil review.'],
  ['Siapa saja yang boleh mengajukan acara?', 'Semua komunitas, sekolah, kampus, UMKM, perusahaan, EO, NGO, sampai instansi bisa mengajukan acara. Pastikan konsepnya jelas dan sesuai ketentuan Metropolitan Mall Bekasi.'],
  ['Apakah bisa berkolaborasi dengan penyelenggara lain?', 'Bisa banget. Kami siap membantu menghubungkan acaramu dengan komunitas atau penyelenggara lain yang sudah terdaftar di Metmal Bekasi.'],
  ['Apa saja syarat dokumen saat mengajukan acara?', 'Cukup siapkan konsep dan tujuan acara yang jelas. Kamu bisa melampirkan profil organisasi atau Proposal Event di formulir (opsional, tapi membantu mempercepat review).'],
];

const focusRing = 'ui-focus-ring';

/** Durasi buka/tutup akordeon (GSAP; CSS `.faq-panel` hanya pre-state + end-state). */
const FAQ_DURATION_MS = 300;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function FaqItem({
  question,
  answer,
  index,
  isOpen,
  onToggle,
}: {
  question: string;
  answer: string;
  index: number;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prevOpen = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    // Mount pertama: keadaan terbuka awal tidak dianimasikan (end state CSS langsung).
    if (prevOpen.current === null) {
      prevOpen.current = isOpen;
      return;
    }
    if (prevOpen.current === isOpen) return;
    prevOpen.current = isOpen;

    // Reduced motion / chunk belum termuat: class `.faq-panel-open` sudah memberi
    // end state; tanpa tween.
    if (prefersReducedMotion() || !isGsapMotionLoaded()) return;

    let cancelled = false;
    let tween: { kill: () => void } | undefined;

    void loadGsapMotion()
      .then(({ gsap, outExpo }) => {
        if (cancelled || !panel.isConnected) return;
        const content = panel.firstElementChild as HTMLElement | null;
        if (!content) return;

        // Guard tinggi nol (jsdom / konten belum ter-layout): tanpa nilai ukur,
        // tween height akan macet di 0 dan panel tertahan tertutup. Lewati tween
        // dan serahkan end state ke class `.faq-panel-open`/tertutup.
        if (content.scrollHeight === 0) return;

        if (isOpen) {
          const openHeight = content.scrollHeight;
          panel.style.visibility = 'visible';
          tween = gsap.fromTo(
            panel,
            { height: 0, opacity: 0 },
            {
              height: openHeight,
              opacity: 1,
              duration: FAQ_DURATION_MS / 1000,
              ease: outExpo,
              immediateRender: true,
              onComplete: () => {
                panel.style.height = 'auto';
              },
            },
          );
        } else {
          // Panel sudah dibalik ke `height:0` oleh class tertutup; ukur isi
          // (scrollHeight) sebagai titik awal, bukan offsetHeight panel.
          const closedHeight = content.scrollHeight;
          tween = gsap.fromTo(
            panel,
            { height: closedHeight, opacity: 1 },
            {
              height: 0,
              opacity: 0,
              duration: FAQ_DURATION_MS / 1000,
              ease: outExpo,
              immediateRender: true,
              onComplete: () => {
                panel.style.visibility = 'hidden';
              },
            },
          );
        }
      })
      .catch(() => {
        // Chunk gagal: class end-state CSS tetap berlaku.
      });

    return () => {
      cancelled = true;
      tween?.kill();
    };
  }, [isOpen]);

  return (
    <Card className="gap-0! overflow-hidden rounded-2xl border border-[var(--border-subtle)]! bg-[var(--surface-card)]! p-0! shadow-none! ring-0!">
      <Button
        type="button"
        variant="ghost"
        id={`community-faq-trigger-${index}`}
        onClick={onToggle}
        className={`flex h-auto w-full items-center justify-between gap-4 whitespace-normal rounded-none border-0 px-5 py-5 text-left font-normal hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent active:translate-y-0 sm:px-6 ${focusRing} focus-visible:ring-0`}
        aria-expanded={isOpen}
        aria-controls={`community-faq-${index}`}
      >
        <span className="text-lg font-semibold text-[var(--wf-ink)]">{question}</span>
        <ChevronDown
          className={`h-5 w-5 size-5 shrink-0 text-[var(--brand-tosca)] transition motion-reduce:transition-none dark:text-[var(--brand-tosca-soft)] ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </Button>
      <div
        id={`community-faq-${index}`}
        ref={panelRef}
        role="region"
        aria-labelledby={`community-faq-trigger-${index}`}
        className={`faq-panel ${isOpen ? 'faq-panel-open' : ''}`}
      >
        <div className="border-t border-[var(--border-subtle)] px-5 py-5 text-sm leading-7 text-[var(--wf-ink-muted)] sm:px-6">
          {answer}
        </div>
      </div>
    </Card>
  );
}

export function CommunityFAQ() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <section id="faq" tabIndex={-1} className="scroll-mt-28 border-t border-[var(--border-subtle)] bg-[var(--surface-warm)] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-6">
        <RevealSection as="div" className="max-w-xl lg:col-span-4">
          <h2 className="text-balance text-4xl font-bold leading-tight text-[var(--wf-ink)] sm:text-5xl">
            Masih penasaran? Ini jawaban singkatnya
          </h2>
        </RevealSection>
        <div className="min-w-0 space-y-3 lg:col-span-8">
          {FAQS.map(([question, answer], index) => {
            const isOpen = openFaq === index;
            return (
              <FaqItem
                key={question}
                question={question}
                answer={answer}
                index={index}
                isOpen={isOpen}
                onToggle={() => setOpenFaq(isOpen ? -1 : index)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
