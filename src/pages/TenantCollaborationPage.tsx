import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays, CheckCircle2, FileText, Handshake, Paperclip, Send, X,
} from 'lucide-react';
import type { TenantEventProposalInput, TenantEventProposalType } from '../types';
import { fetchEventAreas, submitTenantEventProposal, uploadTenantProposalAttachment, type TenantDropdownOption } from '../utils/domainApi';
import { TenantSearchSelect } from '../components/survey/TenantSurveyShared';
import { getTodayIsoWib } from '../utils/eventDateTime';
import { validateEmail, validatePhone } from '../utils/validation';
import { MARCOMM_WHATSAPP, MIN_RECOMMENDED_DAYS } from '../constants/sop';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { usePageMeta } from '../utils/pageMeta';
import { ApiError } from '../lib/rest';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { Label } from '../components/shadcn/label';
import { NativeSelect } from '../components/shadcn/native-select';
import { Textarea } from '../components/shadcn/textarea';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

const EVENT_TYPES: { value: TenantEventProposalType; label: string }[] = [
  { value: 'promo', label: 'Promo atau diskon' },
  { value: 'workshop', label: 'Workshop atau kelas' },
  { value: 'exhibition', label: 'Pameran produk' },
  { value: 'performance', label: 'Pertunjukan atau hiburan' },
  { value: 'launching', label: 'Peluncuran produk' },
  { value: 'other', label: 'Lainnya' },
];

/** Selaras dengan allowlist server: lampiran berupa dokumen atau materi gambar, maksimal 20MB. */
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
/**
 * Satu peta tipe → ekstensi yang sah, bukan dua daftar terpisah. Tipe yang diklaim
 * berkas dan ekstensinya harus sepadan: `.png` yang mengaku `application/pdf` ditolak
 * di sini, bukan baru ketahuan di verifikasi magic-bytes server dengan pesan yang
 * membingungkan. Server menyimpan ekstensi objek dari MIME (bukan dari nama berkas),
 * jadi ekstensi di nama berkas tidak pernah ikut menentukan tipe tersimpan.
 */
const ATTACHMENT_TYPES: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
};
/** Daftar format untuk `accept` dan pesan penolakan, diturunkan dari peta di atas agar tidak menyimpang. */
const ATTACHMENT_ACCEPT = [
  ...Object.keys(ATTACHMENT_TYPES),
  ...Object.values(ATTACHMENT_TYPES).flat().map((ext) => `.${ext}`),
].join(',');
const ATTACHMENT_FORMATS = 'PDF, Word (DOC/DOCX), PNG, atau JPEG';

const EMPTY_FORM: TenantEventProposalInput = {
  tenantId: '',
  tenantName: '', unitNumber: '', tenantCategory: '',
  contactName: '', phone: '', email: '',
  eventTitle: '', eventType: 'promo', eventDescription: '',
  proposedStart: '', proposedEnd: '', preferredArea: '', expectedVisitors: '', needs: '',
  proposalFileUrl: '', proposalFileName: '', proposalMimeType: '',
};

/**
 * Kontrol form. `border-[var(--wf-rule-control)]` dipilih karena batas input adalah satu-satunya
 * penanda bidang di atas kartu putih, jadi ia harus lolos 3:1 non-teks (WCAG 1.4.11):
 * #7d8579 vs putih = 3.82:1, vs bidang gelap #2d382f = 3.20:1. Placeholder gelap
 * memakai slate-300 (6.65:1); slate-400 hanya 3.20:1 dan gagal 4.5:1.
 *
 * `h-auto` menaklukkan tinggi bawaan `Input`/`Textarea` shadcn (`h-8`) sehingga padding asli
 * (`py-3`) tetap yang menentukan tinggi. Sufiks `!` dipakai pada kelas yang kalah urutan dari
 * token bawaan shadcn (`rounded-lg`, `ring-3`, `ring-ring/50`, `aria-invalid:*`) supaya tampilan
 * kontrol tidak bergeser; `dark:bg-\[var\(--wf-board\)\]` mempertahankan latar kontrol putih di tema gelap.
 */
