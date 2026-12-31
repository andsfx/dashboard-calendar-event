// TSX · src/components/letters/LetterWorkspace.tsx · Vite/React 19
// Local-first: opens directly on an editable SKE/SIK pair. Server only for explicit publish.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EventItem, GeneratedLetter, LetterDocType, LetterRequestItem, SikRequestItem } from '../../types';
import { EventLetterPickerModal } from '../modals/EventLetterPickerModal';
import { LetterPaper } from './LetterPaper';
import { SikPaper } from './SikPaper';
import { LetterHistoryList } from './LetterHistoryList';
import { renderLetterPdfBase64, downloadLetterPdf } from '../../utils/letterPdfExport';
import { renderSikPdfBase64, downloadSikPdf } from '../../utils/sikPdfExport';
import { createGeneratedLetter, updateGeneratedLetter, fetchGeneratedLetters, deleteGeneratedLetter } from '../../utils/domainApi';
import { useToast } from '../../hooks/useToast';
import { ToastContainer } from '../ui/ToastContainer';
import { Button } from '../shadcn/button';
import { Tabs, TabsList, TabsTrigger } from '../shadcn/tabs';
import { ArrowLeft, Download, Eye, EyeOff, History, RefreshCw, Save, Share2, Upload } from 'lucide-react';
import { useConfirmDialog } from '../modals/useConfirmDialog';
import {
  DOC_TYPE_LABEL, EMPTY_SKE, EMPTY_SIK, buildInitialPair,
  SKE_REQUIRED_FIELDS, SIK_REQUIRED_FIELDS, SKE_ERRORS, SIK_ERRORS,
  validateRequired, todayIso, type LetterErrors,
} from './letterDocuments';
import { parsePair, type LetterPair } from '../../lib/letterStudio/schema';
import { loadDraft, saveDraft, loadPairs, savePairs } from '../../lib/letterStudio/persistence';
import { exportBackup, importBackup } from '../../lib/letterStudio/backup';
import { suggestNumber } from '../../lib/letterStudio/numbering';
import { installAutomation } from '../../lib/letterStudio/automation';

type WorkspaceMode = 'write' | 'history';

interface LetterWorkspaceProps { events: EventItem[]; readOnly: boolean; }

interface Errors { ske: LetterErrors<LetterRequestItem>; sik: LetterErrors<SikRequestItem>; }

interface SavedRef { ske: GeneratedLetter | null; sik: GeneratedLetter | null; }

const EMPTY_ERRORS: Errors = { ske: {}, sik: {} };

function skeDocument(value: LetterRequestItem): GeneratedLetter['letterData'] {
  return { ...value, docType: 'ske' };
}
function sikDocument(value: SikRequestItem): GeneratedLetter['letterData'] {
  return { ...value, docType: 'sik' };
}

function pairToState(pair: LetterPair) {
  return {
    ske: { ...EMPTY_SKE, ...(pair.ske as Partial<LetterRequestItem>) } as LetterRequestItem,
    sik: { ...EMPTY_SIK, ...(pair.sik as Partial<SikRequestItem>) } as SikRequestItem,
  };
}

function withoutPublishedId(ids: LetterPair['publishedIds'], id: string): LetterPair['publishedIds'] {
  if (ids?.ske !== id && ids?.sik !== id) return ids;
  const next = { ...ids };
  if (next.ske === id) delete next.ske;
  if (next.sik === id) delete next.sik;
  return next.ske || next.sik ? next : undefined;
}

function detachPublishedLetter(pair: LetterPair, id: string): LetterPair {
  const ids = withoutPublishedId(pair.publishedIds, id);
  return ids === pair.publishedIds ? pair : { ...pair, status: 'draft', publishedIds: ids };
}

function numbersOf(pairs: LetterPair[], docType: LetterDocType): string[] {
  return pairs.map((p) => {
    const doc = docType === 'ske' ? p.ske : p.sik;
    return typeof doc.nomorSurat === 'string' ? doc.nomorSurat : '';
  });
}

