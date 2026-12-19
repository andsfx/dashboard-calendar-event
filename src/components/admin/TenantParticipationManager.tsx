import { useEffect, useMemo, useState } from 'react';
import {
  Building2, CalendarDays, Check, ChevronDown, ChevronUp, Copy, Mail, MapPin, Phone, Settings2, Store, Tag, Users,
} from 'lucide-react';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { NativeSelect } from '../shadcn/native-select';
import { Textarea } from '../shadcn/textarea';
import { Toggle } from '../shadcn/toggle';
import { InfoTip } from '../ui/InfoTip';
import type {
  TenantParticipation, TenantParticipationKind, TenantParticipationStatus,
} from '../../types';
import { formatDateRange } from '../../utils/eventUtils';
import {
  fetchTenantParticipationOptions,
  tenantParticipationOptionLabel,
  TENANT_PARTICIPATION_FALLBACK_OPTIONS,
  type TenantParticipationPatch,
} from '../../utils/api/tenantParticipationsApi';
import type { TenantParticipationOptionPublic } from '../../types';
import { TenantParticipationOptionsModal } from './TenantParticipationOptionsModal';

const KIND_LABELS: Record<TenantParticipationKind, string> = {
  booth: 'Open booth',
  voucher: 'Voucher',
  both: 'Booth + voucher',
};