const inputClass = 'h-auto w-full rounded-[var(--radius-control)]! border border-[var(--wf-rule-control)] bg-[var(--wf-board)] px-4 py-3 text-sm text-[var(--wf-ink)] outline-none transition! placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-rule-control)]! focus-visible:ring-2! focus-visible:ring-[var(--brand-tosca)]! aria-invalid:border-[var(--wf-rule-control)]! aria-invalid:ring-0!';
/**
 * `className` pada `NativeSelect` mendarat di pembungkus, bukan di elemen pilihannya, jadi
 * token kontrol lama dioper lewat varian anak (`[&>select]:*`). Padding kanan dibiarkan
 * `pr-8` bawaan agar chevron yang digambar primitive tidak menimpa teks pilihan.
 */
const nativeSelectClass = 'w-full [&>select]:h-auto [&>select]:rounded-[var(--radius-control)] [&>select]:bg-[var(--wf-board)] [&>select]:pl-4 [&>select]:py-3 [&>select]:transition [&>select]:focus-visible:border-[var(--wf-rule-control)] [&>select]:focus-visible:ring-2 [&>select]:focus-visible:ring-[var(--brand-tosca)] [&>select]:aria-invalid:border-[var(--wf-rule-control)] [&>select]:aria-invalid:ring-0';
/**
 * TenantSearchSelect adalah komponen survei (rounded-xl 20px, py-2 38px, latar
 * gelap sama dengan kartu). Halaman ini menyetelnya agar setara input lain:
 * `rounded-md` = --radius-md 0.75rem = --radius-control, ditulis sebagai kelas
 * yang bisa di-merge `cn()` (kunci konflik `rounded`), bukan var() arbitrary.
 */
const tenantFieldClass = 'rounded-md border-[var(--wf-rule-control)] py-3 bg-[var(--wf-board-2)] placeholder:text-[var(--wf-ink-muted)]';
const labelClass = 'mb-1.5 block! select-text! text-xs font-semibold leading-normal text-[var(--wf-ink-muted)]';
const focusRing = 'ui-focus-ring';

