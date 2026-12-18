import { useMemo, useState } from 'react';
import {
  Building2, CalendarDays, ChevronDown, ChevronUp, FileText, Mail, MapPin, Phone, Users,
} from 'lucide-react';
import { Button } from '../shadcn/button';
import { Label } from '../shadcn/label';
import { Textarea } from '../shadcn/textarea';
import { Toggle } from '../shadcn/toggle';
import { Input } from '../shadcn/input';
import type { TenantEventProposal, TenantEventProposalStatus, TenantEventProposalType } from '../../types';
import { formatDateRange } from '../../utils/eventUtils';

const EVENT_TYPE_LABELS: Record<TenantEventProposalType, string> = {
  promo: 'Promo',
  workshop: 'Workshop',
  exhibition: 'Pameran produk',
  performance: 'Pertunjukan',
  launching: 'Peluncuran',
  other: 'Lainnya',
};

const STATUS_LABELS: Record<TenantEventProposalStatus, string> = {
  pending: 'Menunggu',
  contacted: 'Dihubungi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

/**
 * Nada status memakai empat kunci yang sudah ada di sistem signage
 * (`dashboard-wayfinding.css`): `action` untuk yang menunggu tindakan, `accent`
 * untuk yang sedang ditangani, `live` untuk yang berhasil, dan `idle` untuk yang
 * sudah selesai. Sebelumnya keempat status memakai `wf-code` yang berarti "nilai
 * terukur", sehingga Menunggu/Dihubungi/Disetujui/Ditolak tampil identik.
 */
const STATUS_TONES: Record<TenantEventProposalStatus, string> = {
  pending: 'action',
  contacted: 'accent',
  approved: 'live',
  rejected: 'idle',
};

/** Titik chip filter per nada, memakai token yang sama dengan kunci status di
 *  kartu supaya warna chip dan warna kartu tidak bisa menyimpang. */
const TONE_DOTS: Record<string, string> = {
  action: 'bg-[var(--wf-action)]',
  accent: 'bg-[var(--wf-accent)]',
  live: 'bg-[var(--wf-live)]',
  idle: 'bg-[var(--wf-ink-muted)]',
};

/** Label tipe berkas lampiran. MIME di luar daftar ditampilkan apa adanya. */
const MIME_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
};

/** Ukuran berkas dengan pemisah desimal koma (kaidah Indonesia). */
function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/**
 * Dua status yang mengubah nasib pengajuan: ditolak memberi tahu tenant, dan
 * disetujui adalah pintu masuk penjadwalan. Keduanya dikonfirmasi; menghubungi
 * dan mengembalikan ke Menunggu tidak (murah dan mudah dibalik).
 */
const STATUS_CONFIRM: Partial<Record<TenantEventProposalStatus, (item: TenantEventProposal) => {
  title: string; message: string; confirmLabel: string; tone: 'neutral';
}>> = {
  approved: (item) => ({
    title: 'Setujui pengajuan ini?',
    message: `Pengajuan "${item.eventTitle}" dari ${item.tenantName} akan ditandai disetujui. Menyetujui tidak membuat event otomatis, jadwalnya tetap disusun di Jadwal event.`,
    confirmLabel: 'Setujui',
    // Keputusan konsekuensial, bukan destruktif: dialog tosca, bukan merah.
    tone: 'neutral',
  }),
  rejected: (item) => ({
    title: 'Tolak pengajuan ini?',
    message: `Pengajuan "${item.eventTitle}" dari ${item.tenantName} akan ditandai ditolak, dan tenant akan diberi tahu lewat kontak PIC yang dicantumkan.`,
    confirmLabel: 'Tolak',
    // Ditolak memberi tahu tenant, bukan menghapus apa pun: dialog tosca.
    tone: 'neutral',
  }),
};

/** Sumber tunggal nilai status yang sah; `satisfies` memvalidasi tiap anggota. */
const STATUSES = ['pending', 'contacted', 'approved', 'rejected'] as const satisfies readonly TenantEventProposalStatus[];

/**
 * Saringan antrean. "Semua" dulu, lalu keempat status dengan titik yang
 * warnanya sama persis dengan kunci status di kartunya.
 */
const STATUS_FILTERS: Array<{ key: TenantEventProposalStatus | 'all'; label: string; dot?: string }> = [
  { key: 'all', label: 'Semua' },
  ...STATUSES.map((status) => ({
    key: status,
    label: STATUS_LABELS[status],
    dot: TONE_DOTS[STATUS_TONES[status]],
  })),
];