const STATUS_LABELS: Record<TenantParticipationStatus, string> = {
  pending: 'Menunggu',
  contacted: 'Dihubungi',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

/**
 * Nada status memakai empat kunci signage yang sama dengan antrean Kolaborasi
 * Tenant: `action` menunggu tindakan, `accent` sedang ditangani, `live` berhasil,
 * `idle` selesai.
 */
const STATUS_TONES: Record<TenantParticipationStatus, string> = {
  pending: 'action',
  contacted: 'accent',
  approved: 'live',
  rejected: 'idle',
};

const TONE_DOTS: Record<string, string> = {
  action: 'bg-[var(--wf-action)]',
  accent: 'bg-[var(--wf-accent)]',
  live: 'bg-[var(--wf-live)]',
  idle: 'bg-[var(--wf-ink-muted)]',
};

// Label nilai opsi — helper terpusat `tenantParticipationOptionLabel`: daftar
// dinamis server (termasuk opsi custom admin) dulu, lalu fallback bawaan, lalu
// humanize (`min_spend` → "Min spend"). Nilai di luar semua daftar tetap
// terbaca, tidak pernah kosong. Dipanggil langsung di render dengan group +
// daftar `options` state komponen.

/**
 * Dua status yang mengubah nasib pengajuan dikonfirmasi; Menghubungi dan
 * kembali ke Menunggu tidak (murah dan mudah dibalik).
 */
const STATUS_CONFIRM: Partial<Record<TenantParticipationStatus, (item: TenantParticipation) => {
  title: string; message: string; confirmLabel: string;
}>> = {
  approved: (item) => ({
    title: 'Setujui partisipasi ini?',
    message: `Partisipasi ${item.tenantName} (${KIND_LABELS[item.kind]}) untuk "${item.eventTitle}" akan ditandai disetujui dan tampil di halaman event publik.`,
    confirmLabel: 'Setujui',
  }),
  rejected: (item) => ({
    title: 'Tolak partisipasi ini?',
    message: `Partisipasi ${item.tenantName} untuk "${item.eventTitle}" akan ditandai ditolak. Tenant dapat memantau statusnya lewat kode pengajuan.`,
    confirmLabel: 'Tolak',
  }),
};

const STATUSES = ['pending', 'contacted', 'approved', 'rejected'] as const satisfies readonly TenantParticipationStatus[];

const STATUS_FILTERS: Array<{ key: TenantParticipationStatus | 'all'; label: string; dot?: string }> = [
  { key: 'all', label: 'Semua' },
  ...STATUSES.map((status) => ({
    key: status,
    label: STATUS_LABELS[status],
    dot: TONE_DOTS[STATUS_TONES[status]],
  })),
];

/** Draft koreksi isian per kartu — base = nilai server saat pengetikan dimulai. */
interface CorrectionDraft {
  base: string;
  boothArea: string;
  boothStart: string;
  boothEnd: string;
  boothSize: string;
  boothProducts: string;
  boothScheme: TenantParticipation['boothScheme'];
  boothNeeds: string;
  voucherType: TenantParticipation['voucherType'];
  voucherTerms: string;
  voucherQuota: string;
  voucherFormat: TenantParticipation['voucherFormat'];
}

function correctionFrom(item: TenantParticipation): CorrectionDraft {
  return {
    base: `${item.updatedAt}`,
    boothArea: item.boothArea,
    boothStart: item.boothStart,
    boothEnd: item.boothEnd,
    boothSize: item.boothSize,
    boothProducts: item.boothProducts,
    boothScheme: item.boothScheme,
    boothNeeds: item.boothNeeds,
    voucherType: item.voucherType,
    voucherTerms: item.voucherTerms,
    voucherQuota: item.voucherQuota === null ? '' : String(item.voucherQuota),
    voucherFormat: item.voucherFormat,
  };
}

/** Perubahan draft vs baris server, dalam bentuk patch yang dikirim ke API. */
function diffCorrection(item: TenantParticipation, draft: CorrectionDraft): TenantParticipationPatch {
  const patch: TenantParticipationPatch = {};
  if (item.kind !== 'voucher') {
    if (draft.boothArea !== item.boothArea) patch.boothArea = draft.boothArea;
    if (draft.boothStart !== item.boothStart) patch.boothStart = draft.boothStart;
    if (draft.boothEnd !== item.boothEnd) patch.boothEnd = draft.boothEnd;
    if (draft.boothSize !== item.boothSize) patch.boothSize = draft.boothSize;
    if (draft.boothProducts !== item.boothProducts) patch.boothProducts = draft.boothProducts;
    if (draft.boothScheme !== item.boothScheme) patch.boothScheme = draft.boothScheme;
    if (draft.boothNeeds !== item.boothNeeds) patch.boothNeeds = draft.boothNeeds;
  }
  if (item.kind !== 'booth') {
    if (draft.voucherType !== item.voucherType) patch.voucherType = draft.voucherType;
    if (draft.voucherTerms !== item.voucherTerms) patch.voucherTerms = draft.voucherTerms;
    const serverQuota = item.voucherQuota === null ? '' : String(item.voucherQuota);
    if (draft.voucherQuota !== serverQuota) {
      patch.voucherQuota = draft.voucherQuota === '' ? '' : Number(draft.voucherQuota);
    }
    if (draft.voucherFormat !== item.voucherFormat) patch.voucherFormat = draft.voucherFormat;
  }
  return patch;
}

interface Props {
  participations: TenantParticipation[];
  isLoading: boolean;
  error: string;
  onRetry: () => void;
  onReview: (id: string, status: TenantParticipationStatus) => Promise<boolean>;
  onSaveNotes: (id: string, notes: string) => Promise<boolean>;
  onSaveCorrection: (id: string, patch: TenantParticipationPatch) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onConfirm: (options: { title: string; message: string; subject?: string; confirmLabel?: string }) => Promise<boolean>;
  /** Akun demo / viewer: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
}

/**
 * Antrean partisipasi tenant — open booth & voucher (`/dashboard/tenant-participations`).
 *
 * Satu kartu per pengajuan, urut terbaru dari server. Kartu ringkas memuat
 * identitas, event, kontak, dan kode pengajuan; koreksi isian, catatan, dan
 * tombol status ada di balik "Lihat detail lengkap" supaya antrean panjang
 * tidak merender puluhan editor sekaligus. Marcomm boleh mengoreksi isian
 * (K10) lewat panel koreksi — dikirim sebagai patch per-field, bukan seluruh
 * baris, sehingga dua staf yang menyunting field berbeda tidak saling menimpa.
 */
export function TenantParticipationManager({
  participations, isLoading, error, onRetry, onReview, onSaveNotes, onSaveCorrection, onDelete, onConfirm, readOnly = false,
}: Props) {
  const [filter, setFilter] = useState<TenantParticipationStatus | 'all'>('all');
  /** Pencarian tetap: nama tenant + judul event. */
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [notesDraft, setNotesDraft] = useState<Record<string, { value: string; base: string }>>({});
  const [corrections, setCorrections] = useState<Record<string, CorrectionDraft>>({});
  const [busyId, setBusyId] = useState('');
  /** Kode pengajuan yang baru disalin (A-008) — umpan balik 2 detik. */
  const [copiedCode, setCopiedCode] = useState('');
  // Opsi form dinamis (dikelola admin lewat modal); fallback bawaan dipakai
  // sampai daftar server tiba atau bila gagal — dropdown koreksi tetap terisi.
  const [options, setOptions] = useState<TenantParticipationOptionPublic[]>(TENANT_PARTICIPATION_FALLBACK_OPTIONS);

  /** Salin kode TPR ke clipboard dengan umpan balik singkat (A-008). */
  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((v) => (v === code ? '' : v)), 2000);
    } catch {
      /* clipboard tidak tersedia (mis. non-HTTPS): abaikan, kode tetap terlihat */
    }
  }
  const [optionsOpen, setOptionsOpen] = useState(false);

  const loadOptions = () => fetchTenantParticipationOptions();

  // Muat opsi dari server sekali saat mount — tanpa ini label chip/detail hanya
  // memakai fallback statis sampai modal "Kelola opsi" dibuka.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const next = await loadOptions();
        if (!cancelled) setOptions(next);
      } catch {
        // Biarkan fallback bawaan terpakai; antrean tetap bisa dibaca.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleOptionsOpen = () => {
    setOptionsOpen(true);
    void loadOptions().then(setOptions).catch(() => {});
  };


  const pendingCount = participations.filter((item) => item.status === 'pending').length;
  const visibleParticipations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return participations.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!q) return true;
      return item.eventTitle.toLowerCase().includes(q) || item.tenantName.toLowerCase().includes(q);
    });
  }, [participations, filter, query]);

  const liveDraft = (item: TenantParticipation) => {
    const draft = notesDraft[item.id];
    return draft !== undefined && draft.base === item.internalNotes ? draft : undefined;
  };

  const liveCorrection = (item: TenantParticipation) => {
    const draft = corrections[item.id];
    return draft !== undefined && draft.base === item.updatedAt ? draft : undefined;
  };

  const handleReview = async (id: string, status: TenantParticipationStatus, item: TenantParticipation) => {
    const confirmCopy = STATUS_CONFIRM[status];
    if (confirmCopy && !(await onConfirm(confirmCopy(item)))) return;
    setBusyId(id);
    try {
      await onReview(id, status);
    } finally {
      setBusyId('');
    }
  };

  const handleSaveNotes = async (item: TenantParticipation) => {
    const draft = liveDraft(item);
    if (!draft) return;
    setBusyId(item.id);
    try {
      const ok = await onSaveNotes(item.id, draft.value);
      if (ok) setNotesDraft((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
    } finally {
      setBusyId('');
    }
  };

  const handleSaveCorrection = async (item: TenantParticipation) => {
    const draft = liveCorrection(item);
    if (!draft) return;
    const patch = diffCorrection(item, draft);
    if (Object.keys(patch).length === 0) return;
    setBusyId(item.id);
    try {
      const ok = await onSaveCorrection(item.id, patch);
      if (ok) setCorrections((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item: TenantParticipation) => {
    const ok = await onConfirm({
      title: 'Hapus pengajuan?',
      message: `Partisipasi ${item.tenantName} untuk "${item.eventTitle}" akan dihapus permanen.`,
      confirmLabel: 'Hapus',
    });
    if (!ok) return;
    setBusyId(item.id);
    try {
      const deleted = await onDelete(item.id);
      if (deleted) {
        setNotesDraft((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
        setCorrections((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
        setExpanded((prev) => { const next = { ...prev }; delete next[item.id]; return next; });
      }
    } finally {
      setBusyId('');
    }
  };

  const setCorrection = (item: TenantParticipation, patch: Partial<CorrectionDraft>) => {
    setCorrections((prev) => ({
      ...prev,
      [item.id]: { ...(prev[item.id] ?? correctionFrom(item)), ...patch },
    }));
  };

  /** Pilihan aktif per grup + nilai sekarang bila tak ada di daftar (opsi mati/hapus). */
  const optionChoices = (group: TenantParticipationOptionPublic['group'], current: string) => {
    const active = options
      .filter((option) => option.group === group)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
    if (current !== '' && !active.some((option) => option.value === current)) {
      const known = tenantParticipationOptionLabel(group, current, options);
      const suffix = known === current
        ? `${current.split(/[_\s-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')} (tidak tersedia lagi)`
        : `${known} (nonaktif)`;
      return [...active, { group, value: current, label: suffix, sortOrder: 0 }];
    }
    return active;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-1.5">
          <h2 className="font-display text-lg font-bold text-[var(--wf-ink)]">Partisipasi tenant</h2>
          <InfoTip
            label="Penjelasan alur tinjauan"
            content="Alur: tinjau isian, hubungi tenant bila perlu, lalu Setujui atau Tolak. Disetujui berarti partisipasi tampil di halaman event publik; tenant memantau statusnya lewat kode pengajuan."
          />
        </div>
        <div className="flex items-center gap-3">
          <p className="text-xs text-[var(--wf-ink-muted)]">
            {pendingCount > 0
              ? `${pendingCount} dari ${participations.length} pengajuan menunggu tinjauan.`
              : `${participations.length} pengajuan, tidak ada yang menunggu tinjauan.`}
          </p>
          {!readOnly && (
            <Button variant="outline" onClick={handleOptionsOpen}>
              <Settings2 className="size-4" aria-hidden="true" />
              Kelola opsi
            </Button>
          )}
          {/* Panduan daftar opsi tetap tampil untuk akun baca-saja: isinya
              menjelaskan apa yang diatur, bukan mengubah apa pun. */}
          <InfoTip
            label="Penjelasan kelola opsi"
            content="Pilihan dropdown di form publik /partisipasi-tenant: skema booth, ukuran booth, jenis voucher, format voucher. Opsi nonaktif tidak muncul untuk pengajuan baru; pengajuan yang sudah masuk tidak berubah."
          />
        </div>
      </div>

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
        <InfoTip
          label="Penjelasan status pengajuan"
          content={(
            <ul className="space-y-1">
              <li>Menunggu: belum ditinjau.</li>
              <li>Dihubungi: tenant sudah dihubungi, keputusan belum diambil.</li>
              <li>Disetujui: tampil di halaman event publik.</li>
              <li>Ditolak: tidak tampil publik; tenant tetap melihat statusnya lewat kode pengajuan.</li>
              <li>Pilih salah satu chip untuk menyaring antrean.</li>
            </ul>
          )}
        />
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

      {isLoading && participations.length === 0 && (
        <p className="text-sm text-[var(--wf-ink-muted)]">Memuat pengajuan…</p>
      )}

      {!isLoading && participations.length === 0 && !error && (
        <p className="text-sm text-[var(--wf-ink-muted)]">
          Belum ada pengajuan. Tenant mengirim pengajuan lewat halaman publik <span className="wf-code">/partisipasi-tenant</span>.
        </p>
      )}

      {!isLoading && participations.length > 0 && visibleParticipations.length === 0 && (
        <p className="text-sm text-[var(--wf-ink-muted)]">
          {query.trim() ? 'Tidak ada hasil yang cocok. Coba kata kunci lain.' : 'Tidak ada pengajuan dengan status ini.'}
        </p>
      )}

      <ul className="space-y-3">
        {visibleParticipations.map((item) => {
          const draft = liveDraft(item);
          const notes = draft ? draft.value : item.internalNotes;
          const notesDirty = notes !== item.internalNotes;
          const correction = liveCorrection(item);
          const correctionPatch = correction ? diffCorrection(item, correction) : {};
          const correctionDirty = Object.keys(correctionPatch).length > 0;
          const busy = busyId === item.id;
          const isOpen = expanded[item.id] === true;
          const showBooth = item.kind !== 'voucher';
          const showVoucher = item.kind !== 'booth';

          return (
            <li key={item.id} className="rounded-[var(--radius-card)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-4">
              {/* Zona ringkas */}
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  {/* Nama dan nomor unit mengalir sebagai SATU paragraf. Sebelumnya
                      keduanya flex item terpisah tanpa `min-w-0`, sehingga nama
                      panjang membungkus 3 baris sementara "· <unit>" di sebelahnya
                      membungkus sendiri — blok nama jadi ragged. */}
                  <p className="flex items-start gap-2 text-sm font-bold text-[var(--wf-ink)]">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {item.tenantName}
                      {item.unitNumber && <span className="font-normal text-[var(--wf-ink-muted)]"> · {item.unitNumber}</span>}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--wf-ink-muted)]">
                    {item.tenantCategory}
                    {/* Kode pengajuan TPR dipakai tenant untuk cek status; tombol
                        salin menghindari salah ketik saat staf mengirim lewat WA/telepon (A-008). */}
                    <span className="ml-1 inline-flex items-center gap-1 font-mono text-[11px]">
                      · {item.code}
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(item.code)}
                        className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--wf-ink-muted)] transition-colors hover:bg-[var(--wf-board-2)] hover:text-[var(--wf-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-tosca)]"
                        title={copiedCode === item.code ? 'Kode tersalin' : `Salin kode ${item.code}`}
                        aria-label={copiedCode === item.code ? `Kode ${item.code} tersalin` : `Salin kode pengajuan ${item.code}`}
                      >
                        {copiedCode === item.code
                          ? <Check className="h-3 w-3 text-[var(--wf-live)]" aria-hidden />
                          : <Copy className="h-3 w-3" aria-hidden />}
                      </button>
                    </span>
                    {item.tenantId && <span className="ml-1 font-mono text-[11px]">· ID tenant {item.tenantId}</span>}
                    {!item.tenantId && <span className="ml-1">· diisi manual</span>}
                  </p>
                </div>
                {/* `ml-auto` menjaga chip tetap rata kanan saat baris wrap
                    (blok kiri penuh) — sebelumnya chip "melompat" ke kiri
                    bawah sementara kartu lain menaruhnya di kanan atas. */}
                <span className={`wf-key wf-key--${STATUS_TONES[item.status]} ml-auto shrink-0`}>
                  <span className="wf-dot" aria-hidden />
                  {STATUS_LABELS[item.status]}
                </span>
              </div>

              {/* Baris judul + pill jenis: flex-wrap dengan pill `shrink-0
                  whitespace-nowrap` sebagai flex item ATOMIK. Sebelumnya pill
                  inline di dalam <p>, jadi saat judul memenuhi baris pill
                  terbelah dua (2 fragmen) di 390–430px. */}
              <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[var(--wf-ink)]">
                <span className="min-w-0 [overflow-wrap:anywhere]">{item.eventTitle}</span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--wf-ink-muted)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--wf-ink-muted)]">
                  {KIND_LABELS[item.kind]}
                </span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                {item.eventDate && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    Event {item.eventDate}
                  </span>
                )}
                {showBooth && item.boothArea && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.boothArea}
                  </span>
                )}
                {showBooth && item.boothStart && (
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    Booth {formatDateRange(item.boothStart, item.boothEnd || item.boothStart)}
                  </span>
                )}
                {showVoucher && (
                  <span className="inline-flex items-center gap-1">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    {tenantParticipationOptionLabel('voucher_type', item.voucherType, options)}
                    {item.voucherQuota !== null && ` · ${item.voucherQuota} voucher`}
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

              {/* Zona detail: isian lengkap, koreksi, catatan, dan aksi review. */}
              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-[var(--wf-rule)] pt-3">
                  {showBooth && (
                    <div className="space-y-1 text-sm text-[var(--wf-ink)]">
                      <p className="flex items-center gap-1 text-xs font-semibold text-[var(--wf-ink-muted)]">
                        Booth
                        <InfoTip
                          label="Panduan meninjau booth"
                          content="Periksa kecocokan area, tanggal, dan kebutuhan fasilitas dengan rencana event sebelum menyetujui."
                        />
                      </p>
                      <p className="[overflow-wrap:anywhere]">
                        {item.boothProducts || '—'}
                        {item.boothSize && <span className="ml-2 text-xs text-[var(--wf-ink-muted)]">· {item.boothSize}</span>}
                      </p>
                      <p className="text-xs text-[var(--wf-ink-muted)]">
                        Skema: {tenantParticipationOptionLabel('booth_scheme', item.boothScheme, options)}
                        {item.boothNeeds && <span> · Kebutuhan: {item.boothNeeds}</span>}
                      </p>
                    </div>
                  )}
                  {showVoucher && (
                    <div className="space-y-1 text-sm text-[var(--wf-ink)]">
                      <p className="flex items-center gap-1 text-xs font-semibold text-[var(--wf-ink-muted)]">
                        Voucher
                        <InfoTip
                          label="Panduan meninjau voucher"
                          content="Periksa jenis, format, dan kuota voucher. Kuota kosong berarti tanpa batas."
                        />
                      </p>
                      <p className="[overflow-wrap:anywhere]">{item.voucherTerms || '—'}</p>
                      <p className="text-xs text-[var(--wf-ink-muted)]">
                        {tenantParticipationOptionLabel('voucher_type', item.voucherType, options)} · {tenantParticipationOptionLabel('voucher_format', item.voucherFormat, options)}
                        {item.voucherQuota !== null && ` · kuota ${item.voucherQuota}`}
                      </p>
                    </div>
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

                      {/* Koreksi isian (K10): patch per-field, bukan seluruh baris. */}
                      {(() => {
                        const c = correction ?? correctionFrom(item);
                        return (
                          <details className="rounded-[var(--radius-control)] border border-[var(--wf-rule)] p-3">
                            <summary className="cursor-pointer text-xs font-semibold text-[var(--wf-ink)]">
                              Koreksi isian tenant
                              <InfoTip
                                label="Penjelasan koreksi isian"
                                content="Hanya field yang diubah yang dikirim ke server, jadi perubahan staf lain pada field berbeda tidak tertimpa. Status pengajuan tidak ikut berubah."
                              />
                            </summary>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              {showBooth && (
                                <>
                                  <div>
                                    <Label htmlFor={`tp-boothArea-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Area booth</Label>
                                    <Input id={`tp-boothArea-${item.id}`} value={c.boothArea} maxLength={200} onChange={(e) => setCorrection(item, { boothArea: e.target.value })} />
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-boothSize-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Ukuran booth</Label>
                                    <NativeSelect id={`tp-boothSize-${item.id}`} value={c.boothSize} className="w-full" onChange={(e) => setCorrection(item, { boothSize: e.target.value })}>
                                      {c.boothSize === '' && <option value="" disabled>— Belum diisi —</option>}
                                      {optionChoices('booth_size', c.boothSize).map((option) => (
                                        <option key={option.value} value={option.value}>{option.label}</option>
                                      ))}
                                    </NativeSelect>
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-boothStart-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Mulai booth (YYYY-MM-DD)</Label>
                                    <Input id={`tp-boothStart-${item.id}`} value={c.boothStart} onChange={(e) => setCorrection(item, { boothStart: e.target.value })} />
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-boothEnd-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Selesai booth (YYYY-MM-DD)</Label>
                                    <Input id={`tp-boothEnd-${item.id}`} value={c.boothEnd} onChange={(e) => setCorrection(item, { boothEnd: e.target.value })} />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <Label htmlFor={`tp-boothProducts-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Produk atau jasa</Label>
                                    <Textarea id={`tp-boothProducts-${item.id}`} rows={2} value={c.boothProducts} maxLength={1000} onChange={(e) => setCorrection(item, { boothProducts: e.target.value })} />
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-boothScheme-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Skema booth</Label>
                                    <NativeSelect id={`tp-boothScheme-${item.id}`} value={c.boothScheme} className="w-full" onChange={(e) => setCorrection(item, { boothScheme: e.target.value as TenantParticipation['boothScheme'] })}>
                                      {optionChoices('booth_scheme', c.boothScheme).map((option) => (
                                        <option key={option.value} value={option.value}>{option.label}</option>
                                      ))}
                                    </NativeSelect>
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-boothNeeds-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Kebutuhan fasilitas</Label>
                                    <Input id={`tp-boothNeeds-${item.id}`} value={c.boothNeeds} maxLength={2000} onChange={(e) => setCorrection(item, { boothNeeds: e.target.value })} />
                                  </div>
                                </>
                              )}
                              {showVoucher && (
                                <>
                                  <div>
                                    <Label htmlFor={`tp-voucherType-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Jenis voucher</Label>
                                    <NativeSelect id={`tp-voucherType-${item.id}`} value={c.voucherType} className="w-full" onChange={(e) => setCorrection(item, { voucherType: e.target.value as TenantParticipation['voucherType'] })}>
                                      {optionChoices('voucher_type', c.voucherType).map((option) => (
                                        <option key={option.value} value={option.value}>{option.label}</option>
                                      ))}
                                    </NativeSelect>
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-voucherFormat-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Format voucher</Label>
                                    <NativeSelect id={`tp-voucherFormat-${item.id}`} value={c.voucherFormat} className="w-full" onChange={(e) => setCorrection(item, { voucherFormat: e.target.value as TenantParticipation['voucherFormat'] })}>
                                      {optionChoices('voucher_format', c.voucherFormat).map((option) => (
                                        <option key={option.value} value={option.value}>{option.label}</option>
                                      ))}
                                    </NativeSelect>
                                  </div>
                                  <div>
                                    <Label htmlFor={`tp-voucherQuota-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Kuota voucher (kosongkan bila tanpa kuota)</Label>
                                    <Input id={`tp-voucherQuota-${item.id}`} value={c.voucherQuota} onChange={(e) => setCorrection(item, { voucherQuota: e.target.value.replace(/[^\d]/g, '') })} />
                                  </div>
                                  <div className="sm:col-span-2">
                                    <Label htmlFor={`tp-voucherTerms-${item.id}`} className="mb-1 block text-xs font-semibold text-[var(--wf-ink-muted)]">Ketentuan voucher</Label>
                                    <Textarea id={`tp-voucherTerms-${item.id}`} rows={3} value={c.voucherTerms} maxLength={2000} onChange={(e) => setCorrection(item, { voucherTerms: e.target.value })} />
                                  </div>
                                </>
                              )}
                            </div>
                            <div className="mt-3">
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy || !correctionDirty}
                                aria-label={`Simpan koreksi - ${item.tenantName}`}
                                onClick={() => void handleSaveCorrection(item)}
                              >
                                Simpan koreksi
                              </Button>
                            </div>
                          </details>
                        );
                      })()}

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
                        Menyetujui partisipasi tidak membuat event baru; event tujuan sudah dipilih tenant.
                        Booth dan voucher yang disetujui tampil di halaman detail event publik.
                      </p>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!readOnly && (
        <TenantParticipationOptionsModal
          isOpen={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          onSaved={() => void loadOptions()}
        />
      )}
    </div>
  );
}
