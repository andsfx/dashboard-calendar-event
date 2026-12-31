import { useState, useEffect, useCallback, useRef } from 'react';
import { X, Plus, Trash2, Image as ImageIcon, Upload, Star, ChevronLeft, Save, AlertCircle, RefreshCw } from 'lucide-react';
import { PhotoAlbum, EventPhoto, EventItem, AnnualTheme } from '../../types';
import { fetchAlbums, createAlbum, deleteAlbum, setAlbumCover, uploadAlbumPhoto, deleteAlbumPhoto, fetchAlbumBySlug } from '../../utils/domainApi';
import { useConfirmDialog } from './useConfirmDialog';
import { adminThumbUrl } from '../../utils/imageOptim';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { NativeSelect, NativeSelectOption } from '../shadcn/native-select';
import { Progress } from '../shadcn/progress';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '../shadcn/empty';

interface Props {
  pastEvents?: EventItem[];
  annualThemes?: AnnualTheme[];
  /** Akun demo: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
}

const MAX_PHOTOS = 20;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function AlbumManagerModal({ pastEvents, annualThemes, readOnly = false }: Props) {
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<PhotoAlbum | null>(null);
  const [albumPhotos, setAlbumPhotos] = useState<EventPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDate, setNewDate] = useState('');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedThemeId, setSelectedThemeId] = useState('');
  const [newLokasi, setNewLokasi] = useState('');
  const [isCustomEvent, setIsCustomEvent] = useState(false);

  // Upload
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const previewUrlsRef = useRef<Map<File, string>>(new Map());
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { confirm, dialog: confirmDialogEl } = useConfirmDialog();

  // Load albums on mount
  const loadAlbums = useCallback(async (isCancelled?: () => boolean) => {
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await fetchAlbums();
      if (!isCancelled?.()) { setAlbums(data); setLoadError(''); }
    } catch (err) {
      if (!isCancelled?.()) setLoadError(err instanceof Error ? err.message : 'Gagal memuat album');
    } finally {
      if (!isCancelled?.()) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadAlbums(() => cancelled);
    setView('list');
    setSelectedAlbum(null);
    setAlbumPhotos([]);
    setShowCreateForm(false);
    clearCreateForm();
    clearUploadForm();
    return () => {
      cancelled = true;
    };
  }, [loadAlbums]);

  // Satu object URL per File, dipakai ulang antar-render supaya pratinjau tidak
  // berkedip; URL yang berkasnya sudah keluar daftar di-revoke segera.
  useEffect(() => {
    const map = previewUrlsRef.current;
    const next = uploadFiles.map(file => {
      const existing = map.get(file);
      if (existing) return existing;
      const url = URL.createObjectURL(file);
      map.set(file, url);
      return url;
    });
    for (const [file, url] of map) {
      if (!uploadFiles.includes(file)) {
        URL.revokeObjectURL(url);
        map.delete(file);
      }
    }
    setPreviewUrls(next);
  }, [uploadFiles]);

  useEffect(() => () => {
    for (const url of previewUrlsRef.current.values()) URL.revokeObjectURL(url);
    previewUrlsRef.current.clear();
  }, []);

  const clearCreateForm = () => {
    setNewName('');
    setNewDesc('');
    setNewDate('');
    setNewLokasi('');
    setSelectedEventId('');
    setSelectedThemeId('');
    setIsCustomEvent(false);
  };

  const clearUploadForm = () => {
    setUploadFiles([]);
    setUploadProgress({ current: 0, total: 0 });
    setIsDragOver(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- Helpers ---

  const autoMatchTheme = (dateStr: string): string => {
    if (!dateStr || !annualThemes) return '';
    const theme = annualThemes.find(t => dateStr >= t.dateStart && dateStr <= t.dateEnd);
    return theme?.id || '';
  };

  const handleEventSelect = (eventId: string) => {
    if (eventId === '__custom__') {
      setIsCustomEvent(true);
      setSelectedEventId('');
      setNewName('');
      setNewDesc('');
      setNewDate('');
      setNewLokasi('');
      setSelectedThemeId('');
      return;
    }
    setIsCustomEvent(false);
    setSelectedEventId(eventId);
    const event = pastEvents?.find(e => e.id === eventId);
    if (event) {
      setNewName(event.acara);
      setNewDesc(event.keterangan || '');
      setNewDate(event.dateStr);
      setNewLokasi(event.lokasi || '');
      setSelectedThemeId(autoMatchTheme(event.dateStr));
    }
  };

  // --- Album CRUD ---

  const handleCreateAlbum = async () => {
    if (!newName.trim()) {
      setError('Nama event wajib diisi');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await createAlbum(
        newName.trim(),
        newDesc.trim(),
        newDate,
        selectedEventId || undefined,
        newLokasi.trim() || undefined,
        selectedThemeId || undefined
      );
      setShowCreateForm(false);
      clearCreateForm();
      await loadAlbums();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat album');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAlbum = async (album: PhotoAlbum) => {
    const ok = await confirm({
      title: 'Hapus album?',
      message: 'Semua foto di dalamnya juga akan dihapus.',
      subject: album.name,
    });
    if (!ok) return;
    setIsLoading(true);
    setError('');
    try {
      await deleteAlbum(album.id);
      await loadAlbums();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus album');
    } finally {
      setIsLoading(false);
    }
  };

  // --- Album Detail ---

  const openAlbumDetail = async (album: PhotoAlbum) => {
    setIsLoading(true);
    setError('');
    try {
      const result = await fetchAlbumBySlug(album.slug);
      if (result) {
        setSelectedAlbum(result.album);
        setAlbumPhotos(result.photos);
        setView('detail');
      } else {
        setError('Album tidak ditemukan');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail album');
    } finally {
      setIsLoading(false);
    }
  };

  const refreshAlbumDetail = async () => {
    if (!selectedAlbum) return;
    try {
      const result = await fetchAlbumBySlug(selectedAlbum.slug);
      if (result) {
        setSelectedAlbum(result.album);
        setAlbumPhotos(result.photos);
      }
    } catch {
      // silent refresh failure
    }
  };

  const goBackToList = () => {
    setView('list');
    setSelectedAlbum(null);
    setAlbumPhotos([]);
    clearUploadForm();
    setError('');
    loadAlbums();
  };

  // --- Photo operations ---

  const handleFilesSelect = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const remaining = MAX_PHOTOS - albumPhotos.length - uploadFiles.length;

    const valid = fileArray.filter(f => {
      if (!f.type.startsWith('image/')) return false;
      if (f.size > MAX_FILE_SIZE) return false;
      return true;
    });

    const limited = valid.slice(0, Math.max(0, remaining));

    if (valid.length > remaining) {
      setError(`Hanya ${remaining} slot tersisa. ${valid.length - remaining} foto dilewati.`);
    } else if (valid.length < fileArray.length) {
      setError(`${fileArray.length - valid.length} file dilewati (bukan gambar atau terlalu besar).`);
    }

    if (limited.length > 0) {
      setUploadFiles(prev => [...prev, ...limited]);
    }
  };

  const removeUploadFile = (index: number) => {
    setUploadFiles(prev => prev.filter((_, i) => i !== index));
    setError('');
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files.length > 0) {
      handleFilesSelect(e.dataTransfer.files);
    }
  };

  const handleBatchUpload = async () => {
    if (!selectedAlbum || uploadFiles.length === 0) return;

    setUploading(true);
    setError('');
    setUploadProgress({ current: 0, total: uploadFiles.length });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < uploadFiles.length; i++) {
      try {
        const file = uploadFiles[i];
        if (!file) continue;
        await uploadAlbumPhoto(selectedAlbum.id, file);
        successCount++;
      } catch {
        failCount++;
      }
      setUploadProgress({ current: i + 1, total: uploadFiles.length });
    }

    clearUploadForm();
    await refreshAlbumDetail();

    // Auto-set cover if album doesn't have one yet
    if (selectedAlbum && !selectedAlbum.coverPhotoUrl && successCount > 0) {
      try {
        const updated = await fetchAlbumBySlug(selectedAlbum.slug);
        if (updated && updated.photos.length > 0) {
          const firstPhoto = updated.photos[0];
          if (firstPhoto) {
            await setAlbumCover(selectedAlbum.id, firstPhoto.url);
            await refreshAlbumDetail();
          }
        }
      } catch { /* silently fail */ }
    }

    if (failCount > 0) {
      setError(`${successCount} foto berhasil, ${failCount} gagal diupload.`);
    }

    setUploading(false);
  };

  const handleSetCover = async (photoUrl: string) => {
    if (!selectedAlbum) return;
    setError('');
    try {
      await setAlbumCover(selectedAlbum.id, photoUrl);
      await refreshAlbumDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur cover');
    }
  };

  const handleDeletePhoto = async (id: string, url: string) => {
    const ok = await confirm({ title: 'Hapus foto ini?', message: 'Foto akan dihapus permanen dari album.' });
    if (!ok) return;
    setError('');
    try {
      await deleteAlbumPhoto(id, url);
      setAlbumPhotos(prev => prev.filter(p => p.id !== id));
      if (selectedAlbum?.coverPhotoUrl === url) {
        setSelectedAlbum({ ...selectedAlbum, coverPhotoUrl: '' });
      }
      await refreshAlbumDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus foto');
    }
  };

  const isMaxPhotos = albumPhotos.length + uploadFiles.length >= MAX_PHOTOS;

  return (
    <div className="wf-page space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          {view === 'detail' && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Kembali"
              onClick={goBackToList}
              className="mt-1"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="min-w-0">
            {view === 'detail' && (
              <h2 className="truncate text-base font-bold text-[var(--wf-ink)]">
                {selectedAlbum?.name || 'Detail Album'}
              </h2>
            )}
          </div>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--wf-accent)]">
          <ImageIcon className="h-4 w-4 text-[var(--wf-accent-ink)]" />
        </div>
      </header>

      <div className="rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board)]">
        <div className="space-y-3 px-4 py-4 sm:px-6">
          {/* Error message */}
          {loadError && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-600/10 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p>{loadError}</p>
                <Button variant="ghost" type="button" onClick={() => { void loadAlbums(); }} className="mt-2 underline underline-offset-2">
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

          {/* Loading */}
          {isLoading && (
            <div role="status" className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--wf-accent)] border-t-transparent" aria-hidden="true" />
              <span className="ml-3 text-sm text-[var(--wf-ink-muted)]">Memuat…</span>
            </div>
          )}

          {/* ===== VIEW 1: Album List ===== */}
          {view === 'list' && !isLoading && (
            <>
              {/* Create Album Button */}
              {!readOnly && !showCreateForm && (
                <Button
                  variant="default"
                  type="button"
                  onClick={() => { setShowCreateForm(true); setError(''); }}
                  className="w-full"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Album
                </Button>
              )}

              {/* Create Album Form */}
              {showCreateForm && !readOnly && (
                <div className="space-y-3 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-4">
                  <p className="text-xs font-semibold text-[var(--wf-accent)]">Album Baru</p>
                  <div className="space-y-3">
                    {/* Event dropdown */}
                    <div>
                      <Label
                        htmlFor="album-manager-event"
                        className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]"
                      >
                        Pilih Event
                      </Label>
                      <NativeSelect
                        id="album-manager-event"
                        value={isCustomEvent ? '__custom__' : selectedEventId}
                        onChange={(e) => handleEventSelect(e.target.value)}
                        className="w-full"
                      >
                        <NativeSelectOption value="">Pilih event yang sudah berlangsung…</NativeSelectOption>
                        {(pastEvents || [])
                          .filter(e => !albums.some(a => a.eventId === e.id))
                          .sort((a, b) => b.dateStr.localeCompare(a.dateStr))
                          .map(e => (
                            <NativeSelectOption key={e.id} value={e.id}>
                              {`${e.acara} - ${e.tanggal}`}
                            </NativeSelectOption>
                          ))}
                        <NativeSelectOption value="__custom__">Ketik manual</NativeSelectOption>
                      </NativeSelect>
                    </div>

                    {/* Theme dropdown */}
                    <div>
                      <Label
                        htmlFor="album-manager-theme"
                        className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]"
                      >
                        Tema Tahunan
                      </Label>
                      <NativeSelect
                        id="album-manager-theme"
                        value={selectedThemeId}
                        onChange={(e) => setSelectedThemeId(e.target.value)}
                        className="w-full"
                      >
                        <NativeSelectOption value="">Pilih tema (opsional)…</NativeSelectOption>
                        {(annualThemes || []).map(t => (
                          <NativeSelectOption key={t.id} value={t.id}>
                            {`${t.name} (${t.dateStart} - ${t.dateEnd})`}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                      {selectedThemeId && !isCustomEvent && (
                        <p className="mt-1 text-xs text-[var(--wf-accent)]">Dicocokkan otomatis berdasarkan tanggal event</p>
                      )}
                    </div>

                    {/* Name */}
                    <div>
                      <Label
                        htmlFor="album-manager-name"
                        className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]"
                      >
                        Nama Event *
                      </Label>
                      <Input
                        id="album-manager-name"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Nama event"
                        className="w-full"
                      />
                    </div>

                    <div>
                      {/* Description */}
                      <Label
                        htmlFor="album-manager-desc"
                        className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]"
                      >
                        Deskripsi
                      </Label>
                      <Input
                        id="album-manager-desc"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="Deskripsi event"
                        className="w-full"
                      />
                    </div>

                    {/* Date + Location row */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="album-manager-date" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Tanggal</Label>
                        <Input
                          id="album-manager-date"
                          type="date"
                          value={newDate}
                          onChange={(e) => {
                            setNewDate(e.target.value);
                            if (!isCustomEvent) setSelectedThemeId(autoMatchTheme(e.target.value));
                          }}
                          className="w-full rounded-xl border border-[var(--wf-rule-control)] bg-[var(--wf-board)] px-3 py-2 text-sm text-[var(--wf-ink)] outline-none transition-colors focus-visible:border-[var(--wf-accent)] focus-visible:ring-2 focus-visible:ring-[var(--wf-accent)] dark:[color-scheme:dark]"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="album-manager-lokasi"
                          className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]"
                        >
                          Lokasi
                        </Label>
                        <Input
                          id="album-manager-lokasi"
                          value={newLokasi}
                          onChange={(e) => setNewLokasi(e.target.value)}
                          placeholder="Lokasi event"
                          className="w-full"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => { setShowCreateForm(false); clearCreateForm(); setError(''); }}
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      onClick={handleCreateAlbum}
                      disabled={!newName.trim() || isLoading}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Buat Album
                    </Button>
                  </div>
                </div>
              )}

              {/* Album List */}
              {albums.length === 0 && !showCreateForm && !loadError && (
                <Empty className="border-2 border-dashed border-[var(--wf-rule)] py-10">
                  <EmptyMedia>
                    <ImageIcon className="h-10 w-10 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle className="text-[var(--wf-ink-muted)]">Belum ada album</EmptyTitle>
                    <EmptyDescription className="text-xs text-[var(--wf-ink-muted)]">
                      Buat album pertama untuk mulai mengelola foto
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}

              {albums.length > 0 && (
                <div className="space-y-2">
                  {albums.map((album) => (
                    <div
                      key={album.id}
                      className="group flex items-center gap-3 rounded-xl border border-[var(--wf-rule)] p-3 transition-colors hover:border-[var(--wf-accent)] hover:bg-[var(--wf-accent-soft)]"
                    >
                      {/* Cover thumbnail — dekoratif; pembuka album ada di Button nama */}
                      <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg bg-[var(--wf-board-2)]">
                        {album.coverPhotoUrl ? (
                          <img
                            src={adminThumbUrl(album.coverPhotoUrl)}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                            onError={(e) => { const img = e.target as HTMLImageElement; if (img.dataset.fallbackApplied === '1') return; img.dataset.fallbackApplied = '1'; img.src = album.coverPhotoUrl; }}
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <ImageIcon className="h-5 w-5 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                          </div>
                        )}
                      </div>

                      {/* Info — satu-satunya pembuka album yang bisa dijangkau keyboard */}
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-w-0 flex-1 shrink! cursor-pointer ui-focus-ring h-auto! flex! flex-col! items-stretch! justify-start! gap-0! p-0! rounded-none! border-0! font-normal! whitespace-normal! text-left! text-[1em]! active:translate-y-0!"
                        onClick={() => openAlbumDetail(album)}
                      >
                        <p className="truncate text-sm font-semibold text-[var(--wf-ink)]">
                          {album.name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--wf-ink-muted)]">
                          {album.eventDate && <span>{album.eventDate}</span>}
                          <span>{album.photoCount ?? 0} foto</span>
                        </div>
                      </Button>

                      {/* Delete */}
                      {!readOnly && <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Hapus album ${album.name}`}
                        onClick={() => handleDeleteAlbum(album)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ===== VIEW 2: Album Detail (Photos) ===== */}
          {view === 'detail' && !isLoading && selectedAlbum && (
            <>
              {/* Photo Grid */}
              {albumPhotos.length > 0 && (
                <div>
                  <p className="mb-3 text-xs font-semibold text-[var(--wf-ink-muted)]">
                    Foto ({albumPhotos.length}/{MAX_PHOTOS})
                  </p>
                  <div className="grid max-h-[40vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
                    {albumPhotos.map((photo) => {
                      const isCover = selectedAlbum.coverPhotoUrl === photo.url;
                      return (
                        <div
                          key={photo.id}
                          className="group relative overflow-hidden rounded-xl border border-[var(--wf-rule)]"
                        >
                          {/* Cover badge */}
                          {isCover && (
                            <div className="absolute left-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--wf-action)] text-[var(--wf-accent-ink)]">
                              <Star className="h-3.5 w-3.5 fill-current" />
                            </div>
                          )}

                          {/* Set cover button */}
                          {!readOnly && !isCover && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Jadikan Cover"
                              title="Jadikan Cover"
                              onClick={() => handleSetCover(photo.url)}
                              className="absolute left-1.5 top-1.5 z-10"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          {/* Delete button */}
                          {!readOnly && <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Hapus foto"
                            onClick={() => handleDeletePhoto(photo.id, photo.url)}
                            className="absolute right-1.5 top-1.5 z-10"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          </Button>}

                          {/* Thumbnail */}
                          <div className="aspect-[4/3] w-full">
                            <img
                              src={adminThumbUrl(photo.url)}
                              alt={photo.caption}
                              className="h-full w-full object-cover"
                              loading="lazy"
                              onError={(e) => { const img = e.target as HTMLImageElement; if (img.dataset.fallbackApplied === '1') return; img.dataset.fallbackApplied = '1'; img.src = photo.url; }}
                            />
                          </div>

                          {/* Caption */}
                          <div className="bg-[var(--wf-board-2)] px-2.5 py-2">
                            <p className="truncate text-xs font-medium text-[var(--wf-ink)]">
                              {photo.caption}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {albumPhotos.length === 0 && (
                <Empty className="border-2 border-dashed border-[var(--wf-rule)] py-10">
                  <EmptyMedia>
                    <ImageIcon className="h-10 w-10 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyHeader>
                    <EmptyTitle className="text-[var(--wf-ink-muted)]">Belum ada foto</EmptyTitle>
                    <EmptyDescription className="text-xs text-[var(--wf-ink-muted)]">
                      Unggah foto pertama di bawah
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}

              {/* Upload Section */}
              <div className="space-y-3 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-4">
                <p className="text-xs font-semibold text-[var(--wf-ink-muted)]">Unggah Foto Baru</p>

                {isMaxPhotos && uploadFiles.length === 0 && (
                  <p className="text-xs text-[var(--wf-action)]">
                    Maksimal {MAX_PHOTOS} foto. Hapus foto yang ada untuk menambah yang baru.
                  </p>
                )}

                {/* Drag & drop upload zone — tarik & lepas di wrapper, pilih berkas lewat Button */}
                {!readOnly && !isMaxPhotos && !uploading && (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                      isDragOver
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]'
                        : 'border-[var(--wf-rule-strong)] hover:border-[var(--wf-accent)] hover:bg-[var(--wf-board-2)]'
                    }`}
                  >
                    <Upload className="h-7 w-7 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-[var(--wf-ink-muted)]">
                      Tarik & lepas foto di sini
                    </p>
                    <p className="mt-1 text-xs text-[var(--wf-ink-muted)]">
                      atau pilih berkas · maks {MAX_PHOTOS - albumPhotos.length} foto · 10 MB/berkas
                    </p>
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      Pilih Foto
                    </Button>
                  </div>
                )}

                {!readOnly && (<input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => { if (e.target.files) handleFilesSelect(e.target.files); e.target.value = ''; }}
                  className="hidden"
                  disabled={isMaxPhotos}
                />)}

                {/* Preview grid */}
                {uploadFiles.length > 0 && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                      {uploadFiles.map((file, idx) => {
                        const previewUrl = previewUrls[idx];
                        return (
                        <div key={`${file.name}-${idx}`} className="group relative aspect-square overflow-hidden rounded-lg bg-[var(--wf-board-2)]">
                          {previewUrl && (
                            <img
                              src={previewUrl}
                              alt={file.name}
                              className="h-full w-full object-cover"
                            />
                          )}
                          {!uploading && (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Hapus berkas"
                              onClick={() => removeUploadFile(idx)}
                              className="absolute right-1 top-1"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </Button>
                          )}
                        </div>
                        );
                      })}
                    </div>

                    <p className="text-xs text-[var(--wf-ink-muted)]">{uploadFiles.length} foto dipilih</p>

                    {/* Progress bar */}
                    {uploading && uploadProgress.total > 0 && (
                      <div className="space-y-1">
                        <Progress
                          value={Math.min(100, Math.max(0, Math.round((uploadProgress.current / uploadProgress.total) * 100)))}
                          aria-label="Progres unggah"
                        />
                        <p className="text-xs text-[var(--wf-ink-muted)]">{uploadProgress.current}/{uploadProgress.total} foto terupload</p>
                      </div>
                    )}

                    {/* Upload button */}
                    {!uploading && (
                      <Button
                        type="button"
                        onClick={handleBatchUpload}
                        disabled={uploadFiles.length === 0}
                        className="w-full"
                      >
                        <Upload className="h-4 w-4" />
                        Upload {uploadFiles.length} Foto
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-[var(--wf-rule)] px-4 py-4 text-xs text-[var(--wf-ink-muted)] sm:px-6">
          {view === 'detail' && selectedAlbum
            ? `${albumPhotos.length} / ${MAX_PHOTOS} foto`
            : `${albums.length} album`}
        </div>
      </div>
      {confirmDialogEl}
    </div>
  );
}
