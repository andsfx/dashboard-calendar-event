import { Image, Save, Trash2, Upload } from 'lucide-react';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';

export function EventCrudPosterField({
  posterUrl, posterBroken, posterUploading, posterError, posterInputRef,
  onUploadClick, onRemove, onBroken, onFileChange,
}: {
  posterUrl: string;
  posterBroken: boolean;
  posterUploading: boolean;
  posterError: string;
  posterInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadClick: () => void;
  onRemove: () => void;
  onBroken: () => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
          <div>
            <Label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--wf-ink-muted)]">
              <Image className="h-3.5 w-3.5 text-[var(--wf-live)]" />
              Poster / Flyer Event
            </Label>
            {posterUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board)]">
                {!posterBroken && (
                  <img
                    src={posterUrl}
                    alt="Poster acara"
                    className="max-h-48 w-full object-contain"
                    onError={onBroken}
                  />
                )}
                <div className="flex gap-2 border-t border-[var(--wf-rule)] bg-[var(--wf-board-2)] p-2 backdrop-blur-sm">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onUploadClick}
                    disabled={posterUploading}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Ganti
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={onRemove}
                    disabled={posterUploading}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={onUploadClick}
                disabled={posterUploading}
                className="w-full"
              >
                {posterUploading ? (
                  <>
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--wf-rule)] border-t-[var(--wf-live)]" />
                    <span className="text-xs font-medium">Mengunggah…</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-5 w-5" />
                    <span className="text-xs font-medium">Klik untuk mengunggah poster / flyer</span>
                    <span className="text-[10px]">JPG, PNG, WebP · maks. 10 MB</span>
                  </>
                )}
              </Button>
            )}
            <input
              ref={posterInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onFileChange}
            />
            {posterError && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{posterError}</p>}
          </div>

  );
}

export function EventCrudActions({
  onClose, isSubmitting, isEdit,
}: {
  onClose: () => void;
  isSubmitting: boolean;
  isEdit: boolean;
}) {
  return (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1"
            >
              <Save className="h-4 w-4" />
              {isSubmitting ? 'Menyimpan…' : isEdit ? 'Simpan Perubahan' : 'Tambahkan Acara'}
            </Button>
          </div>
  );
}
