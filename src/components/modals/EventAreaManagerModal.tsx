import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AreaPhoto, EventArea } from '../../types';
import {
  AlertCircle,
  ChevronLeft,
  Eye,
  RefreshCw,
} from 'lucide-react';
import {
  createEventArea,
  deleteEventArea,
  deleteAreaPhoto,
  fetchAllEventAreas,
  fetchAreaPhotos,
  fetchLocationMapping,
  applyLocationMapping,
  updateAreaPhotoOrder,
  updateEventArea,
  uploadAreaPhoto,
  type LocationMappingRow,
} from '../../utils/domainApi';
import { suggestAreaId } from '../../utils/areaGrouping';
import { useConfirmDialog } from './useConfirmDialog';
import { Button } from '../shadcn/button';

import { AreaListView, AreaMappingView, AreaDetailView } from './EventAreaManagerViews';

interface Props {
  /** Akun demo: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
  /**
   * Dipanggil setelah daftar area berubah (tambah/ubah/hapus/aktif-sembunyi/urut).
   * Modal ini memakai daftar admin (termasuk area tersembunyi) yang tidak
   * disegarkan oleh state `eventAreas` di App, sedangkan dropdown area pada form
   * event membaca state itu — tanpa callback ini, area yang baru diaktifkan
   * belum muncul di form sampai halaman dimuat ulang.
   */
  onAreasChanged?: () => void | Promise<void>;
}

const MAX_PHOTOS = 20;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

/** Pesan jaringan mentah dari fetch/axios tidak selalu Bahasa Indonesia. */
function toIndonesianError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const message = err.message.trim();
  if (!message || /failed to fetch|network error|load failed|timeout|request failed/i.test(message)) {
    return `${fallback}. Periksa koneksi Anda, lalu coba lagi.`;
  }
  return message;
}

