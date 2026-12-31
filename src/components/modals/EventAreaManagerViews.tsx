import type { RefObject, SyntheticEvent } from 'react';
import type { AreaPhoto, EventArea } from '../../types';
import { adminThumbUrl } from '../../utils/imageOptim';
import { suggestAreaId } from '../../utils/areaGrouping';
import type { LocationMappingRow } from '../../utils/domainApi';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';
import { Input } from '../shadcn/input';
import { NativeSelect, NativeSelectOption } from '../shadcn/native-select';
import { Checkbox } from '../shadcn/checkbox';
import { Progress } from '../shadcn/progress';
import { Camera, ChevronLeft, Eye, EyeOff, GripVertical, Layers, Loader2, MapPin, Pencil, Plus, Save, Star, Trash2, Upload, X } from 'lucide-react';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../shadcn/empty';
export interface AreaListProps {
  areas: EventArea[];
  /** Galat muat daftar area — Empty "Belum ada area" tidak boleh tampil bersamaan. */
  loadError?: string;
  readOnly: boolean;
  editingId: string | null;
  isCreating: boolean;
  formName: string;
  formDesc: string;
  formCapacity: string;
  formSpaceType: 'indoor' | 'outdoor' | '';
  isSaving: boolean;
  onNameChange: (value: string) => void;
  onDescChange: (value: string) => void;
  onCapacityChange: (value: string) => void;
  onSpaceTypeChange: (value: 'indoor' | 'outdoor' | '') => void;
  onCreate: () => void;
  onEdit: (area: EventArea) => void;
  onCancelForm: () => void;
  onSave: () => void;
  onOpenMapping: () => void;
  onOpenDetail: (area: EventArea) => void;
  onToggleActive: (area: EventArea) => void;
  onMove: (area: EventArea, dir: -1 | 1) => void;
  onDelete: (area: EventArea) => void;
  onImageError: (event: SyntheticEvent<HTMLImageElement>, fallback: string) => void;
}

