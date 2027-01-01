import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Download, ArrowLeft, AlertCircle, FileText } from 'lucide-react';
import { GeneratedLetter } from '../types';
import { apiGet, ApiError } from '../lib/rest';
import { dbGeneratedLetterToGeneratedLetter } from '../lib/letterStudio/publicLetter';
import { downloadBlob, safeFileName } from '../lib/download';
import { downloadLetterPdf } from '../utils/letterPdfExport';
import { downloadSikPdf } from '../utils/sikPdfExport';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { Button } from '../components/shadcn/button';
import { toSafeHttpUrl } from '../utils/safeUrl';
import { usePageMeta } from '../utils/pageMeta';

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

/**
 * Public viewer page for shared generated letters.
 * Accessible via /letter/:id
 * Shows the PDF inline with a download button.
 */
export function PublicLetterViewer({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Surat event - Metropolitan Mall Bekasi',
    description: 'Lihat dan unduh surat event Metropolitan Mall Bekasi melalui tautan yang dibagikan.',
    robots: 'noindex,nofollow',
  });
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [letter, setLetter] = useState<GeneratedLetter | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setLetter(null);
      setError('ID surat tidak valid');
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setLetter(null);
    setError(null);
    setIsLoading(true);

    const fetchLetter = async () => {
      try {
        // GET /api/v1/letters/:id — publik, status='active' saja (server 404 lainnya).
        const row = await apiGet<Record<string, unknown>>(`/letters/${encodeURIComponent(id)}`);
        if (!cancelled) setLetter(dbGeneratedLetterToGeneratedLetter(row));
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof ApiError && err.code === '404'
          ? 'Surat yang kamu cari tidak tersedia.'
          : 'Surat belum bisa dimuat. Periksa koneksi internet kamu, lalu coba lagi.';
        setLetter(null);
        setError(message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchLetter();
    return () => { cancelled = true; };
  }, [id]);

  const handleDownload = async () => {
    if (!letter) return;
    try {
      // Snapshot server (sudah ter-render) menang: tidak perlu render ulang di browser.
      if (letter.pdfBase64) {
        const binary = atob(letter.pdfBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const nomor = safeFileName(letter.letterData.nomorSurat, 'surat');
        downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${nomor}.pdf`);
        return;
      }
      if (letter.letterData.docType === 'sik') {
        await downloadSikPdf(letter.letterData);
      } else {
        await downloadLetterPdf(letter.letterData);
      }
    } catch {
      // Tetap di halaman dokumen: kegagalan unduh tidak boleh menimpa surat
      // yang sudah berhasil dimuat dengan layar "Surat tidak ditemukan".
      setDownloadError('Gagal mengunduh PDF. Periksa koneksi internet kamu, lalu coba lagi.');
    }
  };

  if (isLoading) {
    return (
      <div className="public-page flex min-h-screen items-center justify-center bg-[var(--wf-page)] text-[var(--wf-ink)]">
        <div className="text-center">
          <FileText size={48} className="mx-auto mb-4 animate-pulse text-[var(--brand-tosca-soft)] motion-reduce:animate-none" />
          <p className="text-[var(--wf-ink-muted)]">Memuat surat…</p>
        </div>
      </div>
    );
  }

  if (error || !letter) {
    return (
      <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)]">
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
        >
          Langsung ke konten
        </a>
        <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />
        <main id="konten-utama" tabIndex={-1} className="public-main public-main--document flex justify-center outline-none">
          <div role="alert" className="public-card mt-12 max-w-md p-6 text-center">
            <AlertCircle size={48} className="mx-auto mb-4 text-red-500" aria-hidden />
            <h1 className="mb-2 text-xl font-bold text-[var(--wf-ink)]">
              Surat belum bisa dimuat
            </h1>
            <p className="mb-4 text-[var(--wf-ink-muted)]">
              {error || 'Surat yang kamu cari tidak tersedia.'}
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate('/')}
              className="ui-btn-primary ui-focus-ring mx-auto flex h-auto items-center gap-2 rounded-full border-0 px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)] active:translate-y-0!"
            >
              <ArrowLeft size={16} aria-hidden />
              Kembali ke beranda
            </Button>
          </div>
        </main>
      </div>
    );
  }

  const safePdfUrl = toSafeHttpUrl(letter.pdfUrl);
  const pdfSrc = letter.pdfBase64
    ? `data:application/pdf;base64,${letter.pdfBase64}`
    : safePdfUrl;

  return (
    <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)]">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>
      <PublicSiteHeader
        isDark={isDark}
        onToggleDark={onToggleDark}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={handleDownload}
            className="ui-focus-ring inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full! border border-[var(--wf-rule)]! px-3 py-2 text-[13px] font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]! h-auto leading-normal active:translate-y-0! hover:text-[var(--wf-ink-muted)]!"
          >
            <Download size={16} aria-hidden />
            Unduh PDF
          </Button>
        }
      />

      <main id="konten-utama" tabIndex={-1} className="public-main public-main--document outline-none">
        {downloadError && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-[var(--wf-board)] px-4 py-3 text-sm text-[var(--wf-ink)]">
            {downloadError}
          </div>
        )}
        <div className="mb-4">
          <h1 className="text-lg font-bold text-[var(--wf-ink)] sm:text-xl">
            {letter.docType === 'sik' ? 'Surat Izin Kerja' : 'Surat konfirmasi pelaksanaan event'}
          </h1>
          <p className="text-xs text-[var(--wf-ink-muted)]">
            {letter.letterData.namaEvent || 'Tanpa judul'} &middot;
            Dibuat {new Date(letter.createdAt).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })}
          </p>
        </div>

        {pdfSrc ? (
          <div className="public-card overflow-hidden">
            {/* Ruang non-PDF: header 64 px + pt-6 24 px + pb-4 16 px + judul dan
                subjudul 44 px + mb-4 16 px = 164 px, dibulatkan ke 168 px
                (`10.5rem`) supaya tidak ada scroll halaman. */}
            <iframe
              src={pdfSrc}
              className="h-[calc(100dvh-10.5rem)] w-full"
              title={`Surat - ${letter.letterData.namaEvent}`}
            />
          </div>
        ) : (
          <div className="public-card p-8 text-center">
            <FileText size={48} className="mx-auto mb-4 text-[var(--wf-ink-muted)]" aria-hidden />
            <p className="text-[var(--wf-ink-muted)]">
              PDF tidak tersedia untuk surat ini.
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={handleDownload}
              className="ui-btn-primary ui-focus-ring mx-auto mt-4 flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)] flex! h-auto border-0 rounded-full! active:translate-y-0!"
            >
              <Download size={16} aria-hidden />
              Buat dan unduh PDF
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