export function TenantCollaborationPage({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Kolaborasi event tenant - Metropolitan Mall Bekasi',
    description: 'Ajukan ide event kerja sama untuk gerai Anda di Metropolitan Mall Bekasi: peluncuran produk, workshop, atau aktivasi khusus. Lampirkan proposal untuk ditinjau tim Marcomm.',
  });

  const [form, setForm] = useState<TenantEventProposalInput>({ ...EMPTY_FORM });
  const [areaOptions, setAreaOptions] = useState<string[]>([]);
  /**
   * Tenant diambil dari master MID (pilih dari daftar) supaya nama/unit/kategori
   * konsisten dengan data mall. Jalur manual tetap ada karena halaman ini
   * publik: bila tenant belum terdaftar atau layanan MID sedang bermasalah,
   * form tidak boleh mati total.
   */
  const [selectedTenant, setSelectedTenant] = useState<TenantDropdownOption | null>(null);
  const [manualEntry, setManualEntry] = useState(false);
  /** Field yang terisi otomatis dan belum disentuh user — direset saat pilihan dilepas. */
  const [autoFilled, setAutoFilled] = useState({ unitNumber: false, tenantCategory: false });
  const [file, setFile] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  /** Target fokus setelah form unmount: tanpa ini fokus jatuh ke <body> tanpa kabar. */
  const successRef = useRef<HTMLDivElement | null>(null);

  useUnsavedChangesGuard(
    !submitted && Boolean(
      form.tenantName.trim() || form.contactName.trim() || form.phone.trim() ||
      form.email.trim() || form.eventTitle.trim() || form.eventDescription.trim() || file,
    ),
  );

  useEffect(() => {
    if (submitted) successRef.current?.focus();
  }, [submitted]);

  // Daftar Area kanonis (aktif) untuk pilihan lokasi. Gagal memuat = tetap bisa
  // mengajukan: kolomnya jatuh ke input teks bebas, bukan memblokir form.
  useEffect(() => {
    let cancelled = false;
    fetchEventAreas()
      .then((areas) => { if (!cancelled) setAreaOptions(areas.map((area) => area.name).filter(Boolean)); })
      .catch(() => { if (!cancelled) setAreaOptions([]); });
    return () => { cancelled = true; };
  }, []);

  const setField = <K extends keyof TenantEventProposalInput>(key: K, value: TenantEventProposalInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    // Field hasil auto-isi MID yang disentuh user berhenti dianggap otomatis,
    // supaya melepas pilihan tenant tidak menghapus ketikan user.
    if (key === 'unitNumber') {
      setAutoFilled((prev) => (prev.unitNumber ? { ...prev, unitNumber: false } : prev));
    } else if (key === 'tenantCategory') {
      setAutoFilled((prev) => (prev.tenantCategory ? { ...prev, tenantCategory: false } : prev));
    }
    setError('');
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /** Pilih tenant dari master MID → isi nama, unit, dan kategori sekaligus. */
  const handleTenantSelect = (tenant: TenantDropdownOption | null) => {
    setSelectedTenant(tenant);
    setForm((prev) => {
      if (!tenant) {
        // Lepas pilihan: buang hanya field yang masih murni hasil auto-isi,
        // jangan hapus yang sudah disunting user.
        return {
          ...prev,
          tenantId: '',
          unitNumber: autoFilled.unitNumber ? '' : prev.unitNumber,
          tenantCategory: autoFilled.tenantCategory ? '' : prev.tenantCategory,
        };
      }
      return {
        ...prev,
        tenantId: tenant.id,
        tenantName: tenant.name,
        unitNumber: tenant.lot,
        tenantCategory: tenant.category,
      };
    });
    setAutoFilled(tenant
      ? { unitNumber: Boolean(tenant.lot), tenantCategory: Boolean(tenant.category) }
      : { unitNumber: false, tenantCategory: false });
    setError('');
    setFieldErrors((prev) => {
      if (!prev.tenantName) return prev;
      const next = { ...prev };
      delete next.tenantName;
      return next;
    });
  };

  /** Pindah jalur pengisian tenant; pilihan MID dibuang agar tidak ada data separuh. */
  const switchEntryMode = (manual: boolean) => {
    setManualEntry(manual);
    setSelectedTenant(null);
    setForm((prev) => ({
      ...prev,
      tenantId: '',
      tenantName: '',
      // Unit/kategori dari tenant MID sebelumnya tidak boleh tertinggal: nama
      // tenant sudah kosong, jadi sisa itu akan terkirim sebagai data campuran.
      unitNumber: autoFilled.unitNumber ? '' : prev.unitNumber,
      tenantCategory: autoFilled.tenantCategory ? '' : prev.tenantCategory,
    }));
    setAutoFilled({ unitNumber: false, tenantCategory: false });
    setError('');
    setFieldErrors((prev) => {
      if (!prev.tenantName) return prev;
      const next = { ...prev };
      delete next.tenantName;
      return next;
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!picked) { setFile(null); return; }
    const extension = picked.name.split('.').pop()?.toLowerCase() || '';
    const allowedExtensions = ATTACHMENT_TYPES[picked.type];
    if (!allowedExtensions || !allowedExtensions.includes(extension)) {
      setFile(null);
      setError(`Lampiran harus ${ATTACHMENT_FORMATS}.`);
      return;
    }
    if (picked.size > ATTACHMENT_MAX_BYTES) {
      setFile(null);
      setError('Ukuran file melebihi batas 20 MB. Mohon kompres berkas proposal Anda lalu unggah kembali.');
      return;
    }
    setFile(picked);
    setError('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors: Record<string, string> = {};

    if (!manualEntry && !selectedTenant) errors.tenantName = 'Pilih nama gerai Anda dari daftar, atau gunakan opsi pengisian manual.';
    else if (form.tenantName.trim().length < 2) errors.tenantName = 'Nama gerai wajib diisi (minimal 2 karakter).';
    if (form.contactName.trim().length < 3) errors.contactName = 'Nama PIC tenant wajib diisi (minimal 3 karakter).';
    const phoneCheck = validatePhone(form.phone);
    if (!phoneCheck.valid) errors.phone = 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).';
    if (!form.email.trim()) {
      errors.email = 'Alamat email PIC wajib diisi.';
    } else if (!validateEmail(form.email).valid) {
      errors.email = 'Alamat email belum sesuai format. Periksa kembali penulisannya.';
    }
    if (!form.preferredArea.trim()) errors.preferredArea = 'Pilih preferensi area mall untuk kegiatan Anda.';
    if (form.eventTitle.trim().length < 3) errors.eventTitle = 'Judul rencana event wajib diisi (minimal 3 karakter).';
    if (form.eventDescription.trim().length < 30) errors.eventDescription = 'Ceritakan ringkasan konsep minimal 30 karakter agar tim kurasi memahami rencananya.';
    if (!form.proposedStart) errors.proposedStart = 'Tanggal mulai wajib diisi.';
    else if (form.proposedStart < getTodayIsoWib()) errors.proposedStart = 'Tanggal mulai tidak boleh di masa lalu.';
    if (form.proposedEnd && form.proposedStart && form.proposedEnd < form.proposedStart) {
      errors.proposedEnd = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      let payload = form;
      if (file) {
        const upload = await uploadTenantProposalAttachment(file);
        payload = {
          ...form,
          proposalFileUrl: upload.fileUrl,
          proposalFileName: upload.fileName,
          proposalMimeType: upload.mimeType,
        };
      }
      await submitTenantEventProposal(payload);
      setSubmitted(true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === '429') {
        setError('Terlalu banyak percobaan pengiriman. Mohon tunggu sekitar 1 menit sebelum mengirim pengajuan berikutnya.');
      } else if (code === '400' || code === '422') {
        setError('Ada data yang belum sesuai. Periksa kembali kolom yang ditandai, lalu kirim ulang.');
      } else {
        setError('Pengajuan belum berhasil terkirim. Koneksi ke server sedang terganggu. Isian formulir di halaman ini belum hilang, silakan coba kirim ulang beberapa saat lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ui-dashboard-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>

      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="mx-auto max-w-3xl px-4 pb-16 pt-10 outline-none sm:px-6">
        <RevealSection as="div">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]">Kolaborasi event tenant</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Ajukan ide event kerja sama untuk gerai Anda
          </h1>
          <p className="mt-3 text-sm leading-7 ui-text-secondary">
            Punya rencana peluncuran produk, workshop, atau aktivasi khusus dari gerai Anda? Kirim konsep dan proposalnya di sini untuk kami tinjau bersama tim mall.
          </p>
          <p className="mt-3 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-3 text-xs leading-6 text-[var(--wf-ink-muted)]">
            Pengajuan masuk ke antrean tinjauan privat tim Marcomm. Pengiriman formulir belum mengunci area atau jadwal secara otomatis sebelum ada konfirmasi resmi.
          </p>
        </RevealSection>

        <RevealSection aria-labelledby="alur-title" className="mt-8 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 sm:p-6">
          <h2 id="alur-title" className="font-display text-lg font-bold">Alur pengajuan</h2>
          <ol className="mt-3 space-y-3 text-sm ui-text-secondary">
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">1</span>
              <span>Kirim pengajuan lewat formulir ini. Lampiran proposal (PDF, Word, atau gambar PNG/JPEG) bersifat opsional bila konsepnya sudah tertulis.</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">2</span>
              <span>Tim meninjau kelayakan jadwal, area, dan kebutuhan fasilitas. Bila perlu, kami menghubungi PIC untuk membahas detail.</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">3</span>
              <span>Bila disetujui, kami menyusun jadwal bersama dan mengonfirmasi tanggal final secara tertulis. Pengajuan yang masuk belum berarti jadwal terkunci.</span>
            </li>
          </ol>
          <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-card)] bg-[var(--wf-board-2)] p-3 text-xs text-[var(--wf-ink-muted)]">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Siapkan perkiraan tanggal dan area yang diinginkan. Ajukan minimal {MIN_RECOMMENDED_DAYS} hari sebelum tanggal rencana agar kami sempat memproses penjadwalan dan perizinan.
          </p>
        </RevealSection>

        {/* Isi formulir sengaja DI LUAR `RevealSection`: wrapper itu memindahkan
            subtree-nya saat tween GSAP mulai, dan pemindahan DOM mencabut fokus
            elemen yang sedang diketik (input tenant kehilangan sisa ketikan di
            lingkungan tes yang menjadwalkan tween di tengah `user.type`).
            Judul tetap dianimasikan. */}
        <section aria-labelledby="form-title" className="mt-8 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 sm:p-6">
          <RevealSection as="div">
            <h2 id="form-title" className="font-display text-lg font-bold">Formulir pengajuan</h2>
          </RevealSection>

          {submitted ? (
            <div ref={successRef} tabIndex={-1} className="mt-4 rounded-[var(--radius-card)] border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 outline-none dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/70 px-2.5 py-1 text-xs font-bold dark:bg-emerald-900/60">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Proposal Diterima
              </span>
              <h3 className="mt-3 text-lg font-bold leading-tight">Pengajuan kolaborasi tenant Anda sudah kami terima</h3>
              <p className="mt-1 leading-6">
                Terima kasih{form.contactName ? `, ${form.contactName}` : ''} dari {form.tenantName || 'gerai Anda'}. Proposal untuk {form.eventTitle || 'rencana event Anda'} telah masuk ke antrean tinjauan privat tim Marketing Communications Metropolitan Mall Bekasi.
              </p>
              <p className="mt-2 text-xs leading-5">
                Tim kami akan meninjau konsep dan mengecek ketersediaan area dalam 5 hari kerja, lalu menghubungi Anda via WhatsApp untuk diskusi lebih lanjut. Area dan tanggal baru resmi terkunci setelah kesepakatan bersama.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={`${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(
                    `Halo tim Marcomm Metmal Bekasi, saya ${form.contactName} dari ${form.tenantName} baru saja mengirim proposal kolaborasi tenant untuk "${form.eventTitle}". Mohon info proses tinjauannya ya.`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                >
                  Konfirmasi via WhatsApp
                </a>
                <Link
                  to="/"
                  className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline dark:text-emerald-200"
                >
                  Kembali ke Beranda
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">Identitas Gerai Tenant</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {!manualEntry ? (
                    <div className="sm:col-span-2">
                      <Label className={labelClass} htmlFor="tp-tenant">
                        Cari nama gerai atau kode MID Anda <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                      </Label>
                      <TenantSearchSelect
                        id="tp-tenant"
                        value={selectedTenant?.name || form.tenantName}
                        onChange={(next) => setField('tenantName', next)}
                        onTenantSelect={handleTenantSelect}
                        required
                        error={fieldErrors.tenantName}
                        className={tenantFieldClass}
                        placeholder="Ketik minimal 2 huruf nama gerai atau kode MID..."
                        loadingLabel="Memuat daftar tenant Metmal Bekasi..."
                        hintText="Pilih gerai Anda dari daftar agar data terisi otomatis."
                      />
                      {selectedTenant && (
                        <div className="mt-2 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-3 py-2">
                          <p className="text-xs font-semibold text-[var(--wf-ink)]">{selectedTenant.name}</p>
                          <p className="text-[11px] text-[var(--wf-ink-muted)]">
                            {[selectedTenant.category, selectedTenant.floor, selectedTenant.lot && `Lot ${selectedTenant.lot}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => switchEntryMode(true)}
                        className={`${focusRing} mt-2 inline-flex h-auto min-h-11 items-center whitespace-normal! text-xs font-semibold text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)] underline-offset-2 hover:bg-transparent hover:text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]! hover:underline dark:text-[var(--brand-tosca-soft)] dark:hover:bg-transparent dark:hover:text-[var(--brand-tosca-soft)]! active:translate-y-0!`}
                      >
                        Gerai Anda belum muncul di daftar atau koneksi sedang lambat? Isi data gerai secara manual di sini.
                      </Button>
                    </div>
                  ) : (
                    <div className="sm:col-span-2">
                      <Label className={labelClass} htmlFor="tp-tenant-manual">
                        Nama Gerai <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                      </Label>
                      <Input
                        id="tp-tenant-manual"
                        className={inputClass}
                        value={form.tenantName}
                        onChange={(e) => setField('tenantName', e.target.value)}
                        maxLength={200}
                        aria-invalid={Boolean(fieldErrors.tenantName)}
                        aria-describedby={fieldErrors.tenantName ? 'tp-tenant-err' : undefined}
                      />
                      {fieldErrors.tenantName && <p id="tp-tenant-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.tenantName}</p>}
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => switchEntryMode(false)}
                        className={`${focusRing} mt-2 inline-flex h-auto min-h-11 items-center whitespace-normal! text-xs font-semibold text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)] underline-offset-2 hover:bg-transparent hover:text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]! hover:underline dark:text-[var(--brand-tosca-soft)] dark:hover:bg-transparent dark:hover:text-[var(--brand-tosca-soft)]! active:translate-y-0!`}
                      >
                        Cari tenant di daftar
                      </Button>
                    </div>
                  )}
                  <div>
                    <Label className={labelClass} htmlFor="tp-unit">Lokasi / Lantai Gerai</Label>
                    <Input id="tp-unit" className={inputClass} value={form.unitNumber} onChange={(e) => setField('unitNumber', e.target.value)} maxLength={50} placeholder="Contoh: Lt. 2 Blok B-12" />
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-category">Kategori tenant</Label>
                    <Input id="tp-category" className={inputClass} value={form.tenantCategory} onChange={(e) => setField('tenantCategory', e.target.value)} maxLength={100} placeholder="Contoh: F&B, Fashion" />
                  </div>
                </div>
              </fieldset>

              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">PIC yang bisa dihubungi</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className={labelClass} htmlFor="tp-contact">
                      Nama PIC tenant <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <Input
                      id="tp-contact"
                      className={inputClass}
                      value={form.contactName}
                      onChange={(e) => setField('contactName', e.target.value)}
                      placeholder="Contoh: Hendra Gunawan"
                      maxLength={100}
                      aria-invalid={Boolean(fieldErrors.contactName)}
                      aria-describedby={fieldErrors.contactName ? 'tp-contact-err' : 'tp-contact-hint'}
                    />
                    {fieldErrors.contactName
                      ? <p id="tp-contact-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.contactName}</p>
                      : <p id="tp-contact-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Penanggung jawab dari pihak tenant atau kantor pusat brand.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-phone">
                      Nomor WhatsApp PIC <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <Input
                      id="tp-phone"
                      className={inputClass}
                      value={form.phone}
                      onChange={(e) => setField('phone', e.target.value)}
                      placeholder="Contoh: 081234567890"
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? 'tp-phone-err' : 'tp-phone-hint'}
                    />
                    {fieldErrors.phone
                      ? <p id="tp-phone-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.phone}</p>
                      : <p id="tp-phone-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Digunakan untuk koordinasi hasil tinjauan dan diskusi konsep.</p>}
                  </div>
                  <div className="sm:col-span-2">
                    <Label className={labelClass} htmlFor="tp-email">Alamat email PIC <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                    <Input
                      id="tp-email"
                      type="email"
                      className={inputClass}
                      value={form.email}
                      onChange={(e) => setField('email', e.target.value)}
                      placeholder="Contoh: hendra@brand.co.id"
                      maxLength={255}
                      required
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'tp-email-err' : 'tp-email-hint'}
                    />
                    {fieldErrors.email
                      ? <p id="tp-email-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.email}</p>
                      : <p id="tp-email-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Untuk pengiriman konfirmasi dan dokumen pendukung.</p>}
                  </div>
                </div>
              </fieldset>

              <fieldset className="sm:col-span-2">
                <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">Rencana event</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label className={labelClass} htmlFor="tp-title">
                      Judul rencana event <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <Input
                      id="tp-title"
                      className={inputClass}
                      value={form.eventTitle}
                      onChange={(e) => setField('eventTitle', e.target.value)}
                      maxLength={200}
                      placeholder="Contoh: Grand Launching Menu Baru & Cooking Demo"
                      aria-invalid={Boolean(fieldErrors.eventTitle)}
                      aria-describedby={fieldErrors.eventTitle ? 'tp-title-err' : 'tp-title-hint'}
                    />
                    {fieldErrors.eventTitle
                      ? <p id="tp-title-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.eventTitle}</p>
                      : <p id="tp-title-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Tulis nama acara atau aktivasi yang ingin Anda gelar.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-type">Jenis kegiatan</Label>
                    <NativeSelect id="tp-type" className={nativeSelectClass} value={form.eventType} onChange={(e) => setField('eventType', e.target.value as TenantEventProposalType)}>
                      {EVENT_TYPES.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-visitors">Perkiraan pengunjung</Label>
                    <Input id="tp-visitors" className={inputClass} value={form.expectedVisitors} onChange={(e) => setField('expectedVisitors', e.target.value)} maxLength={100} placeholder="Contoh: 50 orang per sesi" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className={labelClass} htmlFor="tp-desc">
                      Ringkasan konsep &amp; tujuan acara <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <Textarea
                      id="tp-desc"
                      rows={4}
                      className={`${inputClass} inline-block field-sizing-fixed`}
                      value={form.eventDescription}
                      onChange={(e) => setField('eventDescription', e.target.value)}
                      maxLength={4000}
                      placeholder="Jelaskan konsep acara, target pengunjung, dan dukungan yang diharapkan dari mall..."
                      aria-invalid={Boolean(fieldErrors.eventDescription)}
                      aria-describedby={fieldErrors.eventDescription ? 'tp-desc-err' : 'tp-desc-hint'}
                    />
                    {fieldErrors.eventDescription
                      ? <p id="tp-desc-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.eventDescription}</p>
                      : <p id="tp-desc-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Minimal 30 karakter.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-start">
                      Rencana tanggal pelaksanaan <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <Input
                      id="tp-start"
                      type="date"
                      className={inputClass}
                      value={form.proposedStart}
                      min={getTodayIsoWib()}
                      onChange={(e) => setField('proposedStart', e.target.value)}
                      aria-invalid={Boolean(fieldErrors.proposedStart)}
                      aria-describedby={fieldErrors.proposedStart ? 'tp-start-err' : 'tp-start-hint'}
                    />
                    {fieldErrors.proposedStart
                      ? <p id="tp-start-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.proposedStart}</p>
                      : <p id="tp-start-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Disarankan mengajukan minimal {MIN_RECOMMENDED_DAYS} hari sebelum tanggal rencana.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-end">Tanggal selesai</Label>
                    <Input
                      id="tp-end"
                      type="date"
                      className={inputClass}
                      value={form.proposedEnd}
                      min={form.proposedStart || getTodayIsoWib()}
                      onChange={(e) => setField('proposedEnd', e.target.value)}
                      aria-describedby={fieldErrors.proposedEnd ? 'tp-end-err' : 'tp-end-hint'}
                    />
                    {fieldErrors.proposedEnd
                      ? <p id="tp-end-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.proposedEnd}</p>
                      : <p id="tp-end-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Kosongkan bila kegiatan hanya sehari.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-area">Preferensi area mall <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span></Label>
                    {areaOptions.length > 0 ? (
                      <NativeSelect
                        id="tp-area"
                        className={nativeSelectClass}
                        value={form.preferredArea}
                        onChange={(e) => setField('preferredArea', e.target.value)}
                        aria-invalid={Boolean(fieldErrors.preferredArea)}
                        aria-describedby={fieldErrors.preferredArea ? 'tp-area-err' : 'tp-area-hint'}
                      >
                        <option value="">Pilih area yang diminati</option>
                        {areaOptions.map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <Input
                        id="tp-area"
                        className={inputClass}
                        value={form.preferredArea}
                        onChange={(e) => setField('preferredArea', e.target.value)}
                        maxLength={200}
                        placeholder="Contoh: Main Atrium"
                        aria-invalid={Boolean(fieldErrors.preferredArea)}
                        aria-describedby={fieldErrors.preferredArea ? 'tp-area-err' : 'tp-area-hint'}
                      />
                    )}
                    {fieldErrors.preferredArea
                      ? <p id="tp-area-err" className="mt-1 text-xs text-rose-700 dark:text-rose-400">{fieldErrors.preferredArea}</p>
                      : <p id="tp-area-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Pilihan area menyesuaikan ketersediaan jadwal dan ketentuan operasional mall.</p>}
                  </div>
                  <div>
                    <Label className={labelClass} htmlFor="tp-needs">Kebutuhan fasilitas</Label>
                    <Input id="tp-needs" className={inputClass} value={form.needs} onChange={(e) => setField('needs', e.target.value)} maxLength={2000} placeholder="Contoh: meja, kursi, listrik, sound" />
                  </div>
                </div>
              </fieldset>

              <div className="sm:col-span-2">
                <Label className={labelClass} htmlFor="tp-file">Lampiran Proposal Event (PDF, Word, atau gambar, maks. 20 MB)</Label>
                <input id="tp-file" type="file" accept={ATTACHMENT_ACCEPT} className="sr-only" tabIndex={-1} onChange={handleFileChange} />
                {file ? (
                  <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-4 py-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-[var(--brand-tosca)]" aria-hidden="true" />
                      <span className="truncate text-sm">{file.name}</span>
                      <span className="shrink-0 text-xs text-[var(--wf-ink-muted)]">{(file.size / (1024 * 1024)).toFixed(1)} MB</span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setFile(null)}
                      className={`${focusRing} h-auto min-h-11 min-w-11 shrink-0 rounded-full! p-1.5! text-[var(--wf-ink-muted)] transition hover:bg-transparent hover:text-[var(--wf-ink)]! dark:hover:bg-transparent active:translate-y-0!`}
                      aria-label="Hapus lampiran"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => document.getElementById('tp-file')?.click()}
                    className={`${focusRing} flex h-auto w-full items-center justify-start gap-2 whitespace-normal! rounded-[var(--radius-control)]! border border-dashed border-[var(--wf-rule-control)]! bg-[var(--wf-board-2)] px-4 py-3 text-sm text-[var(--wf-ink-muted)] transition hover:border-[var(--brand-tosca)]! hover:bg-transparent hover:text-[var(--wf-ink)]! focus-visible:border-[var(--wf-rule-control)]! dark:hover:bg-transparent active:translate-y-0!`}
                  >
                    <Paperclip className="size-4" aria-hidden="true" />
                    Pilih berkas proposal (PDF, Word, PNG, atau JPEG, maksimal 20MB)
                  </Button>
                )}
                <p className="mt-1 text-xs text-[var(--wf-ink-muted)]">Sangat disarankan melampirkan deck atau proposal agar proses kurasi lebih cepat.</p>
              </div>

              {error && (
                <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-400">{error}</p>
              )}

              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  variant="ghost"
                  disabled={submitting}
                  className={`${focusRing} inline-flex h-auto items-center gap-2 whitespace-normal! rounded-full! bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold! text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! active:translate-y-0! disabled:opacity-60`}
                >
                  {submitting ? <Send className="size-4" aria-hidden="true" /> : <Handshake className="size-4" aria-hidden="true" />}
                  {submitting ? 'Mengirim proposal...' : 'Kirim proposal kolaborasi'}
                </Button>
                <p className="mt-2 text-xs text-[var(--wf-ink-muted)]">
                  Data kontak hanya dipakai tim Metropolitan Mall Bekasi untuk menindaklanjuti pengajuan ini.
                </p>
              </div>
            </form>
          )}
        </section>
      </main>

      <footer className="border-t border-[var(--wf-rule)] py-8 text-center text-xs text-[var(--wf-ink-muted)]">
        &copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life
      </footer>
    </div>
  );
}