export function AreaListView({
  areas, loadError = '', readOnly, editingId, isCreating, formName, formDesc, formCapacity, formSpaceType, isSaving,
  onNameChange, onDescChange, onCapacityChange, onSpaceTypeChange, onCreate, onEdit, onCancelForm, onSave,
  onOpenMapping, onOpenDetail, onToggleActive, onMove, onDelete, onImageError,
}: AreaListProps) {
  return (
    <>
      {!readOnly && !editingId && !isCreating && areas.length > 0 && (
        <Button variant="default" type="button" onClick={onCreate} className="w-full">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Area
        </Button>
      )}

      {!editingId && !isCreating && areas.length > 0 && (
        <Button variant="outline" type="button" onClick={onOpenMapping} className="w-full">
          <Layers className="h-4 w-4" aria-hidden="true" />
          Pemetaan Lokasi
        </Button>
      )}

      {(editingId || isCreating || (areas.length === 0 && !readOnly && !loadError)) && (
        <div className="space-y-3 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-4">
          <p className="text-xs font-semibold text-[var(--wf-accent)]">
            {editingId ? 'Ubah Area' : 'Area Baru'}
          </p>
          <div>
            <Label htmlFor="area-name" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Nama Area *</Label>
            <Input id="area-name" value={formName} onChange={(e) => onNameChange(e.target.value)} placeholder="Atrium, Main Lobby, dsb." aria-label="Nama Area" className="w-full" />
          </div>
          <div>
            <Label htmlFor="area-desc" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Deskripsi</Label>
            <Input id="area-desc" value={formDesc} onChange={(e) => onDescChange(e.target.value)} placeholder="Deskripsi singkat area (opsional)" aria-label="Deskripsi" className="w-full" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="area-capacity" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Kapasitas (orang)</Label>
              <Input
                id="area-capacity"
                type="number"
                min={1}
                max={2147483647}
                step={1}
                inputMode="numeric"
                value={formCapacity}
                onChange={(e) => onCapacityChange(e.target.value)}
                placeholder="Belum ditentukan"
                aria-label="Kapasitas area dalam orang"
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="area-space-type" className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Tipe ruang</Label>
              <NativeSelect
                id="area-space-type"
                value={formSpaceType}
                onChange={(e) => onSpaceTypeChange(e.target.value as 'indoor' | 'outdoor' | '')}
                aria-label="Tipe ruang area"
                className="w-full"
              >
                <NativeSelectOption value="">Belum ditentukan</NativeSelectOption>
                <NativeSelectOption value="indoor">Indoor</NativeSelectOption>
                <NativeSelectOption value="outdoor">Outdoor</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(editingId || isCreating) && (
              <Button variant="outline" type="button" onClick={onCancelForm}>Batal</Button>
            )}
            <Button type="button" onClick={onSave} disabled={!formName.trim() || isSaving}>
              {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
              {editingId ? 'Simpan' : 'Buat Area'}
            </Button>
          </div>
        </div>
      )}

      {areas.length === 0 && !editingId && !isCreating && !loadError && (
        <Empty className="border-2 border-dashed border-[var(--wf-rule)] py-10">
          <EmptyMedia><MapPin className="h-10 w-10 text-[var(--wf-ink-muted)]" aria-hidden="true" /></EmptyMedia>
          <EmptyHeader>
            <EmptyTitle className="text-[var(--wf-ink-muted)]">Belum ada area</EmptyTitle>
            <EmptyDescription className="text-xs text-[var(--wf-ink-muted)]">Tambah area pertama untuk mulai mengelola foto</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {areas.length > 0 && (
        <div className="space-y-2">
          {areas.map((area, idx) => (
            <div key={area.id} className="group flex items-center gap-3 rounded-xl border border-[var(--wf-rule)] p-3 transition-colors hover:border-[var(--wf-accent)] hover:bg-[var(--wf-accent-soft)] max-sm:gap-1.5">
              <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg bg-[var(--wf-board-2)]">
                {area.coverPhotoUrl ? (
                  <img
                    src={adminThumbUrl(area.coverPhotoUrl)}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    onError={(e) => onImageError(e, area.coverPhotoUrl)}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Camera className="h-5 w-5 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                  </div>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                className="min-w-0! flex-1 shrink! cursor-pointer ui-focus-ring h-auto! flex! flex-col! items-stretch! justify-start! gap-0! p-0! rounded-none! border-0! font-normal! whitespace-normal! text-left! text-[1em]! active:translate-y-0!"
                onClick={() => onOpenDetail(area)}
              >
                <span className="flex items-center gap-2">
                  <span className="block truncate text-sm font-semibold text-[var(--wf-ink)]">{area.name}</span>
                  {!area.isActive && (
                    <span className="flex shrink-0 items-center gap-1 rounded-full border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wf-ink-muted)]">
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      Disembunyikan
                    </span>
                  )}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--wf-ink-muted)]">
                  <span>{area.photoCount ?? 0} foto</span>
                  <span aria-hidden="true">·</span>
                  <span>{area.capacity != null ? `${area.capacity} orang` : 'Kapasitas belum diisi'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{area.spaceType === 'indoor' ? 'Indoor' : area.spaceType === 'outdoor' ? 'Outdoor' : 'Tipe ruang belum diisi'}</span>
                </span>
              </Button>
              {!readOnly && (
                <div className="flex flex-col opacity-100 transition-[opacity] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <Button variant="ghost" size="icon" aria-label="Naik" title="Naik" onClick={() => onMove(area, -1)} disabled={idx === 0} className="-m-1 max-sm:m-0">
                    <ChevronLeft className="h-4 w-4 rotate-90" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Turun" title="Turun" onClick={() => onMove(area, 1)} disabled={idx === areas.length - 1} className="-m-1 max-sm:m-0">
                    <ChevronLeft className="h-4 w-4 -rotate-90" aria-hidden="true" />
                  </Button>
                </div>
              )}
              {!readOnly && (
                <Button variant="ghost" size="icon" aria-label={area.isActive ? 'Sembunyikan dari landing' : 'Tampilkan di landing'} title={area.isActive ? 'Sembunyikan dari landing' : 'Tampilkan di landing'} onClick={() => onToggleActive(area)} className="opacity-100 transition-[opacity] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {area.isActive ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
                </Button>
              )}
              {!readOnly && (
                <Button variant="ghost" size="icon" aria-label="Ubah area" onClick={() => onEdit(area)} className="opacity-100 transition-[opacity] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
              {!readOnly && (
                <Button variant="ghost" size="icon" aria-label="Hapus area" onClick={() => onDelete(area)} className="opacity-100 transition-[opacity] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export interface AreaMappingProps {
  rows: LocationMappingRow[];
  areas: EventArea[];
  choice: Record<string, string>;
  rename: Record<string, boolean>;
  target: Record<string, string>;
  isLoading: boolean;
  isApplying: boolean;
  result: string;
  loadError?: string;
  readOnly: boolean;
  onChoiceChange: (lokasi: string, areaId: string) => void;
  onRenameChange: (lokasi: string, value: boolean) => void;
  onTargetChange: (lokasi: string, value: string) => void;
  onApply: () => void;
}

export function AreaMappingView({
  rows, areas, choice, rename, target, isLoading, isApplying, result, loadError = '', readOnly,
  onChoiceChange, onRenameChange, onTargetChange, onApply,
}: AreaMappingProps) {
  return (
    <>
      <p className="rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-3 text-xs leading-6 text-[var(--wf-ink-muted)]">
        Teks lokasi lama dipetakan ke area kanonis. Memilih area akan menetapkan area itu ke
        <strong> semua</strong> event dan draft berteks lokasi tersebut — termasuk yang sudah punya area,
        jadi memilih area lain benar-benar memindahkannya. Untuk memindahkan satu event saja, edit event
        itu lewat formulir event. Centang <strong>Seragamkan teks lokasi</strong> bila ejaan lama juga
        ingin diganti (berlaku untuk semua event dengan teks itu).
      </p>

      {result && (
        <p className="rounded-xl border border-[var(--wf-live)]/30 bg-[var(--wf-live)]/10 px-4 py-2.5 text-xs font-semibold text-[var(--wf-live)]">{result}</p>
      )}

      {isLoading ? (
        <div role="status" className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--wf-accent)] motion-reduce:animate-none" aria-hidden="true" />
          <span className="ml-3 text-sm text-[var(--wf-ink-muted)]">Memuat lokasi…</span>
        </div>
      ) : rows.length === 0 && !loadError ? (
        <Empty className="border border-dashed border-[var(--wf-rule)] px-4 py-8">
          <EmptyHeader><EmptyTitle className="text-[var(--wf-ink-muted)]">Tidak ada teks lokasi yang perlu dipetakan.</EmptyTitle></EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            {rows.map(row => {
              const chosen = choice[row.lokasi] || '';
              const suggested = suggestAreaId(row.lokasi, areas);
              return (
                <div key={row.lokasi} className="flex flex-col gap-2 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--wf-ink)]">{row.lokasi}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--wf-ink-muted)]">
                      {row.eventCount} event{row.draftCount > 0 ? ` · ${row.draftCount} draft` : ''}
                      {row.currentAreaId ? ` · kini: ${areas.find(a => a.id === row.currentAreaId)?.name ?? 'area tak dikenal'}` : ''}
                    </p>
                  </div>
                  <NativeSelect
                    value={chosen}
                    onChange={e => onChoiceChange(row.lokasi, e.target.value)}
                    aria-label={`Area untuk ${row.lokasi}`}
                    disabled={readOnly}
                    className="w-full sm:w-52"
                  >
                    <NativeSelectOption value="">- Abaikan -</NativeSelectOption>
                    {areas.map(a => (
                      <NativeSelectOption key={a.id} value={a.id}>{`${a.name}${a.id === suggested ? ' (saran)' : ''}`}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {chosen && (
                    <Label className="flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border border-[var(--wf-rule-control)] bg-[var(--wf-board-2)] px-3 py-2 sm:w-64">
                      <span className="flex items-center gap-2 text-[11px] font-semibold text-[var(--wf-ink-muted)]">
                        <Checkbox
                          checked={Boolean(rename[row.lokasi])}
                          onCheckedChange={checked => onRenameChange(row.lokasi, checked === true)}
                          aria-label="Seragamkan teks lokasi"
                          disabled={readOnly}
                          className="shrink-0"
                        />
                        Seragamkan teks lokasi
                      </span>
                      <Input
                        value={target[row.lokasi] || ''}
                        onChange={e => onTargetChange(row.lokasi, e.target.value)}
                        disabled={readOnly || !rename[row.lokasi]}
                        placeholder="Nama lokasi baru"
                        aria-label={`Teks lokasi baru untuk ${row.lokasi}`}
                        className="w-full"
                      />
                    </Label>
                  )}
                </div>
              );
            })}
          </div>
          {!readOnly && (
            <Button type="button" onClick={onApply} disabled={isApplying} className="w-full">
              {isApplying ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
              {isApplying ? 'Menerapkan…' : 'Terapkan Pemetaan'}
            </Button>
          )}
        </>
      )}
    </>
  );
}

export interface AreaDetailProps {
  area: EventArea;
  photos: AreaPhoto[];
  readOnly: boolean;
  uploadFiles: File[];
  previewByFile: Array<[File, string]>;
  uploadProgress: { current: number; total: number };
  isDragOver: boolean;
  uploading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onToggleActive: () => void;
  onSetCover: (url: string) => void;
  onDeletePhoto: (photo: AreaPhoto) => void;
  onMovePhoto: (photo: AreaPhoto, dir: -1 | 1) => void;
  onFilesSelect: (files: FileList | File[]) => void;
  onDragOver: (over: boolean) => void;
  onDropFiles: (files: FileList | File[]) => void;
  onRemoveFile: (idx: number) => void;
  onUpload: () => void;
  onImageError: (event: SyntheticEvent<HTMLImageElement>, fallback: string) => void;
}

export function AreaDetailView({
  area, photos, readOnly, uploadFiles, previewByFile, uploadProgress, isDragOver,
  uploading, fileInputRef, onToggleActive, onSetCover, onDeletePhoto, onMovePhoto,
  onFilesSelect, onDragOver, onDropFiles, onRemoveFile, onUpload, onImageError,
}: AreaDetailProps) {
  const maxPhotos = 20;
  const isMaxPhotos = photos.length + uploadFiles.length >= maxPhotos;
  return (
    <>
      {!readOnly && (
        <Button variant="outline" type="button" onClick={onToggleActive}>
          {area.isActive ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
          {area.isActive ? 'Tampil di landing' : 'Disembunyikan dari landing'}
        </Button>
      )}
      {photos.length > 0 && (
        <div>
          <p className="mb-3 text-xs font-semibold text-[var(--wf-ink-muted)]">Foto ({photos.length}/{maxPhotos})</p>
          <div className="grid max-h-[40vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {photos.map((photo, idx) => {
              const isCover = area.coverPhotoUrl === photo.url;
              return (
                <div key={photo.id} className="group relative overflow-hidden rounded-xl border border-[var(--wf-rule)]">
                  {isCover && (
                    <div className="absolute left-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--wf-action)] text-[var(--wf-accent-ink)]">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    </div>
                  )}
                  {!readOnly && !isCover && (
                    <Button variant="ghost" size="icon" aria-label="Jadikan Cover" title="Jadikan Cover" onClick={() => onSetCover(photo.url)} className="absolute left-1.5 top-1.5 z-10">
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                  {!readOnly && (
                    <Button variant="ghost" size="icon" aria-label="Hapus foto" onClick={() => onDeletePhoto(photo)} className="absolute right-1.5 top-1.5 z-10">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                  <div className="aspect-[4/3] w-full">
                    <img src={adminThumbUrl(photo.url)} alt={photo.caption} className="h-full w-full object-cover" loading="lazy" onError={(e) => onImageError(e, photo.url)} />
                  </div>
                  <div className="flex items-center gap-1 bg-[var(--wf-board-2)] px-2.5 py-2">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--wf-ink-muted)]" aria-hidden="true" />
                    <div className="flex flex-1 flex-col">
                      <p className="truncate text-xs font-medium text-[var(--wf-ink)]">{photo.caption}</p>
                      <p className="text-[10px] text-[var(--wf-ink-muted)]">Posisi {idx + 1} dari {photos.length}</p>
                    </div>
                    {!readOnly && (
                      <div className="flex shrink-0 flex-col">
                        <Button variant="ghost" size="icon" aria-label="Naik" title="Naik" onClick={() => onMovePhoto(photo, -1)} disabled={idx === 0} className="-m-1 max-sm:m-0">
                          <ChevronLeft className="h-4 w-4 rotate-90" aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="Turun" title="Turun" onClick={() => onMovePhoto(photo, 1)} disabled={idx === photos.length - 1} className="-m-1 max-sm:m-0">
                          <ChevronLeft className="h-4 w-4 -rotate-90" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {photos.length === 0 && (
        <Empty className="border-2 border-dashed border-[var(--wf-rule)] py-10">
          <EmptyMedia><Camera className="h-10 w-10 text-[var(--wf-ink-muted)]" aria-hidden="true" /></EmptyMedia>
          <EmptyHeader>
            <EmptyTitle className="text-[var(--wf-ink-muted)]">Belum ada foto</EmptyTitle>
            <EmptyDescription className="text-xs text-[var(--wf-ink-muted)]">Unggah foto pertama di bawah</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {!readOnly && (
        <div className="space-y-3 rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-4">
          <p className="text-xs font-semibold text-[var(--wf-ink-muted)]">Unggah Foto Baru</p>
          {isMaxPhotos && uploadFiles.length === 0 && (
            <p className="text-xs text-[var(--wf-action)]">Maksimal {maxPhotos} foto. Hapus foto yang ada untuk menambah yang baru.</p>
          )}
          {!isMaxPhotos && !uploading && (
            <div
              onDragOver={(e) => { e.preventDefault(); onDragOver(true); }}
              onDragLeave={(e) => { e.preventDefault(); onDragOver(false); }}
              onDrop={(e) => { e.preventDefault(); onDragOver(false); if (e.dataTransfer.files.length > 0) onDropFiles(e.dataTransfer.files); }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                isDragOver ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]' : 'border-[var(--wf-rule-strong)] hover:border-[var(--wf-accent)] hover:bg-[var(--wf-board-2)]'
              }`}
            >
              <Upload className="h-7 w-7 text-[var(--wf-ink-muted)]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[var(--wf-ink-muted)]">Tarik & lepas foto di sini</p>
              <p className="mt-1 text-xs text-[var(--wf-ink-muted)]">atau pilih berkas · maks {maxPhotos - photos.length} foto · 10 MB/berkas</p>
              <Button variant="outline" type="button" onClick={() => fileInputRef.current?.click()} className="mt-3 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Pilih Foto
              </Button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => { if (e.target.files) onFilesSelect(e.target.files); e.target.value = ''; }}
            className="hidden"
            disabled={isMaxPhotos}
          />
          {previewByFile.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {previewByFile.map(([file, url], idx) => (
                  <div key={`${file.name}-${idx}`} className="group relative aspect-square overflow-hidden rounded-lg bg-[var(--wf-board-2)]">
                    <img src={url} alt={file.name} className="h-full w-full object-cover" />
                    {!uploading && (
                      <Button variant="ghost" size="icon" aria-label="Hapus berkas" onClick={() => onRemoveFile(idx)} className="absolute right-1 top-1">
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-xs text-[var(--wf-ink-muted)]">{uploadFiles.length} foto dipilih</p>
              {uploading && uploadProgress.total > 0 && (
                <div className="space-y-1">
                  <Progress value={Math.min(100, Math.max(0, Math.round((uploadProgress.current / uploadProgress.total) * 100)))} aria-label="Progres unggah" />
                  <p className="text-xs text-[var(--wf-ink-muted)]">{uploadProgress.current}/{uploadProgress.total} foto terupload</p>
                </div>
              )}
              {!uploading && (
                <Button type="button" onClick={onUpload} disabled={uploadFiles.length === 0} className="w-full">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload {uploadFiles.length} Foto
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