interface Props {
  proposals: TenantEventProposal[];
  isLoading: boolean;
  error: string;
  onRetry: () => void;
  onReview: (id: string, status: TenantEventProposalStatus) => Promise<boolean>;
  onSaveNotes: (id: string, notes: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onConfirm: (options: { title: string; message: string; subject?: string; confirmLabel?: string }) => Promise<boolean>;
  /** Akun demo / viewer: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
}

/**
 * Antrean pengajuan kolaborasi tenant (`/dashboard/tenant-proposals`).
 *
 * Satu kartu per pengajuan, urut terbaru dari server. Menyetujui pengajuan
 * TIDAK membuat Event/Draft (ADR 003) — jadwal tetap disusun eksplisit di
 * Jadwal Event, dan catatan itu ditulis di kartunya supaya tidak dikira bug.
 *
 * Antrean bisa panjang, jadi tiap kartu tampil ringkas lebih dulu: identitas,
 * jadwal, kontak, dan lampiran cukup untuk menilai. Deskripsi, kebutuhan
 * fasilitas, dan ruang review ada di balik "Lihat detail lengkap", sehingga
 * antrean 200 baris tidak merender 200 editor catatan sekaligus. Saringan
 * status di atas daftar adalah cara staf menemukan pekerjaannya.
 */
export function TenantProposalManager({
  proposals, isLoading, error, onRetry, onReview, onSaveNotes, onDelete, onConfirm, readOnly = false,
}: Props) {
  const [filter, setFilter] = useState<TenantEventProposalStatus | 'all'>('all');
  /** Pencarian prototipe: judul event + nama tenant. */
  const [query, setQuery] = useState('');
  /** Kartu yang sedang dibuka detailnya, per id supaya bertahan saat data disegarkan. */
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  /**
   * Catatan internal yang sedang disunting, disimpan bersama nilai server saat
   * pengetikan dimulai (`base`). Bila reload latar membawa catatan server yang
   * berbeda, draft lokal dianggap basi dan dibuang; kalau tidak, tombol Simpan
   * akan menimpa catatan terbaru dari staff lain dengan teks lama.
   */
  const [notesDraft, setNotesDraft] = useState<Record<string, { value: string; base: string }>>({});
  const [busyId, setBusyId] = useState('');

  // Hitungan di header dan di Pusat Komando selalu dari daftar PENUH, bukan
  // hasil saringan: angkanya menjawab "berapa pekerjaan yang tersisa".
  const pendingCount = proposals.filter((item) => item.status === 'pending').length;
  const visibleProposals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return proposals.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!q) return true;
      return item.eventTitle.toLowerCase().includes(q) || item.tenantName.toLowerCase().includes(q);
    });
  }, [proposals, filter, query]);

  /** Draft yang masih sejalan dengan catatan server; selain itu `undefined`. */
  const liveDraft = (item: TenantEventProposal) => {
    const draft = notesDraft[item.id];
    return draft !== undefined && draft.base === item.internalNotes ? draft : undefined;
  };

  const handleReview = async (id: string, status: TenantEventProposalStatus, item: TenantEventProposal) => {
    const confirmCopy = STATUS_CONFIRM[status];
    if (confirmCopy && !(await onConfirm(confirmCopy(item)))) return;
    setBusyId(id);
    await onReview(id, status);
    setBusyId('');
  };

  const handleSaveNotes = async (item: TenantEventProposal) => {
    const draft = liveDraft(item);
    if (!draft) return;
    setBusyId(item.id);
    const ok = await onSaveNotes(item.id, draft.value);
    if (ok) setNotesDraft((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
    setBusyId('');
  };

  const handleDelete = async (item: TenantEventProposal) => {
    const ok = await onConfirm({
      title: 'Hapus pengajuan?',
      message: `Pengajuan "${item.eventTitle}" dari ${item.tenantName} akan dihapus permanen, termasuk lampiran proposalnya.`,
      confirmLabel: 'Hapus',
    });
    if (!ok) return;
    setBusyId(item.id);
    const deleted = await onDelete(item.id);
    // Baris sudah hilang di server; draft catatan dan status bukanya tidak akan
    // pernah dipakai lagi.
    if (deleted) {
      setNotesDraft((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
      setExpanded((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
    }
    setBusyId('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-display text-lg font-bold text-[var(--wf-ink)]">Kolaborasi tenant</h2>
        <p className="text-xs text-[var(--wf-ink-muted)]">
          {pendingCount > 0
            ? `${pendingCount} dari ${proposals.length} pengajuan menunggu tinjauan.`
            : `${proposals.length} pengajuan, tidak ada yang menunggu tinjauan.`}
        </p>
      </div>

      {/* Saringan status + pencarian (prototipe: "Cari pengajuan atau
          organisasi"). Klik chip yang sedang aktif mengembalikan ke Semua. */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Cari pengajuan atau tenant…"
          aria-label="Cari pengajuan atau tenant"
          className="h-10 w-full sm:max-w-xs"
        />
        {STATUS_FILTERS.map((tab) => (
          <Toggle
            key={tab.key}
            variant="outline"
            size="sm"
            pressed={filter === tab.key}
            onPressedChange={() => setFilter((current) => (current === tab.key ? 'all' : tab.key))}
            className="rounded-full px-3 text-[var(--wf-ink-muted)] data-[state=on]:border-[var(--wf-accent)] data-[state=on]:bg-[var(--wf-accent-soft)] data-[state=on]:text-[var(--wf-accent)] aria-pressed:border-[var(--wf-accent)] aria-pressed:bg-[var(--wf-accent-soft)] aria-pressed:text-[var(--wf-accent)]"
          >
            {tab.dot && <span className={`h-2 w-2 rounded-full ${tab.dot}`} aria-hidden="true" />}
            {tab.label}
          </Toggle>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[var(--radius-control)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => onRetry()}>Coba lagi</Button>
        </div>
      )}

      {isLoading && proposals.length === 0 && (
        <p className="text-sm text-[var(--wf-ink-muted)]">Memuat pengajuan…</p>
      )}

      {!isLoading && proposals.length === 0 && !error && (
        <p className="text-sm text-[var(--wf-ink-muted)]">
          Belum ada pengajuan. Tenant mengirim pengajuan lewat halaman publik <span className="wf-code">/kolaborasi-tenant</span>.
        </p>
      )}

      {/* Kosong karena saringan, bukan karena antreannya memang kosong. */}
      {!isLoading && proposals.length > 0 && visibleProposals.length === 0 && (
        <p className="text-sm text-[var(--wf-ink-muted)]">
          {query.trim() ? 'Tidak ada hasil yang cocok. Coba kata kunci lain.' : 'Tidak ada pengajuan dengan status ini.'}
        </p>
      )}

      <ul className="space-y-3">
        {visibleProposals.map((item) => {
          const draft = liveDraft(item);
          const notes = draft ? draft.value : item.internalNotes;
          const notesDirty = notes !== item.internalNotes;
          const busy = busyId === item.id;
          const isOpen = expanded[item.id] === true;
          const fileMeta = [
            MIME_LABELS[item.proposalMimeType] || item.proposalMimeType,
            formatFileSize(item.proposalFileSize),
          ].filter(Boolean).join(' · ');

          return (
            <li key={item.id} className="rounded-[var(--radius-card)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-4">
              {/* Zona ringkas: cukup untuk menilai tanpa membuka apa pun. */}
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-bold text-[var(--wf-ink)]">
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.tenantName}
                    {item.unitNumber && <span className="font-normal text-[var(--wf-ink-muted)]">· {item.unitNumber}</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--wf-ink-muted)]">
                    {item.tenantCategory}
                    {/* ID master MID: tenant yang dipilih dari daftar bisa ditelusuri
                        walau nama diketik ulang berbeda. */}
                    {item.tenantId && (
                      <span className="ml-1 font-mono text-[11px]">· ID tenant {item.tenantId}</span>
                    )}
                    {!item.tenantId && <span className="ml-1">· diisi manual</span>}
                  </p>
                </div>
                <span className={`wf-key wf-key--${STATUS_TONES[item.status]}`}>
                  <span className="wf-dot" aria-hidden />
                  {STATUS_LABELS[item.status]}
                </span>
              </div>

              <p className="mt-3 text-sm font-semibold text-[var(--wf-ink)]">
                {item.eventTitle}
                <span className="ml-2 text-xs font-normal text-[var(--wf-ink-muted)]">{EVENT_TYPE_LABELS[item.eventType]}</span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDateRange(item.proposedStart, item.proposedEnd || item.proposedStart)}
                </span>
                {item.preferredArea && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.preferredArea}
                  </span>
                )}
                {item.expectedVisitors && (
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.expectedVisitors}
                  </span>
                )}
              </p>

              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                <span className="[overflow-wrap:anywhere]">{item.contactName}</span>
                <a
                  href={`tel:${item.phone.replace(/[^\d+]/g, '')}`}
                  className="inline-flex max-sm:min-h-11 items-center gap-1 py-1 text-[var(--wf-accent)] underline-offset-2 hover:underline"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {item.phone}
                </a>
                {item.email && (
                  <a
                    href={`mailto:${item.email}`}
                    className="inline-flex max-sm:min-h-11 items-center gap-1 py-1 text-[var(--wf-accent)] underline-offset-2 hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-all">{item.email}</span>
                  </a>
                )}
              </p>

              {item.proposalFileUrl && (
                <p className="mt-2">
                  {/^https?:\/\//i.test(item.proposalFileUrl.trim()) || item.proposalFileUrl.trim().startsWith('/') ? (
                    <a
                      href={item.proposalFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 py-1 text-sm font-semibold text-[var(--wf-accent)] underline-offset-2 hover:underline"
                    >
                      <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-all">{item.proposalFileName || 'Lampiran proposal'}</span>
                      {fileMeta && <span className="shrink-0 text-xs font-normal text-[var(--wf-ink-muted)]">{fileMeta}</span>}
                    </a>
                  ) : (
                    <span className="inline-flex max-w-full items-center gap-1.5 py-1 text-sm text-[var(--wf-ink-muted)]">
                      <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-all">{item.proposalFileName || 'Lampiran proposal'} (Disamarkan)</span>
                      {fileMeta && <span className="shrink-0 text-xs font-normal">{fileMeta}</span>}
                    </span>
                  )}
                </p>
              )}

              <div className="mt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${isOpen ? 'Sembunyikan detail' : 'Lihat detail lengkap'} - ${item.tenantName}`}
                  onClick={() => setExpanded((prev) => ({ ...prev, [item.id]: !isOpen }))}
                >
                  {isOpen ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
                  {isOpen ? 'Sembunyikan detail' : 'Lihat detail lengkap'}
                </Button>
              </div>

              {/* Zona detail: deskripsi, kebutuhan fasilitas, dan ruang review. */}
              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-[var(--wf-rule)] pt-3">
                  <p className="whitespace-pre-line text-sm text-[var(--wf-ink)] [overflow-wrap:anywhere]">{item.eventDescription}</p>

                  {item.needs && (
                    <p className="text-xs text-[var(--wf-ink-muted)] [overflow-wrap:anywhere]">Kebutuhan fasilitas: {item.needs}</p>
                  )}

                  {readOnly && item.internalNotes && (
                    <p className="text-xs text-[var(--wf-ink-muted)] [overflow-wrap:anywhere]">
                      Catatan internal: {item.internalNotes}
                    </p>
                  )}

                  {!readOnly && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--wf-ink)]">Ubah status</span>
                        {STATUSES
                          .filter((status) => status !== item.status)
                          .map((status) => (
                            <Button
                              key={status}
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              aria-label={`${STATUS_LABELS[status]} - ${item.tenantName}`}
                              onClick={() => void handleReview(item.id, status, item)}
                            >
                              {STATUS_LABELS[status]}
                            </Button>
                          ))}
                      </div>

                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[260px] flex-1">
                          <Label htmlFor={`tp-notes-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Catatan internal</Label>
                          <Textarea
                            id={`tp-notes-${item.id}`}
                            rows={2}
                            maxLength={2000}
                            value={notes}
                            onChange={(e) => setNotesDraft((prev) => ({ ...prev, [item.id]: { value: e.target.value, base: item.internalNotes } }))}
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy || !notesDirty}
                          aria-label={`Simpan catatan - ${item.tenantName}`}
                          onClick={() => void handleSaveNotes(item)}
                        >
                          Simpan catatan
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          aria-label={`Hapus - ${item.tenantName}`}
                          onClick={() => void handleDelete(item)}
                          className="text-[var(--wf-danger)] hover:bg-[var(--wf-danger)]/10 hover:text-[var(--wf-danger)]"
                        >
                          Hapus
                        </Button>
                      </div>

                      <p className="text-[11px] text-[var(--wf-ink-muted)]">
                        Menyetujui pengajuan tidak membuat event. Susun jadwalnya di Jadwal event setelah tanggal disepakati.
                      </p>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
