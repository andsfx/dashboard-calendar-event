import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Calendar, MapPin, Search,
  Building2, ChevronRight,
} from 'lucide-react';
import { fetchPublicTenantSurveyEvents, type PublicTenantSurveyEventInfo } from '../../utils/domainApi';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { Empty, EmptyMedia, EmptyHeader, EmptyTitle } from '../shadcn/empty';
import { usePageMeta } from '../../utils/pageMeta';

function formatDate(d: string) {
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function TenantSurveyEventPicker() {
  usePageMeta({
    title: 'Pilih event survei tenant - Metropolitan Mall Bekasi',
    description: 'Pilih event dengan survei tenant aktif di Metropolitan Mall Bekasi untuk mulai mengisi penilaian.',
  });
  const navigate = useNavigate();
  const [events, setEvents] = useState<PublicTenantSurveyEventInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    (async () => {
      try {
        const data = await fetchPublicTenantSurveyEvents();
        if (!cancelled) {
          setEvents(data);
        }
      } catch {
        if (!cancelled) setError('Gagal memuat data event');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const filtered = useMemo(() => {
    if (!query.trim()) return events;
    const q = query.toLowerCase();
    return events.filter(e =>
      e.acara.toLowerCase().includes(q) ||
      e.lokasi?.toLowerCase().includes(q) ||
      e.eo?.toLowerCase().includes(q),
    );
  }, [events, query]);

  // Loading
  if (loading) {
    return (
      <div className="space-y-4">
        <p role="status" className="sr-only">Memuat event survei tenant…</p>
        {[1, 2, 3].map(i => (
          <div key={i} className="public-card flex items-center gap-4 p-5 sm:p-6">
            <div className="hidden h-12 w-1 shrink-0 animate-pulse rounded-full bg-[var(--wf-rule)] sm:block" />
            <div className="flex-1 space-y-2.5">
              <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--wf-rule)]" />
              <div className="flex gap-4">
                <div className="h-3 w-24 animate-pulse rounded bg-[var(--wf-rule)]" />
                <div className="h-3 w-20 animate-pulse rounded bg-[var(--wf-rule)]" />
              </div>
            </div>
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-[var(--wf-rule)]" />
          </div>
        ))}
      </div>
    );
  }

  // Empty data and request failures have different recovery paths.
  if (events.length === 0) {
    const isEmptyList = !error;
    // Informasi (belum tersedia) memakai amber; kegagalan muat memakai rose —
    // DESIGN.md: error = rose/red, amber hanya untuk warning.
    const tone = isEmptyList
      ? { box: 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30', tile: 'bg-amber-100 dark:bg-amber-900/50', icon: 'text-amber-500' }
      : { box: 'border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30', tile: 'bg-rose-100 dark:bg-rose-900/50', icon: 'text-rose-500' };
    return (
      <div className={`flex flex-col items-center justify-center rounded-3xl border px-6 py-16 text-center ${tone.box}`}>
        <div className={`mb-4 flex h-16 w-16 items-center justify-center rounded-full ${tone.tile}`}>
          <AlertTriangle className={`h-8 w-8 ${tone.icon}`} aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-[var(--wf-ink)]">
          {isEmptyList ? 'Survei belum tersedia' : 'Gagal memuat'}
        </h2>
        <p role={isEmptyList ? 'status' : 'alert'} className="mt-2 max-w-sm text-sm text-[var(--wf-ink-muted)]">
          {isEmptyList ? 'Survei tenant belum dibuka admin, atau semua survei sudah ditutup. Coba lagi nanti.' : error}
        </p>
        {!isEmptyList && (
          <Button type="button" variant="outline" onClick={() => setReloadKey(key => key + 1)} className="mt-5">
            Coba lagi
          </Button>
        )}
        {isEmptyList && (
          <p className="mt-3 max-w-sm text-xs text-[var(--wf-ink-muted)]">
            Hanya event dengan survei aktif yang tampil di sini. Hubungi admin mall jika kamu menerima tautan atau kode QR tapi event tidak muncul.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 text-[var(--wf-ink)]">
      {/* Catatan konversi: sufiks `!` menaklukkan default primitif
          (h-8/px-2.5/border-input/bg-transparent/hover:bg-muted) yang urutannya
          lebih akhir di CSS; warna & ukuran asli --wf-* tetap dipakai. */}
      {/* Header description */}
      <p className="text-base leading-7 text-[var(--wf-ink-muted)]">
        Pilih event untuk menilai perubahan traffic dan penjualan tenant kamu.
      </p>

      <p className="text-xs text-[var(--wf-ink-muted)]">
        Isi survey ini jika tenant kamu ikut dalam event yang dipilih. Waktu pengisian sekitar 2 menit.
      </p>

      {/* Search */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Label htmlFor="tenant-survey-event-search" className="sr-only">Cari event</Label>
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--wf-ink-muted)]" aria-hidden="true" />
          <Input
            id="tenant-survey-event-search"
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cari nama event, lokasi, atau penyelenggara…"
            className="h-auto w-full rounded-xl border border-[var(--wf-rule-control)]! bg-[var(--wf-board)] py-3 pl-11 pr-4 text-sm text-[var(--wf-ink)] placeholder:text-[var(--wf-ink-muted)]! focus:border-[var(--wf-accent)]! focus:outline-none focus:ring-2! focus:ring-[var(--wf-accent)]!"
          />
        </div>
        <span className="shrink-0 rounded-full bg-[var(--wf-accent-soft)] px-3 py-1.5 text-xs font-bold text-[var(--wf-accent)]">
          {events.length} event
        </span>
      </div>

      {/* Event list */}
      <div className="space-y-4">
        {filtered.map(ev => (
          /* Container-as-button — seluruh permukaan kartu adalah target klik dan
             membungkus judul + meta. shadcn `Button` ghost dengan chrome
             primitif dinetralkan (`h-auto!`/`p-4!`/`gap-4`/radius asli tetap,
             hover bg/muted dibatalkan, `active:translate-y-0!` menahan
             terjemahan primitif tanpa mengganggu `hover:-translate-y-0.5`). */
          <Button
            key={ev.id}
            type="button"
            variant="ghost"
            onClick={() => navigate(`/tenant-survey/${ev.id}`)}
            aria-label={`Isi survey tenant untuk event ${ev.acara}, tanggal ${formatDate(ev.tanggal)}${ev.lokasi ? `, lokasi ${ev.lokasi}` : ''}${ev.eo ? `, penyelenggara ${ev.eo}` : ''}`}
            className="group public-card relative flex! h-auto! w-full! items-center justify-start! gap-4 whitespace-normal! rounded-3xl! border-[var(--wf-rule)]! bg-[var(--wf-board)]! p-5! text-left! font-normal! transition-[transform,border-color,box-shadow]! hover:border-[var(--wf-accent)]! hover:bg-[var(--wf-board)]! hover:shadow-md! hover:-translate-y-0.5 active:translate-y-0! sm:p-6!"
          >

            {/* Status indicator bar */}
            <span className="hidden h-12 w-1 shrink-0 rounded-full bg-[var(--wf-rule-strong)] sm:block" />

            {/* Content */}
            <span className="block min-w-0 flex-1">
              <span className="break-words text-base font-bold leading-snug text-[var(--wf-ink)]">
                {ev.acara}
              </span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5" />
                  {formatDate(ev.tanggal)}
                </span>
                {ev.lokasi && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {ev.lokasi}
                  </span>
                )}
                {ev.eo && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="size-3.5" />
                    {ev.eo}
                  </span>
                )}
              </span>
            </span>

            {/* Arrow */}
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] transition-colors group-hover:bg-[var(--wf-accent-soft)] group-hover:text-[var(--wf-accent)]">
              <ChevronRight className="size-4" />
            </span>
          </Button>
        ))}
      </div>

      {/* Filtered count */}
      {query.trim() && filtered.length > 0 && (
        <p className="text-xs text-[var(--wf-ink-muted)]">
          Menampilkan {filtered.length} dari {events.length} event
        </p>
      )}

      {/* No results */}
      {!loading && filtered.length === 0 && events.length > 0 && (
        <Empty className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--wf-rule-strong)] px-6 py-12 text-center">
          <EmptyMedia>
            <Search className="h-8 w-8 opacity-60" aria-hidden="true" />
          </EmptyMedia>
          {/* `role="status"` pada teks, bukan pada Empty: tombol "Hapus filter"
              di bawahnya tidak boleh ikut dibacakan sebagai status. */}
          <EmptyHeader role="status">
            <EmptyTitle className="text-sm font-medium">
              Tidak ada event yang cocok dengan "<span className="font-semibold">{query}</span>"
            </EmptyTitle>
          </EmptyHeader>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setQuery('')}
            className="mt-3 h-auto px-0! text-xs font-semibold text-[var(--wf-accent)] hover:bg-transparent! hover:text-[var(--wf-accent)]!"
          >
            Hapus filter
          </Button>
        </Empty>
      )}
    </div>
  );
}
