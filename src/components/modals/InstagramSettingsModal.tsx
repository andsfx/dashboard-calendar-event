import { useState, useEffect, useRef } from 'react';
import { Save, Globe, Image as ImageIcon, Trash2, RefreshCw, AlertCircle } from 'lucide-react';
import { uploadToR2 } from '../../utils/api/albumsApi';
import { apiPost, ApiError } from '../../lib/rest';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';

interface Props {
  posts: string[];
  onSave: (posts: string[]) => Promise<boolean>;
  heroImageUrl?: string;
  onSaveHeroImage?: (url: string) => Promise<boolean>;
  /** Akun demo: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
  /** Gagal memuat pengaturan dari server — form kosong tidak boleh menimpa data. */
  loadError?: string | null;
}

export function InstagramSettingsModal({ posts, onSave, heroImageUrl = '', onSaveHeroImage, readOnly = false, loadError = null }: Props) {
  const locked = Boolean(loadError);
  const [postUrls, setPostUrls] = useState<[string, string, string]>(['', '', '']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [heroError, setHeroError] = useState('');
  const [heroUrl, setHeroUrl] = useState('');
  const [heroUploading, setHeroUploading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState('');
  const heroFileRef = useRef<HTMLInputElement>(null);

  // Sinkronkan form dengan data tersimpan saat halaman dimuat / data berubah.
  useEffect(() => {
    setPostUrls([
      posts[0] || '',
      posts[1] || '',
      posts[2] || '',
    ]);
    setHeroUrl(heroImageUrl);
    setError('');
    setHeroError('');
    setIsSubmitting(false);
    setHeroUploading(false);
  }, [posts, heroImageUrl]);

  const handleHeroUpload = async (file: File) => {
    if (locked) return;
    if (!file.type.startsWith('image/')) { setHeroError('File harus berupa gambar'); return; }
    if (file.size > 10 * 1024 * 1024) { setHeroError('Ukuran file maksimal 10MB'); return; }

    setHeroUploading(true);
    setHeroError('');
    try {
      // Hero IG → R2 prefix site/ (via presign VPS, bukan Supabase Storage).
      const url = await uploadToR2(file, 'site/');
      setHeroUrl(url);
    } catch (err: unknown) {
      setHeroError(`Upload gagal: ${err instanceof Error ? err.message : 'Kesalahan tidak dikenal'}`);
    } finally {
      setHeroUploading(false);
    }
  };

  const handleRemoveHero = () => {
    if (locked) return;
    setHeroUrl('');
  };

  const setUrl = (index: number, value: string) => {
    setPostUrls(prev => {
      const next = [...prev] as [string, string, string];
      next[index] = value;
      return next;
    });
    setError('');
  };

  const validate = (): boolean => {
    for (let i = 0; i < 3; i++) {
      const url = postUrls[i];
      if (url && url.trim() && !url.includes('instagram.com')) {
        setError(`Unggahan ${i + 1}: URL harus dari instagram.com`);
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locked) return;
    if (!validate()) return;

    setIsSubmitting(true);
    setError('');
    const trimmed = postUrls.map(u => u.trim());
    try {
      const saved = await onSave(trimmed);
      if (!saved) {
        setError('Gagal menyimpan pengaturan Instagram.');
        return;
      }
      if (onSaveHeroImage) {
        const heroSaved = await onSaveHeroImage(heroUrl);
        if (!heroSaved) {
          setError('Gagal menyimpan foto latar utama.');
        }
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Gagal menyimpan pengaturan. Coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {loadError && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-600/20 bg-red-600/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p>{loadError}</p>
            <p className="mt-1 text-xs">Form dikunci agar data kosong tidak menimpa konten yang sudah tersimpan.</p>
          </div>
        </div>
      )}
      {/* Form */}
      <form onSubmit={handleSubmit} className="ui-dashboard-surface space-y-3 p-4 sm:p-5">
        {/* Hero Background Image */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink-muted)]">Latar utama</h2>
          {heroUrl ? (
            <div className="relative overflow-hidden rounded-xl border border-[var(--wf-rule)]">
              <img src={heroUrl} alt="Latar utama" className="h-32 w-full object-cover" />
              {!readOnly && <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Hapus foto hero"
                title="Hapus foto hero"
                onClick={handleRemoveHero}
                disabled={locked}
                className="absolute right-2 top-2"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>}
              <p className="absolute bottom-2 left-3 rounded-md bg-black/50 px-1.5 py-0.5 text-xs font-medium text-white/90">Latar utama aktif</p>
            </div>
          ) : readOnly ? null : (
            <Button
              type="button"
              variant="outline"
              onClick={() => heroFileRef.current?.click()}
              disabled={heroUploading || locked}
              className="w-full"
            >
              {heroUploading ? (
                <span>Mengunggah…</span>
              ) : (
                <>
                  <ImageIcon className="h-5 w-5" />
                  <span>Unggah foto latar utama</span>
                </>
              )}
            </Button>
          )}
          {heroError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-red-600/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>{heroError}</p>
            </div>
          )}
          {!readOnly && !locked && <input
            ref={heroFileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) handleHeroUpload(f); e.target.value = ''; }}
          />}
          {heroUrl && !readOnly && (
            <Button
              type="button"
              variant="ghost"
            onClick={() => heroFileRef.current?.click()}
            disabled={heroUploading || locked}
          >
              {heroUploading ? 'Mengunggah…' : 'Ganti foto'}
            </Button>
          )}
        </div>

        <div className="border-t border-[var(--wf-rule)]" />

        {/* Instagram Posts */}
        <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--wf-ink-muted)]">Galeri Instagram</h2>
        {[0, 1, 2].map(i => (
          <div key={i}>
            <Label htmlFor={`ig-post-${i}`} className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--wf-ink-muted)]">
              <Globe className="h-3.5 w-3.5" />
              Unggahan {i + 1}:
            </Label>
            <Input
              id={`ig-post-${i}`}
              value={postUrls[i] ?? ''}
              onChange={(e) => setUrl(i, e.target.value)}
              readOnly={readOnly || locked}
              placeholder="https://www.instagram.com/p/..."
              aria-label={`Unggahan ${i + 1}`}
              className="w-full"
            />
          </div>
        ))}

        <p className="text-xs text-[var(--wf-ink-muted)]">
          Kosongkan field untuk sembunyikan post. URL harus dari instagram.com
        </p>

        {/* Sync Instagram Button */}
        {!readOnly && <Button
          type="button"
          variant="outline"
          disabled={locked || isSyncing || postUrls.every(u => !u.trim())}
          onClick={async () => {
            const validUrls = postUrls.filter(u => u.trim() && u.includes('instagram.com'));
            if (validUrls.length === 0) { setSyncResult('Tidak ada URL valid untuk di-sync'); return; }
            setIsSyncing(true);
            setSyncResult('');
            try {
              // POST /api/v1/instagram-sync → { success, data: { synced } } (staff).
              const data = await apiPost<{ success: boolean; error?: string; data?: { synced: number } }>('/instagram-sync', {
                urls: validUrls,
              });
              if (data.success) {
                setSyncResult(`Berhasil disinkronkan ${data.data?.synced ?? validUrls.length} unggahan! Gambar disimpan di CDN.`);
              } else {
                setSyncResult(`Gagal: ${data.error || 'Sinkronisasi gagal. Coba lagi.'}`);
              }
            } catch (err) {
              // Jangan telan pesan asli server: 500 "APIFY_API_TOKEN belum
              // dikonfigurasi", 502 Apify, atau 401 sesi kedaluwarsa semuanya
              // harus terbaca. Hanya kegagalan jaringan (fetch tak sampai)
              // yang pakai kalimat ramah, karena pesan mentahnya ("Failed to
              // fetch") tidak berarti apa-apa bagi pengguna.
              const networkFailure = !(err instanceof ApiError) || err.code === 'NETWORK';
              setSyncResult(`Gagal: ${networkFailure ? 'Gagal terhubung ke server' : err.message}`);
            } finally {
              setIsSyncing(false);
            }
          }}
          className="w-full"
        >
          <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Menyinkronkan lewat Apify…' : 'Sinkron dan simpan unggahan Instagram'}
        </Button>}
        {syncResult && (
          <p role={syncResult.includes('Berhasil') ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-xs ${syncResult.includes('Berhasil') ? 'bg-[var(--wf-live)]/10 text-[var(--wf-live)]' : 'bg-[var(--wf-action)]/10 text-[var(--wf-action)]'}`}>
            {syncResult}
          </p>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-red-600/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>{error} Periksa kembali isian, lalu coba simpan ulang.</p>
          </div>
        )}

        {/* Actions */}
        {!readOnly && <div className="pt-2">
          <Button
            type="submit"
            disabled={isSubmitting || Boolean(loadError)}
            className="w-full"
          >
            <Save className="h-4 w-4" />
            {isSubmitting ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </div>}
      </form>
    </div>
  );
}
