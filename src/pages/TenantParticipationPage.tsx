import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  TenantParticipationEligibleEvent,
  TenantParticipationInput,
  TenantParticipationOptionGroup,
  TenantParticipationOptionPublic,
} from '../types';
import {
  fetchEventAreas,
  fetchTenantParticipationEvents,
  fetchTenantParticipationOptions,
  submitTenantParticipation,
  TENANT_PARTICIPATION_FALLBACK_OPTIONS,
} from '../utils/domainApi';
import type { TenantDropdownOption } from '../utils/domainApi';
import { validateEmail, validatePhone } from '../utils/validation';
import { usePageMeta } from '../utils/pageMeta';
import { ApiError } from '../lib/rest';
import { isPastParticipationCutoff } from '../utils/eventDateTime';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/shadcn/tabs';
import { EMPTY_FORM, resolveBoothArea } from './TenantParticipationShared';
import { TenantParticipationFormCard } from './TenantParticipationForm';
import { TenantParticipationStatusCard, userFacingError } from './TenantParticipationStatus';

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

export function TenantParticipationPage({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Partisipasi tenant - Metropolitan Mall Bekasi',
    description: 'Ikut meriahkan event lewat Open Booth & Voucher Tenant Metropolitan Mall Bekasi. Daftar partisipasi atau cek status dengan kode TPR.',
  });

  const [searchParams] = useSearchParams();
  const preselectedEventId = (searchParams.get('event') || '').trim();
  const [tab, setTab] = useState<'daftar' | 'status'>('daftar');

  const [form, setForm] = useState<TenantParticipationInput>({ ...EMPTY_FORM });
  const [events, setEvents] = useState<TenantParticipationEligibleEvent[]>([]);
  const [eventsFailed, setEventsFailed] = useState(false);
  /** Naik tiap kali "Coba lagi" ditekan supaya efek fetch event di bawah jalan lagi. */
  const [eventsRetry, setEventsRetry] = useState(0);
  const [areaOptions, setAreaOptions] = useState<string[]>([]);
  // Opsi form (skema/ukuran booth, jenis/format voucher) dikelola admin.
  // Fallback bawaan dipakai sampai daftar dari server tiba (atau bila gagal).
  const [options, setOptions] = useState<TenantParticipationOptionPublic[]>(TENANT_PARTICIPATION_FALLBACK_OPTIONS);
  const [selectedTenant, setSelectedTenant] = useState<TenantDropdownOption | null>(null);
  const [manualEntry, setManualEntry] = useState(false);
  const [autoFilled, setAutoFilled] = useState({ unitNumber: false, tenantCategory: false, boothArea: false });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  /** Kode pengajuan hasil submit — ditampilkan sekali; null = form masih tampil. */
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const successRef = useRef<HTMLDivElement | null>(null);

  useUnsavedChangesGuard(
    !submittedCode && Boolean(
      form.tenantName.trim() || form.contactName.trim() || form.phone.trim() ||
      form.email.trim() || form.eventId || form.boothProducts.trim() || form.voucherTerms.trim(),
    ),
  );

  useEffect(() => {
    if (submittedCode) successRef.current?.focus();
  }, [submittedCode]);

  // Daftar event eligible (published + belum mulai). Gagal memuat = form tidak
  // bisa dikirim (event wajib), jadi keadaan itu ditampilkan jelas — bukan
  // dropdown kosong tanpa alasan.
  useEffect(() => {
    let cancelled = false;
    fetchTenantParticipationEvents()
      .then((rows) => {
        if (cancelled) return;
        setEvents(rows);
        setEventsFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setEvents([]);
        setEventsFailed(true);
      });
    return () => { cancelled = true; };
  }, [eventsRetry]);

  // Daftar area kanonis untuk pilihan lokasi booth; gagal = input teks bebas.
  useEffect(() => {
    let cancelled = false;
    fetchEventAreas()
      .then((areas) => { if (!cancelled) setAreaOptions(areas.map((area) => area.name).filter(Boolean)); })
      .catch(() => { if (!cancelled) setAreaOptions([]); });
    return () => { cancelled = true; };
  }, []);

  // Opsi form aktif dari server (dikelola admin). fetchTenantParticipationOptions
  // sudah fallback ke opsi bawaan saat gagal — tidak perlu state error di sini.
  useEffect(() => {
    let cancelled = false;
    fetchTenantParticipationOptions()
      .then((rows) => { if (!cancelled && rows.length > 0) setOptions(rows); })
      .catch(() => { /* fallback bawaan sudah dipakai */ });
    return () => { cancelled = true; };
  }, []);

  // Pilihan terkini per grup, terurut. Nilai form yang tidak ada di daftar
  // (opsi dimatikan admin di sela pengisian) tetap tampil sebagai opsi tambahan
  // agar textarea/select tidak "kehilangan" nilai yang sudah dipilih tenant.
  const optionsFor = (group: TenantParticipationOptionGroup): TenantParticipationOptionPublic[] => {
    const active = options
      .filter((option) => option.group === group)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
    const current = form[group === 'booth_scheme' ? 'boothScheme' : group === 'booth_size' ? 'boothSize' : group === 'voucher_type' ? 'voucherType' : 'voucherFormat'];
    if (typeof current === 'string' && current !== '' && !active.some((option) => option.value === current)) {
      return [...active, { group, value: current, label: `${current} (tidak tersedia lagi)`, sortOrder: 0 }];
    }
    return active;
  };

  // Event dari CTA halaman detail (`?event=`) dipilih otomatis bila masih eligible.
  useEffect(() => {
    if (!preselectedEventId || events.length === 0) return;
    const match = events.find((ev) => ev.id === preselectedEventId);
    if (!match) return;
    setForm((prev) => {
      if (prev.eventId) return prev;
      return {
        ...prev,
        eventId: match.id,
        boothStart: prev.boothStart || match.dateStr,
        boothEnd: prev.boothEnd || (match.dateEnd || match.dateStr),
        // Sama seperti handleEventSelect: area dari lokasi event, tanpa menimpa
        // nilai manual (di jalur preselect form baru → boothArea pasti kosong).
        boothArea: match.lokasi.trim() && !prev.boothArea ? resolveBoothArea(match.lokasi, areaOptions) : prev.boothArea,
      };
    });
    if (match.lokasi.trim()) {
      setAutoFilled((prev) => ({ ...prev, boothArea: true }));
    }
  }, [preselectedEventId, events, areaOptions]);

  const selectedEvent = useMemo(
    () => events.find((ev) => ev.id === form.eventId) ?? null,
    [events, form.eventId],
  );

  const setField = <K extends keyof TenantParticipationInput>(key: K, value: TenantParticipationInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'unitNumber') {
      setAutoFilled((prev) => (prev.unitNumber ? { ...prev, unitNumber: false } : prev));
    } else if (key === 'tenantCategory') {
      setAutoFilled((prev) => (prev.tenantCategory ? { ...prev, tenantCategory: false } : prev));
    } else if (key === 'boothArea') {
      setAutoFilled((prev) => (prev.boothArea ? { ...prev, boothArea: false } : prev));
    }
    setError('');
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  /** Pilih event → periode booth mengikuti rentang tanggal event (bisa disunting). */
  const handleEventSelect = (eventId: string) => {
    const match = events.find((ev) => ev.id === eventId) ?? null;
    setForm((prev) => ({
      ...prev,
      eventId,
      boothStart: match ? match.dateStr : prev.boothStart,
      boothEnd: match ? (match.dateEnd || match.dateStr) : prev.boothEnd,
      // Auto-isi area dari lokasi event — hanya bila kosong atau masih nilai
      // auto-isi event sebelumnya; nilai ketikan manual tidak pernah ditimpa.
      boothArea: match && match.lokasi.trim() && (!prev.boothArea || autoFilled.boothArea)
        ? resolveBoothArea(match.lokasi, areaOptions)
        : prev.boothArea,
    }));
    if (match && match.lokasi.trim()) {
      setAutoFilled((prev) => ({ ...prev, boothArea: true }));
    }
    setError('');
    setFieldErrors((prev) => {
      if (!prev.eventId) return prev;
      const next = { ...prev };
      delete next.eventId;
      return next;
    });
  };

  const handleTenantSelect = (tenant: TenantDropdownOption | null) => {
    setSelectedTenant(tenant);
    setForm((prev) => {
      if (!tenant) {
        return {
          ...prev,
          tenantId: '',
          unitNumber: autoFilled.unitNumber ? '' : prev.unitNumber,
          tenantCategory: autoFilled.tenantCategory ? '' : prev.tenantCategory,
          tenantLogo: '',
        };
      }
      return {
        ...prev,
        tenantId: tenant.id,
        tenantName: tenant.name,
        unitNumber: tenant.lot,
        tenantCategory: tenant.category,
        tenantLogo: tenant.logo || '',
      };
    });
    setAutoFilled((prev) => (tenant
      ? { ...prev, unitNumber: Boolean(tenant.lot), tenantCategory: Boolean(tenant.category) }
      : { ...prev, unitNumber: false, tenantCategory: false }));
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
      unitNumber: autoFilled.unitNumber ? '' : prev.unitNumber,
      tenantCategory: autoFilled.tenantCategory ? '' : prev.tenantCategory,
      tenantLogo: '',
    }));
    setAutoFilled((prev) => ({ ...prev, unitNumber: false, tenantCategory: false }));
    setError('');
    setFieldErrors((prev) => {
      if (!prev.tenantName) return prev;
      const next = { ...prev };
      delete next.tenantName;
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const includeBooth = form.kind !== 'voucher';
    const includeVoucher = form.kind !== 'booth';
    const errors: Record<string, string> = {};

    if (!form.eventId) errors.eventId = 'Pilih salah satu event terjadwal yang ingin Anda ikuti.';
    else if (selectedEvent && isPastParticipationCutoff(selectedEvent.dateStr)) {
      errors.eventId = 'Maaf, pendaftaran partisipasi untuk event ini sudah ditutup (batas akhir H-1 WIB). Silakan pilih event lainnya yang masih terbuka.';
    }
    if (!manualEntry && !selectedTenant) errors.tenantName = 'Pilih nama gerai Anda dari daftar, atau gunakan opsi pengisian manual.';
    else if (form.tenantName.trim().length < 2) errors.tenantName = 'Nama tenant minimal 2 karakter.';
    if (form.contactName.trim().length < 3) errors.contactName = 'Nama PIC minimal 3 karakter.';
    const phoneCheck = validatePhone(form.phone);
    if (!phoneCheck.valid) errors.phone = phoneCheck.error || 'Nomor WhatsApp tidak valid.';
    if (form.email.trim()) {
      const emailCheck = validateEmail(form.email);
      if (!emailCheck.valid) errors.email = emailCheck.error || 'Email belum sesuai format. Contoh yang benar: nama@email.com';
    }
    if (includeBooth) {
      if (!form.boothArea.trim()) errors.boothArea = 'Area booth wajib diisi.';
      if (!form.boothStart) errors.boothStart = 'Tanggal mulai booth wajib diisi.';
      if (form.boothEnd && form.boothStart && form.boothEnd < form.boothStart) {
        errors.boothEnd = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
      }
      if (!form.boothProducts.trim()) errors.boothProducts = 'Produk atau jasa yang dijual wajib diisi.';
    }
    if (includeVoucher && !form.voucherTerms.trim()) {
      errors.voucherTerms = 'Ketentuan voucher wajib diisi.';
    }
    if (form.voucherQuota !== '' && includeVoucher) {
      if (!Number.isInteger(form.voucherQuota) || form.voucherQuota < 0) errors.voucherQuota = 'Kuota harus bilangan bulat 0 atau lebih.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Periksa kolom yang ditandai, lalu kirim ulang.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const code = await submitTenantParticipation(form);
      setSubmittedCode(code);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === '429') {
        setError('Terlalu banyak pengajuan dari jaringan ini. Tunggu sebentar, lalu kirim ulang.');
      } else if (code === '400' || code === '422') {
        setError(userFacingError(err, 'Ada data yang belum sesuai. Periksa kembali lalu kirim ulang.'));
      } else {
        setError(userFacingError(err, 'Gagal mengirim pengajuan. Coba lagi.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = async () => {
    if (!submittedCode) return;
    try {
      await navigator.clipboard.writeText(submittedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard bisa ditolak browser — kode tetap terbaca di layar */ }
  };

  const resetSubmission = () => {
    setSubmittedCode(null);
    setForm({ ...EMPTY_FORM });
    setSelectedTenant(null);
    setManualEntry(false);
    setAutoFilled({ unitNumber: false, tenantCategory: false, boothArea: false });
    setCopied(false);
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
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]">Khusus tenant Metmal Bekasi</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Ikut meriahkan event lewat Open Booth &amp; Voucher Tenant
          </h1>
          <p className="mt-3 text-sm leading-7 ui-text-secondary">
            Ajak lebih banyak pengunjung mampir ke gerai Anda. Daftarkan booth atau voucher promo gerai Anda pada event terjadwal di Metropolitan Mall Bekasi.
          </p>
        </RevealSection>

        <RevealSection aria-labelledby="alur-title" className="mt-8 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 sm:p-6">
          <h2 id="alur-title" className="font-display text-lg font-bold">Alur pengajuan</h2>
          <ol className="mt-3 space-y-3 text-sm ui-text-secondary">
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">1</span>
              <span>Pilih event yang belum berjalan, lalu isi data booth atau voucher. Pendaftaran ditutup otomatis pada H-1 pukul 23.59 WIB sebelum hari H event.</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">2</span>
              <span>Tim Marcomm meninjau kelayakan. Simpan <strong>kode TPR</strong> yang muncul setelah kirim untuk memantau status.</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 font-semibold tabular-nums">3</span>
              <span>Bila disetujui, booth dan voucher Anda tampil di halaman event dan tim menghubungi PIC lewat nomor yang dicantumkan.</span>
            </li>
          </ol>
        </RevealSection>

        {/* Kartu form dan kartu cek status sengaja TANPA wrapper reveal — konvensi
            repo, subtree interaktif tidak boleh di dalam RevealSection (gejala
            fokus hilang saat tween; lihat TenantCollaborationPage). */}
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value === 'status' ? 'status' : 'daftar')}
          className="mt-8"
        >
          <TabsList className="grid w-full grid-cols-2 bg-[var(--wf-board-2)]! sm:w-auto sm:grid-cols-2">
            <TabsTrigger value="daftar" className="text-[var(--wf-ink)]! data-[state=active]:bg-[var(--wf-board)]! data-[state=active]:font-bold! data-[state=active]:text-[var(--wf-ink)]!">
              Daftar Partisipasi
            </TabsTrigger>
            <TabsTrigger value="status" className="text-[var(--wf-ink)]! data-[state=active]:bg-[var(--wf-board)]! data-[state=active]:font-bold! data-[state=active]:text-[var(--wf-ink)]!">
              Cek Status (TPR)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="daftar">
            <TenantParticipationFormCard
              form={form}
              setField={setField}
              events={events}
              eventsFailed={eventsFailed}
              areaOptions={areaOptions}
              optionsFor={optionsFor}
              selectedEvent={selectedEvent}
              selectedTenant={selectedTenant}
              manualEntry={manualEntry}
              autoFilled={autoFilled}
              fieldErrors={fieldErrors}
              error={error}
              submitting={submitting}
              submittedCode={submittedCode}
              copied={copied}
              successRef={successRef}
              onEventSelect={handleEventSelect}
              onTenantSelect={handleTenantSelect}
              onSwitchEntryMode={switchEntryMode}
              onSubmit={handleSubmit}
              onCopyCode={handleCopyCode}
              onReset={resetSubmission}
              onRetryEvents={() => setEventsRetry((count) => count + 1)}
              onCheckStatus={() => setTab('status')}
            />
          </TabsContent>

          <TabsContent value="status">
            <TenantParticipationStatusCard options={options} />
          </TabsContent>
        </Tabs>
      </main>

      <footer className="border-t border-[var(--wf-rule)] py-8 text-center text-xs text-[var(--wf-ink-muted)]">
        &copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life
      </footer>
    </div>
  );
}