export function EventAreaManagerModal({ readOnly = false, onAreasChanged }: Props) {
  const [view, setView] = useState<'list' | 'detail' | 'mapping'>('list');
  const [areas, setAreas] = useState<EventArea[]>([]);
  const [selectedArea, setSelectedArea] = useState<EventArea | null>(null);
  const [areaPhotos, setAreaPhotos] = useState<AreaPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCapacity, setFormCapacity] = useState('');
  const [formSpaceType, setFormSpaceType] = useState<'indoor' | 'outdoor' | ''>('');
  const [isSaving, setIsSaving] = useState(false);

  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { confirm, dialog: confirmDialogEl } = useConfirmDialog();

  const [mappingRows, setMappingRows] = useState<LocationMappingRow[]>([]);
  const [mappingChoice, setMappingChoice] = useState<Record<string, string>>({});
  const [mappingRename, setMappingRename] = useState<Record<string, boolean>>({});
  const [mappingTarget, setMappingTarget] = useState<Record<string, string>>({});
  const [isMappingLoading, setIsMappingLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [mappingResult, setMappingResult] = useState<string>('');

  useEffect(() => {
    if (previewUrls.length === 0) return;
    return () => previewUrls.forEach(url => URL.revokeObjectURL(url));
  }, [previewUrls]);

  const loadAreas = useCallback(async ({ preserveError = false }: { preserveError?: boolean } = {}) => {
    setIsLoading(true);
    if (!preserveError) setLoadError('');
    try {
      setAreas(await fetchAllEventAreas());
      setLoadError('');
    } catch (err) {
      setLoadError(toIndonesianError(err, 'Gagal memuat area'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadAreaPhotos = useCallback(async (area: EventArea, { preserveError = false }: { preserveError?: boolean } = {}) => {
    setIsLoading(true);
    if (!preserveError) setLoadError('');
    try {
      const latest = await fetchAllEventAreas();
      const fresh = latest.find(a => a.id === area.id) ?? area;
      setSelectedArea(fresh);
      setAreas(latest);
      setAreaPhotos(await fetchAreaPhotos(area.id));
      setLoadError('');
    } catch (err) {
      setLoadError(toIndonesianError(err, 'Gagal memuat foto area'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadMapping = useCallback(async ({ preserveError = false }: { preserveError?: boolean } = {}) => {
    setIsMappingLoading(true);
    if (!preserveError) setLoadError('');
    setMappingResult('');
    try {
      const rows = await fetchLocationMapping();
      setMappingRows(rows);
      const choices: Record<string, string> = {};
      const targets: Record<string, string> = {};
      for (const row of rows) {
        const chosen = row.currentAreaId || suggestAreaId(row.lokasi, areas) || '';
        choices[row.lokasi] = chosen;
        targets[row.lokasi] = areas.find(a => a.id === chosen)?.name ?? '';
      }
      setMappingChoice(choices);
      setMappingTarget(targets);
      setMappingRename({});
      setLoadError('');
    } catch (err) {
      setLoadError(toIndonesianError(err, 'Gagal memuat pemetaan lokasi'));
    } finally {
      setIsMappingLoading(false);
    }
  }, [areas]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const rows = await fetchAllEventAreas();
        if (!cancelled) setAreas(rows);
      } catch (err) {
        if (!cancelled) setLoadError(toIndonesianError(err, 'Gagal memuat area'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    setView('list');
    setSelectedArea(null);
    setAreaPhotos([]);
    setEditingId(null);
    setIsCreating(false);
    setFormName('');
    setFormDesc('');
    setFormCapacity('');
    setFormSpaceType('');
    setUploadFiles([]);
    setIsDragOver(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    return () => { cancelled = true; };
  }, []);

  const retry = () => {
    if (view === 'detail' && selectedArea) return void loadAreaPhotos(selectedArea);
    if (view === 'mapping') return void loadMapping();
    void loadAreas();
  };

  const handleImageError = (event: React.SyntheticEvent<HTMLImageElement>, fallback: string) => {
    const image = event.currentTarget;
    if (image.dataset.fallbackApplied === '1') return;
    image.dataset.fallbackApplied = '1';
    image.src = fallback;
  };

  const startCreate = () => {
    setEditingId(null);
    setIsCreating(true);
    setFormName('');
    setFormDesc('');
    setFormCapacity('');
    setFormSpaceType('');
    setError('');
  };

  const cancelForm = () => {
    setEditingId(null);
    setIsCreating(false);
    setFormName('');
    setFormDesc('');
    setFormCapacity('');
    setFormSpaceType('');
    setError('');
  };

  const startEdit = (area: EventArea) => {
    setIsCreating(false);
    setEditingId(area.id);
    setFormName(area.name);
    setFormDesc(area.description);
    setFormCapacity(area.capacity == null ? '' : String(area.capacity));
    setFormSpaceType(area.spaceType ?? '');
    setError('');
  };

  const handleSaveArea = async () => {
    if (!formName.trim()) {
      setError('Nama area wajib diisi');
      return;
    }
    const capacity = formCapacity.trim() === '' ? null : Number(formCapacity);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647)) {
      setError('Kapasitas harus bilangan bulat antara 1 dan 2147483647 orang.');
      return;
    }
    const metadata = { capacity, spaceType: formSpaceType || null };
    setIsSaving(true);
    setError('');
    try {
      if (editingId) {
        await updateEventArea(editingId, {
          name: formName.trim(),
          description: formDesc.trim(),
          ...metadata,
        });
      } else {
        await createEventArea(formName.trim(), formDesc.trim(), undefined, metadata);
      }
      setEditingId(null);
      setIsCreating(false);
      setFormName('');
      setFormDesc('');
      setFormCapacity('');
      setFormSpaceType('');
      await loadAreas();
      await onAreasChanged?.();
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal menyimpan area'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteArea = async (area: EventArea) => {
    const ok = await confirm({
      title: 'Hapus area?',
      message: 'Semua foto di dalamnya juga akan dihapus.',
      subject: area.name,
    });
    if (!ok) return;
    setIsLoading(true);
    setError('');
    try {
      await deleteEventArea(area.id);
      if (selectedArea?.id === area.id) {
        setSelectedArea(null);
        setAreaPhotos([]);
        setView('list');
      }
      await loadAreas();
      await onAreasChanged?.();
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal menghapus area'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleActive = async (area: EventArea) => {
    setError('');
    try {
      await updateEventArea(area.id, { isActive: !area.isActive });
      setAreas(prev => prev.map(a => a.id === area.id ? { ...a, isActive: !area.isActive } : a));
      if (selectedArea?.id === area.id) {
        setSelectedArea({ ...selectedArea, isActive: !area.isActive });
      }
      await onAreasChanged?.();
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal mengubah status area'));
    }
  };

  const handleMoveArea = async (area: EventArea, dir: -1 | 1) => {
    const idx = areas.findIndex(a => a.id === area.id);
    const target = areas[idx + dir];
    if (idx < 0 || !target) return;
    const next = [...areas];
    next[idx] = { ...target, sortOrder: area.sortOrder };
    next[idx + dir] = { ...area, sortOrder: target.sortOrder };
    setAreas(next);
    try {
      await updateEventArea(area.id, { sortOrder: target.sortOrder });
      await updateEventArea(target.id, { sortOrder: area.sortOrder });
      await onAreasChanged?.();
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal mengubah urutan'));
      void loadAreas({ preserveError: true });
    }
  };

  const openAreaDetail = async (area: EventArea) => {
    setEditingId(null);
    setFormName('');
    setFormDesc('');
    await loadAreaPhotos(area);
    setView('detail');
  };

  const goBackToList = () => {
    setView('list');
    setSelectedArea(null);
    setAreaPhotos([]);
    setEditingId(null);
    setIsCreating(false);
    setFormName('');
    setFormDesc('');
    setFormCapacity('');
    setFormSpaceType('');
    setUploadFiles([]);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSetCover = async (photoUrl: string) => {
    if (!selectedArea) return;
    setError('');
    try {
      await updateEventArea(selectedArea.id, { coverPhotoUrl: photoUrl });
      setSelectedArea({ ...selectedArea, coverPhotoUrl: photoUrl });
      setAreas(prev => prev.map(a => a.id === selectedArea.id ? { ...a, coverPhotoUrl: photoUrl } : a));
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal mengatur cover'));
    }
  };

  const handleDeletePhoto = async (photo: AreaPhoto) => {
    const ok = await confirm({ title: 'Hapus foto ini?', message: 'Foto akan dihapus permanen dari area.' });
    if (!ok) return;
    setError('');
    try {
      await deleteAreaPhoto(photo.id, photo.url);
      const next = areaPhotos.filter(p => p.id !== photo.id);
      setAreaPhotos(next);
      if (selectedArea?.coverPhotoUrl === photo.url) {
        setSelectedArea({ ...selectedArea, coverPhotoUrl: '' });
        setAreas(prev => prev.map(a => a.id === selectedArea.id ? { ...a, coverPhotoUrl: '' } : a));
      }
      if (next.length > 0) {
        try {
          await updateAreaPhotoOrder(next.map((p, i) => ({ id: p.id, sortOrder: i })));
          setAreaPhotos(next.map((p, i) => ({ ...p, sortOrder: i })));
        } catch { /* reorder terbaik; hapus tetap berhasil */ }
      }
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal menghapus foto'));
    }
  };

  const handleMovePhoto = async (photo: AreaPhoto, dir: -1 | 1) => {
    const idx = areaPhotos.findIndex(p => p.id === photo.id);
    const target = areaPhotos[idx + dir];
    if (idx < 0 || !target) return;
    const next = [...areaPhotos];
    next[idx] = { ...target, sortOrder: photo.sortOrder };
    next[idx + dir] = { ...photo, sortOrder: target.sortOrder };
    setAreaPhotos(next);
    try {
      await updateAreaPhotoOrder(next.map((p, i) => ({ id: p.id, sortOrder: i })));
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal mengubah urutan foto'));
      if (selectedArea) void loadAreaPhotos(selectedArea, { preserveError: true });
    }
  };

  const handleFilesSelect = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const remaining = MAX_PHOTOS - areaPhotos.length - uploadFiles.length;
    const valid = fileArray.filter(f => f.type.startsWith('image/') && f.size <= MAX_FILE_SIZE);
    const limited = valid.slice(0, Math.max(0, remaining));
    let warning = '';
    if (valid.length > remaining) {
      warning = `Hanya ${remaining} slot tersisa. ${valid.length - remaining} foto dilewati.`;
    } else if (valid.length < fileArray.length) {
      warning = `${fileArray.length - valid.length} file dilewati (bukan gambar atau terlalu besar).`;
    }
    if (warning) setError(warning);
    if (limited.length > 0) setUploadFiles(prev => [...prev, ...limited]);
  };

  const handleBatchUpload = async () => {
    if (!selectedArea || uploadFiles.length === 0) return;
    setUploading(true);
    setError('');
    setUploadProgress({ current: 0, total: uploadFiles.length });
    let success = 0;
    let failed = 0;
    for (let i = 0; i < uploadFiles.length; i++) {
      const file = uploadFiles[i];
      if (!file) continue;
      try {
        await uploadAreaPhoto(selectedArea.id, file);
        success++;
      } catch {
        failed++;
      }
      setUploadProgress({ current: i + 1, total: uploadFiles.length });
    }
    setUploadFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
    await loadAreaPhotos(selectedArea, { preserveError: failed > 0 });
    if (failed > 0) setError(`${success} foto berhasil, ${failed} gagal diupload.`);
    setUploading(false);
  };

  const handleApplyMapping = async () => {
    const mappings = Object.entries(mappingChoice)
      .filter(([, areaId]) => Boolean(areaId))
      .map(([lokasi, areaId]) => {
        const target = (mappingTarget[lokasi] || '').trim();
        const doRename = mappingRename[lokasi] && target.length > 0 && target !== lokasi.trim();
        return { lokasi, areaId, ...(doRename ? { targetLokasi: target } : {}) };
      });
    if (mappings.length === 0) {
      setMappingResult('Belum ada lokasi yang dipilih.');
      return;
    }
    setIsApplying(true);
    setError('');
    setMappingResult('');
    try {
      const { updated, renamed } = await applyLocationMapping(mappings);
      if (updated === 0 && renamed === 0) {
        setMappingResult('Tidak ada baris yang berubah — semua sudah sesuai.');
      } else {
        const parts = [`${updated} event dipetakan ke area`];
        if (renamed > 0) parts.push(`${renamed} teks lokasi diseragamkan`);
        setMappingResult(`${parts.join(' · ')}.`);
      }
      await loadMapping();
    } catch (err) {
      setError(toIndonesianError(err, 'Gagal menerapkan pemetaan'));
    } finally {
      setIsApplying(false);
    }
  };

  const previewByFile = useMemo(() => {
    const entries: Array<[File, string]> = [];
    for (let i = 0; i < uploadFiles.length; i++) {
      const file = uploadFiles[i];
      const url = previewUrls[i];
      if (file && url) entries.push([file, url]);
    }
    return entries;
  }, [previewUrls, uploadFiles]);

  useEffect(() => {
    setPreviewUrls(uploadFiles.map(file => URL.createObjectURL(file)));
  }, [uploadFiles]);


  return (
    <div className="wf-page space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          {view !== 'list' && (
            <Button variant="ghost" size="icon" aria-label="Kembali" onClick={goBackToList} className="mt-1">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <div className="min-w-0">
            {view !== 'list' && (
              <h2 className="truncate text-base font-bold text-[var(--wf-ink)]">
                {view === 'mapping' ? 'Pemetaan Lokasi' : selectedArea?.name || 'Detail Area'}
              </h2>
            )}
          </div>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--wf-accent)]">
          <Eye className="h-4 w-4 text-[var(--wf-accent-ink)]" aria-hidden="true" />
        </div>
      </header>

      <div className="rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board)]">
        <div className="space-y-3 px-4 py-4 sm:px-6">
          {loadError && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-600/10 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p>{loadError}</p>
                <Button variant="ghost" type="button" onClick={retry} className="mt-2 underline underline-offset-2">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Coba lagi
                </Button>
              </div>
            </div>
          )}
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-600/10 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p>{error}</p>
              </div>
            </div>
          )}

          {isLoading && (
            <div role="status" className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--wf-accent)] border-t-transparent" aria-hidden="true" />
              <span className="ml-3 text-sm text-[var(--wf-ink-muted)]">Memuat…</span>
            </div>
          )}

          {view === 'list' && !isLoading && (
            <AreaListView
              areas={areas}
              loadError={loadError}
              readOnly={readOnly}
              editingId={editingId}
              isCreating={isCreating}
              formName={formName}
              formDesc={formDesc}
              formCapacity={formCapacity}
              formSpaceType={formSpaceType}
              isSaving={isSaving}
              onNameChange={setFormName}
              onDescChange={setFormDesc}
              onCapacityChange={setFormCapacity}
              onSpaceTypeChange={setFormSpaceType}
              onCreate={startCreate}
              onEdit={startEdit}
              onCancelForm={cancelForm}
              onSave={() => void handleSaveArea()}
              onOpenMapping={() => { setView('mapping'); void loadMapping(); }}
              onOpenDetail={(area) => void openAreaDetail(area)}
              onToggleActive={(area) => void handleToggleActive(area)}
              onMove={(area, dir) => void handleMoveArea(area, dir)}
              onDelete={(area) => void handleDeleteArea(area)}
              onImageError={handleImageError}
            />
          )}

          {view === 'mapping' && !isLoading && (
            <AreaMappingView
              rows={mappingRows}
              areas={areas}
              choice={mappingChoice}
              rename={mappingRename}
              target={mappingTarget}
              isLoading={isMappingLoading}
              isApplying={isApplying}
              result={mappingResult}
              loadError={loadError}
              readOnly={readOnly}
              onChoiceChange={(lokasi, areaId) => {
                setMappingChoice(prev => ({ ...prev, [lokasi]: areaId }));
                setMappingTarget(prev => ({ ...prev, [lokasi]: areas.find(a => a.id === areaId)?.name ?? '' }));
              }}
              onRenameChange={(lokasi, checked) => setMappingRename(prev => ({ ...prev, [lokasi]: checked }))}
              onTargetChange={(lokasi, value) => setMappingTarget(prev => ({ ...prev, [lokasi]: value }))}
              onApply={() => void handleApplyMapping()}
            />
          )}

          {view === 'detail' && !isLoading && selectedArea && (
            <AreaDetailView
              area={selectedArea}
              photos={areaPhotos}
              readOnly={readOnly}
              uploadFiles={uploadFiles}
              previewByFile={previewByFile}
              uploadProgress={uploadProgress}
              isDragOver={isDragOver}
              uploading={uploading}
              fileInputRef={fileInputRef}
              onToggleActive={() => void handleToggleActive(selectedArea)}
              onSetCover={(url) => void handleSetCover(url)}
              onDeletePhoto={(photo) => void handleDeletePhoto(photo)}
              onMovePhoto={(photo, dir) => void handleMovePhoto(photo, dir)}
              onFilesSelect={handleFilesSelect}
              onDragOver={(over) => setIsDragOver(over)}
              onDropFiles={handleFilesSelect}
              onRemoveFile={(idx) => setUploadFiles(prev => prev.filter((_, i) => i !== idx))}
              onUpload={() => void handleBatchUpload()}
              onImageError={handleImageError}
            />
          )}
        </div>

        <div className="flex items-center justify-end border-t border-[var(--wf-rule)] px-4 py-4 text-xs text-[var(--wf-ink-muted)] sm:px-6">
          {view === 'detail' && selectedArea
            ? `${areaPhotos.length} / ${MAX_PHOTOS} foto`
            : `${areas.length} area`}
        </div>
      </div>
      {confirmDialogEl}
    </div>
  );
}