function makeFreshPair(existing: LetterPair[]): { pair: LetterPair; ske: LetterRequestItem; sik: SikRequestItem } {
  const now = new Date().toISOString();
  const skeNum = suggestNumber('ske', numbersOf(existing, 'ske'), new Date());
  const sikNum = suggestNumber('sik', numbersOf(existing, 'sik'), new Date());
  const ske = { ...EMPTY_SKE, nomorSurat: skeNum, tanggalSurat: todayIso() };
  const sik = { ...EMPTY_SIK, nomorSurat: sikNum, tanggalSurat: todayIso() };
  const pair: LetterPair = {
    id: crypto.randomUUID(), title: '', ske, sik, status: 'draft',
    createdAt: now, updatedAt: now,
  };
  return { pair, ske, sik };
}
export function LetterWorkspace({ events, readOnly }: LetterWorkspaceProps) {
  const { toasts, showToast, removeToast } = useToast();
  const { confirm, dialog } = useConfirmDialog();

  const initial = useMemo(() => {
    const draft = loadDraft();
    if (draft) return { pair: draft, ...pairToState(draft) };
    return makeFreshPair(loadPairs());
  }, []);

  const [mode, setMode] = useState<WorkspaceMode>('write');
  const [showPicker, setShowPicker] = useState(false);
  const [docType, setDocType] = useState<LetterDocType>('ske');
  const [activeId, setActiveId] = useState<string>(initial.pair.id);
  const [createdAt, setCreatedAt] = useState(initial.pair.createdAt);
  const [eventId, setEventId] = useState<string | undefined>(initial.pair.eventId);
  const [status, setStatus] = useState<'draft' | 'published'>(initial.pair.status);
  const [publishedIds, setPublishedIds] = useState<{ ske?: string; sik?: string } | undefined>(initial.pair.publishedIds);
  const [ske, setSke] = useState<LetterRequestItem>(initial.ske);
  const [sik, setSik] = useState<SikRequestItem>(initial.sik);
  const [baseline, setBaseline] = useState({ ske: initial.ske, sik: initial.sik });
  const [errors, setErrors] = useState<Errors>(EMPTY_ERRORS);
  const [pratinjauBersih, setPratinjauBersih] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pairs, setPairs] = useState<LetterPair[]>(loadPairs);
  const [serverLetters, setServerLetters] = useState<GeneratedLetter[]>([]);
  const [lettersLoading, setLettersLoading] = useState(false);
  const [lettersError, setLettersError] = useState('');

  const savedRef = useRef<SavedRef>({
    ske: initial.pair.publishedIds?.ske ? ({ id: initial.pair.publishedIds.ske } as GeneratedLetter) : null,
    sik: initial.pair.publishedIds?.sik ? ({ id: initial.pair.publishedIds.sik } as GeneratedLetter) : null,
  });

  const dirty = useMemo(
    () => JSON.stringify({ ske, sik }) !== JSON.stringify(baseline),
    [ske, sik, baseline],
  );

  // Explicit install: automation.ts stays a pure module (no import-time side effect).
  useEffect(() => {
    try { installAutomation(); } catch { /* storage disabled / CSP */ }
  }, []);

  // Debounced autosave: draft key + versioned history key, on every change.
  useEffect(() => {
    const timer = setTimeout(() => {
      const now = new Date().toISOString();
      const next: LetterPair = {
        id: activeId,
        eventId,
        title: ske.namaEvent || sik.namaEvent || 'Surat tanpa judul',
        ske: ske as unknown as Record<string, unknown>,
        sik: sik as unknown as Record<string, unknown>,
        status,
        createdAt,
        updatedAt: now,
        publishedIds,
      };
      if (!parsePair(next)) return;
      saveDraft(next);
      const others = loadPairs().filter((p) => p.id !== activeId);
      savePairs([next, ...others]);
      setPairs([next, ...others]);
      setBaseline({ ske: { ...ske }, sik: { ...sik } });
    }, 300);
    return () => clearTimeout(timer);
  }, [ske, sik, status, publishedIds, activeId, createdAt, eventId]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Legacy browsers still require returnValue; harmless alongside preventDefault.
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const handleSelectEvent = useCallback(async (event: EventItem) => {
    // Konfirmasi hanya saat ada isian nyata, bukan nomor/tanggal hasil auto-suggest.
    const hasTypedContent = Boolean(ske.namaEO || sik.namaEO || ske.alamatEO || sik.jenisKegiatan);
    if (hasTypedContent && !(await confirm({
      title: 'Timpa isian yang sudah diketik?',
      message: 'Isi dari event akan menimpa isian yang sudah diketik.',
      confirmLabel: 'Lanjutkan',
      tone: 'neutral',
    }))) return;
    const built = buildInitialPair(event);
    setSke(built.ske);
    setSik(built.sik);
    setEventId(event.id);
    setStatus('draft');
    setPublishedIds(undefined);
    savedRef.current = { ske: null, sik: null };
    setErrors(EMPTY_ERRORS);
    setShowPicker(false);
    showToast('success', 'Data event dimuat', 'Isian surat terisi otomatis');
  }, [confirm, showToast, ske, sik]);

  const validateCurrent = useCallback((): Errors => ({
    ske: validateRequired(ske, SKE_REQUIRED_FIELDS, SKE_ERRORS),
    sik: validateRequired(sik, SIK_REQUIRED_FIELDS, SIK_ERRORS),
  }), [ske, sik]);

  const allErrors = useMemo(validateCurrent, [validateCurrent]);
  const allValid = Object.keys(allErrors.ske).length === 0 && Object.keys(allErrors.sik).length === 0;

  /** Terbitkan KEDUA dokumen: dua baris, dua snapshot PDF, dua id disimpan pada pair. */
  const doSave = useCallback(async (): Promise<SavedRef | null> => {
    const next = validateCurrent();
    setErrors(next);
    if (Object.keys(next.ske).length > 0 || Object.keys(next.sik).length > 0) {
      showToast('error', 'Data belum lengkap', 'Lengkapi isian wajib pada surat konfirmasi event dan surat izin kerja');
      return null;
    }
    setIsSaving(true);
    try {
      const [skePdf, sikPdf] = await Promise.all([
        renderLetterPdfBase64(ske),
        renderSikPdfBase64(sik),
      ]);
      const current = savedRef.current;
      const [savedSke, savedSik] = await Promise.all([
        current.ske?.id
          ? updateGeneratedLetter(current.ske.id, { letterData: skeDocument(ske), pdfBase64: skePdf })
          : createGeneratedLetter({ eventId, letterData: skeDocument(ske), pdfBase64: skePdf }),
        current.sik?.id
          ? updateGeneratedLetter(current.sik.id, { letterData: sikDocument(sik), pdfBase64: sikPdf })
          : createGeneratedLetter({ eventId, letterData: sikDocument(sik), pdfBase64: sikPdf }),
      ]);
      const ids = { ske: savedSke.id, sik: savedSik.id };
      savedRef.current = { ske: savedSke, sik: savedSik };
      setPublishedIds(ids);
      setStatus('published');
      setBaseline({ ske: { ...ske }, sik: { ...sik } });
      const published: LetterPair = {
        id: activeId, eventId,
        title: ske.namaEvent || sik.namaEvent || 'Surat tanpa judul',
        ske: ske as unknown as Record<string, unknown>,
        sik: sik as unknown as Record<string, unknown>,
        status: 'published',
        createdAt,
        updatedAt: new Date().toISOString(),
        publishedIds: ids,
      };
      const others = loadPairs().filter((p) => p.id !== activeId);
      savePairs([published, ...others]);
      saveDraft(published);
      setPairs([published, ...others]);
      showToast('success', 'Dua dokumen diterbitkan', 'Surat konfirmasi dan surat izin kerja berhasil disimpan.');
      return savedRef.current;
    } catch (err) {
      showToast('error', 'Gagal menerbitkan', err instanceof Error ? err.message : 'Terjadi kesalahan');
      return null;
    } finally {
      setIsSaving(false);
    }
  }, [ske, sik, eventId, activeId, createdAt, showToast, validateCurrent]);

  const canShare = Boolean(publishedIds?.ske && publishedIds?.sik);

  const handleShare = useCallback(async () => {
    const saved = savedRef.current;
    if (!saved.ske?.id || !saved.sik?.id || !publishedIds?.ske || !publishedIds?.sik) {
      showToast('error', 'Belum diterbitkan', 'Terbitkan dokumen sebelum membagikan tautan');
      return;
    }
    try {
      const text = [
        `${DOC_TYPE_LABEL.ske}: ${window.location.origin}/letter/${saved.ske.id}`,
        `${DOC_TYPE_LABEL.sik}: ${window.location.origin}/letter/${saved.sik.id}`,
      ].join('\n');
      await navigator.clipboard.writeText(text);
      showToast('success', 'Dua tautan disalin', 'Tautan surat konfirmasi event dan surat izin kerja sudah disalin');
    } catch {
      showToast('error', 'Gagal menyalin tautan', 'Salin manual dari kotak tautan, atau coba browser lain.');
    }
  }, [publishedIds, showToast]);

  const handleDownload = useCallback(async () => {
    try {
      if (docType === 'ske') await downloadLetterPdf(ske);
      else await downloadSikPdf(sik);
      showToast('success', 'PDF diunduh', `PDF ${DOC_TYPE_LABEL[docType]} berhasil diunduh`);
    } catch (err) {
      showToast('error', 'Gagal mengunduh', err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunduh');
    }
  }, [docType, ske, sik, showToast]);

  /** Regresi pasangan: buka SATU entri riwayat → hidrasi KEDUA sisi pair yang sama. */
  const handleOpenPair = useCallback((pair: LetterPair) => {
    const state = pairToState(pair);
    setSke(state.ske);
    setSik(state.sik);
    setActiveId(pair.id);
    setCreatedAt(pair.createdAt);
    setEventId(pair.eventId);
    setStatus(pair.status);
    setPublishedIds(pair.publishedIds);
    // Reset kedua sisi: id null kalau pair ini belum pernah diterbitkan.
    savedRef.current = {
      ske: pair.publishedIds?.ske ? ({ id: pair.publishedIds.ske } as GeneratedLetter) : null,
      sik: pair.publishedIds?.sik ? ({ id: pair.publishedIds.sik } as GeneratedLetter) : null,
    };
    setBaseline({ ske: state.ske, sik: state.sik });
    setErrors(EMPTY_ERRORS);
    setPratinjauBersih(false);
    setDocType('ske');
    setMode('write');
  }, []);

  const loadServerLetters = useCallback(async () => {
    setLettersLoading(true);
    setLettersError('');
    try {
      setServerLetters(await fetchGeneratedLetters(undefined, undefined, { includeArchived: true }));
    } catch (err) {
      setLettersError(err instanceof Error ? err.message : 'Gagal memuat riwayat surat');
    } finally {
      setLettersLoading(false);
    }
  }, []);

  const handleOpenLetter = useCallback((id: string) => {
    const found = loadPairs().find((p) => p.id === id);
    if (found) {
      handleOpenPair(found);
      return;
    }
    const letter = serverLetters.find((l) => l.id === id);
    if (!letter) {
      showToast('error', 'Surat tidak ditemukan', 'Muat ulang riwayat lalu coba lagi');
      return;
    }
    // Surat server = SATU dokumen (SKE atau SIK). Isi hanya sisi yang cocok;
    // sisi lain mulai dari kosong supaya data SKE tidak nyasar ke form SIK.
    const doc = (letter.letterData ?? {}) as unknown as Record<string, unknown>;
    const state = pairToState({
      id: letter.id,
      eventId: letter.eventId,
      title: '',
      ske: letter.docType === 'sik' ? {} : doc,
      sik: letter.docType === 'sik' ? doc : {},
      status: letter.status === 'active' ? 'published' : 'draft',
      createdAt: letter.createdAt,
      updatedAt: letter.createdAt,
    });
    setSke(state.ske);
    setSik(state.sik);
    setActiveId(letter.id);
    setCreatedAt(letter.createdAt);
    setEventId(letter.eventId);
    setStatus(letter.status === 'active' ? 'published' : 'draft');
    const ids = letter.docType === 'sik' ? { sik: letter.id } : { ske: letter.id };
    setPublishedIds(ids);
    savedRef.current = { ske: letter.docType === 'ske' ? letter : null, sik: letter.docType === 'sik' ? letter : null };
    setBaseline({ ske: state.ske, sik: state.sik });
    setErrors(EMPTY_ERRORS);
    setPratinjauBersih(false);
    setDocType(letter.docType);
    setMode('write');
  }, [handleOpenPair, serverLetters, showToast]);

  const handleShareServerLetter = useCallback(async (id: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/letter/${id}`);
      showToast('success', 'Tautan disalin', 'Tautan publik surat sudah disalin');
    } catch {
      showToast('error', 'Gagal menyalin tautan', 'Salin manual dari kotak tautan, atau coba browser lain.');
    }
  }, [showToast]);

  const handleArchiveLetter = useCallback(async (id: string, target: 'active' | 'archived') => {
    try {
      await updateGeneratedLetter(id, { status: target });
      setServerLetters((prev) => prev.map((l) => (l.id === id ? { ...l, status: target } : l)));
      showToast('success', target === 'archived' ? 'Diarsipkan' : 'Dipulihkan', 'Status surat diperbarui.');
    } catch (err) {
      showToast('error', 'Gagal memperbarui surat', err instanceof Error ? err.message : 'Terjadi kesalahan');
    }
  }, [showToast]);

  const handleDeleteServerLetter = useCallback(async (id: string) => {
    if (!(await confirm({
      title: 'Hapus surat dari server?',
      message: 'Tautan publik surat ini akan berhenti aktif.',
      confirmLabel: 'Hapus',
      tone: 'danger',
    }))) return;
    try {
      await deleteGeneratedLetter(id);
      setServerLetters((prev) => prev.filter((l) => l.id !== id));
      // Pair lokal yang menunjuk surat server ini tidak lagi punya tautan publik.
      const updated = loadPairs().map((p) => detachPublishedLetter(p, id));
      savePairs(updated);
      setPairs(updated);
      // Bersihkan draf segera: reload sebelum debounce tidak boleh memulihkan ID lama.
      const draft = loadDraft();
      if (draft) saveDraft(detachPublishedLetter(draft, id));
      // Ref terkini tetap aman bila editor berganti pasangan selama request berjalan.
      const current = savedRef.current;
      if (current.ske?.id === id || current.sik?.id === id) {
        savedRef.current = {
          ske: current.ske?.id === id ? null : current.ske,
          sik: current.sik?.id === id ? null : current.sik,
        };
        setPublishedIds((ids) => withoutPublishedId(ids, id));
        setStatus('draft');
      }
      showToast('success', 'Dihapus', 'Surat dihapus dari riwayat server');
    } catch (err) {
      showToast('error', 'Gagal menghapus surat', err instanceof Error ? err.message : 'Terjadi kesalahan');
    }
  }, [confirm, showToast]);

  const handleDuplicate = useCallback((pair: LetterPair) => {
    const state = pairToState(pair);
    const now = new Date().toISOString();
    const all = loadPairs();
    const skeNum = suggestNumber('ske', [...numbersOf(all, 'ske'), state.ske.nomorSurat], new Date());
    const sikNum = suggestNumber('sik', [...numbersOf(all, 'sik'), state.sik.nomorSurat], new Date());
    const ns = { ...state.ske, nomorSurat: skeNum };
    const nk = { ...state.sik, nomorSurat: sikNum };
    const next: LetterPair = {
      id: crypto.randomUUID(),
      eventId: pair.eventId,
      title: pair.title,
      ske: ns as unknown as Record<string, unknown>,
      sik: nk as unknown as Record<string, unknown>,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    };
    savePairs([next, ...all]);
    saveDraft(next);
    setPairs([next, ...all]);
    handleOpenPair(next);
    showToast('success', 'Diduplikasi', 'Dokumen baru dibuat dengan nomor baru');
  }, [handleOpenPair, showToast]);

  const handleDeletePair = useCallback(async (pair: LetterPair) => {
    if (!(await confirm({
      title: 'Hapus surat SKE dan SIK untuk event ini?',
      message: 'SKE dan SIK untuk event ini dihapus dari riwayat lokal dan tidak bisa dikembalikan.',
      confirmLabel: 'Hapus',
      tone: 'danger',
    }))) return;
    const next = loadPairs().filter((p) => p.id !== pair.id);
    savePairs(next);
    setPairs(next);
    showToast('success', 'Dihapus', 'SKE dan SIK dihapus dari riwayat lokal');
  }, [confirm, showToast]);

  const handleRefreshNumber = useCallback(() => {
    const all = loadPairs();
    const currentNumber = docType === 'ske' ? ske.nomorSurat : sik.nomorSurat;
    const next = suggestNumber(docType, [...numbersOf(all, docType), currentNumber], new Date());
    if (docType === 'ske') setSke((s) => ({ ...s, nomorSurat: next }));
    else setSik((s) => ({ ...s, nomorSurat: next }));
  }, [docType, ske.nomorSurat, sik.nomorSurat]);

  const handleExportBackup = useCallback(() => {
    exportBackup(loadPairs());
    showToast('success', 'Cadangan diekspor', 'Berkas JSON diunduh');
  }, [showToast]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportBackup = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onerror = () => showToast('error', 'Gagal membaca cadangan', 'Berkas tidak dapat dibaca. Coba lagi.');
    reader.onload = () => {
      try {
        const { merged, added, skipped } = importBackup(reader.result, loadPairs());
        savePairs(merged);
        setPairs(merged);
        showToast('success', 'Cadangan diimpor', `+${added} dokumen, ${skipped} dilewati`);
      } catch (err) {
        showToast(
          'error',
          'Gagal mengimpor cadangan',
          err instanceof Error && err.message ? err.message : 'Isi berkas tidak sesuai format cadangan.',
        );
      }
    };
    reader.readAsText(file);
  }, [showToast]);

  if (mode === 'history') {
    return (
      <div className="space-y-4">
        {dialog}
        {lettersError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-600/20 bg-red-600/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            <span className="min-w-0 flex-1">{lettersError}</span>
            <Button variant="ghost" type="button" onClick={() => { void loadServerLetters(); }} className="underline underline-offset-2">
              Coba lagi
            </Button>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--wf-ink)]">Riwayat dokumen</h2>
            <p className="text-xs text-[var(--wf-ink-muted)]">Cari, buka, duplikat, atau hapus.</p>
          </div>
          <Button variant="outline" onClick={() => setMode('write')} aria-label="Kembali ke editor">
            <ArrowLeft className="mr-1 h-4 w-4" />
            Kembali
          </Button>
        </div>
        <LetterHistoryList
          localPairs={pairs}
          letters={serverLetters}
          isLoading={lettersLoading}
          readOnly={readOnly}
          onOpen={handleOpenLetter}
          onOpenPair={handleOpenPair}
          onShare={(id) => void handleShareServerLetter(id)}
          onArchive={(id, target) => void handleArchiveLetter(id, target)}
          onDelete={(id) => void handleDeleteServerLetter(id)}
          onDuplicate={handleDuplicate}
          onDeletePair={(p) => void handleDeletePair(p)}
        />
        <ToastContainer toasts={toasts} onRemove={removeToast} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {dialog}
      {showPicker && (
        <EventLetterPickerModal events={events} onClose={() => setShowPicker(false)} onSelect={(e) => void handleSelectEvent(e)} />
      )}

      <h2 className="sr-only">Editor surat</h2>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status === 'published' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
          {status === 'published' ? 'Terbit' : 'Draf lokal'}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setShowPicker(true)} aria-label="Isi dari event" disabled={readOnly}>
            Isi dari event
          </Button>
          <Button variant="outline" onClick={() => { setPairs(loadPairs()); setMode('history'); void loadServerLetters(); }} aria-label="Buka riwayat surat">
            <History className="mr-1 h-4 w-4" />
            Riwayat
          </Button>
          <Button variant="outline" onClick={() => setPratinjauBersih((v) => !v)} aria-label="Pratinjau tanpa editor">
            {pratinjauBersih ? <EyeOff className="mr-1 h-4 w-4" /> : <Eye className="mr-1 h-4 w-4" />}
            {pratinjauBersih ? 'Tampilkan isian' : 'Pratinjau tanpa editor'}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleRefreshNumber} aria-label="Nomor baru" disabled={readOnly}>
            <RefreshCw className="mr-1 h-4 w-4" />
            Nomor baru
          </Button>
          {/* Draft lokal yang belum lengkap pun harus bisa diunduh / diekspor. */}
          <Button variant="outline" onClick={() => void handleDownload()} aria-label="Unduh PDF">
            <Download className="mr-1 h-4 w-4" />
            Unduh PDF
          </Button>
          {!readOnly && (
            <>
              <Button onClick={() => void doSave()} disabled={!allValid || isSaving} aria-label="Terbitkan surat">
                <Save className="mr-1 h-4 w-4" />
                Terbitkan
              </Button>
              <Button onClick={() => void handleShare()} disabled={!canShare || isSaving} aria-label="Bagikan surat">
                <Share2 className="mr-1 h-4 w-4" />
                Bagikan
              </Button>
            </>
          )}
          <Button variant="outline" onClick={handleExportBackup} aria-label="Ekspor cadangan">
            <Upload className="mr-1 h-4 w-4" />
            Ekspor cadangan
          </Button>
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} aria-label="Impor cadangan" onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.focus(); }}>
            <Upload className="mr-1 h-4 w-4" aria-hidden="true" />
            Impor cadangan
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportBackup(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/*
        Trigger memakai `data-[state=active]`: `radix-ui` →
        `@radix-ui/react-tabs` hanya menulis `data-state="active" | "inactive"`,
        jadi seluruh kelas `data-active:*` bawaan `shadcn/tabs` tidak pernah
        cocok di app ini. Sisa bawaan Trigger dinetralkan di sini:
        `flex-none`+`h-auto` (bukan `flex-1`/`h-[calc(100%-1px)]`), `gap-0`
        (jarak label–titik error tetap dari `ml-1.5`), `border-0` (pil terpilih
        tetap tanpa border), plus cermin `dark:*` agar token `wf` menang juga di
        tema gelap. `aria-controls={undefined}` karena panel nyata
        (`LetterPaper`/`SikPaper`) di-swap di luar `Tabs` — sama seperti
        `ViewToggle`/`DashboardCalendarView`.
      */}
      <Tabs value={docType} onValueChange={(v) => setDocType(v as 'ske' | 'sik')}>
        <TabsList
          aria-label="Jenis dokumen surat"
          className="h-auto w-auto flex-wrap items-center gap-2 rounded-none bg-transparent p-0 group-data-horizontal/tabs:h-auto"
        >
          {(['ske', 'sik'] as const).map((t) => (
            <TabsTrigger
              key={t}
              value={t}
              aria-controls={undefined}
              className={`flex-none h-auto gap-0 rounded-full border-0 px-4 py-1.5 text-sm font-semibold transition data-[state=active]:bg-[var(--wf-accent)] dark:data-[state=active]:bg-[var(--wf-accent)] ${
                docType === t
                  ? 'text-[var(--wf-accent-ink)] hover:text-[var(--wf-accent-ink)] dark:text-[var(--wf-accent-ink)] dark:hover:text-[var(--wf-accent-ink)] data-[state=active]:text-[var(--wf-accent-ink)] data-[state=active]:hover:text-[var(--wf-accent-ink)] dark:data-[state=active]:text-[var(--wf-accent-ink)] dark:data-[state=active]:hover:text-[var(--wf-accent-ink)]'
                  : 'border border-[var(--wf-rule)] text-[var(--wf-ink-muted)] hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink-muted)] dark:text-[var(--wf-ink-muted)] dark:hover:text-[var(--wf-ink-muted)]'
              }`}
            >
              {DOC_TYPE_LABEL[t]}
              {Object.keys(allErrors[t]).length > 0 && (
                <span className="ml-1.5 text-rose-600 dark:text-rose-300" aria-label="ada field wajib belum diisi">•</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {docType === 'ske' ? (
        <LetterPaper letter={ske} onChange={setSke} readOnly={readOnly || pratinjauBersih} errors={pratinjauBersih ? {} : errors.ske} />
      ) : (
        <SikPaper letter={sik} onChange={setSik} readOnly={readOnly || pratinjauBersih} errors={pratinjauBersih ? {} : errors.sik} />
      )}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
}
