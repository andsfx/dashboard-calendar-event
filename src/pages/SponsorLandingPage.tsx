import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, FileText, Handshake, MapPin, MessageCircle, RefreshCw } from 'lucide-react';
import type { EventProposalEvent } from '../types';
import { fetchSponsorEventsWithProposals, submitSponsorLead } from '../utils/domainApi';
import { ApiError } from '../lib/rest';
import { validateEmail, validatePhone } from '../utils/validation';
import { MARCOMM_WHATSAPP } from '../constants/sop';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { PublicSiteHeader } from '../components/nav/PublicSiteHeader';
import { RevealSection } from '../components/community/CommunityRevealPrimitives';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { Label } from '../components/shadcn/label';
import { NativeSelect } from '../components/shadcn/native-select';
import { Textarea } from '../components/shadcn/textarea';
import { usePageMeta } from '../utils/pageMeta';

function formatEventDate(value?: string): string {
  if (!value) return '';
  return new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface Props {
  isDark: boolean;
  onToggleDark: () => void;
}

interface LeadForm {
  eventId: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  message: string;
}

const INITIAL_FORM: LeadForm = { eventId: '', companyName: '', contactName: '', phone: '', email: '', message: '' };

const inputClass =
  'w-full rounded-2xl border border-[var(--wf-rule-control)]! bg-[var(--wf-board-2)]! px-4 py-3 text-sm text-[var(--wf-ink)] outline-none transition h-auto field-sizing-fixed! focus-visible:ring-2! focus-visible:ring-[var(--brand-tosca)]! dark:placeholder:text-[var(--wf-ink-muted)]';

const labelClass = 'mb-1.5 block! text-xs font-semibold leading-normal text-[var(--wf-ink-muted)]';

export function SponsorLandingPage({ isDark, onToggleDark }: Props) {
  usePageMeta({
    title: 'Peluang sponsorship - Metropolitan Mall Bekasi',
    description: 'Dukung event pilihan di Metropolitan Mall Bekasi. Kirim minat sponsorship brand Anda dan tim Marcomm akan menindaklanjuti paketnya.',
  });

  const [items, setItems] = useState<EventProposalEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [form, setForm] = useState<LeadForm>({ ...INITIAL_FORM });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitErrorKind, setSubmitErrorKind] = useState<'network' | 'rate' | 'invalid' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const eventsWithProposals = useMemo(() => items.filter(i => i.proposal.fileUrl), [items]);
  const selectedEvent = eventsWithProposals.find(({ event }) => event.id === form.eventId)?.event ?? null;
  useUnsavedChangesGuard(
    !submitted && Boolean(
      form.eventId || form.companyName.trim() || form.contactName.trim() ||
      form.phone.trim() || form.email.trim() || form.message.trim(),
    ),
  );

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setFetchError(false);
    fetchSponsorEventsWithProposals()
      .then((data) => { if (!cancelled) setItems(data); })
      .catch(() => {
        if (!cancelled) { setItems([]); setFetchError(true); }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [retryCount]);

  const setField = (key: keyof LeadForm, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setSubmitError('');
    setSubmitErrorKind(null);
    setFieldErrors(prev => {
      if (!prev[key]) return prev;
      const updated = { ...prev };
      delete updated[key];
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!form.eventId) errors.eventId = 'Pilih salah satu event yang ingin Anda dukung terlebih dahulu.';
    if (form.companyName.trim().length < 2) errors.companyName = 'Nama brand atau perusahaan wajib diisi (minimal 2 karakter).';
    else if (form.companyName.trim().length > 200) errors.companyName = 'Nama brand terlalu panjang, maksimal 200 karakter.';
    if (form.contactName.trim().length < 3) errors.contactName = 'Nama lengkap PIC wajib diisi (minimal 3 karakter).';
    if (!form.phone.trim()) errors.phone = 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).';
    else {
      const phoneResult = validatePhone(form.phone);
      if (!phoneResult.valid) errors.phone = 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).';
    }
    if (!form.email.trim()) errors.email = 'Masukkan alamat email yang valid agar kami bisa mengirimkan penawaran.';
    else if (!validateEmail(form.email).valid) errors.email = 'Masukkan alamat email yang valid agar kami bisa mengirimkan penawaran.';
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitSponsorLead({
        eventId: form.eventId,
        companyName: form.companyName.trim(),
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        message: form.message.trim() || undefined,
      });
      setSubmitted(true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === '429') {
        setSubmitErrorKind('rate');
      } else if (code === '400' || code === '422') {
        setSubmitErrorKind('invalid');
        setSubmitError(err instanceof ApiError ? err.message : '');
      } else {
        setSubmitErrorKind('network');
        setSubmitError(err instanceof ApiError ? err.message : '');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ui-dashboard-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)] transition-colors duration-300">
      {/* Header */}
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-[var(--wf-accent)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--wf-accent-ink)]"
      >
        Langsung ke konten
      </a>

      <PublicSiteHeader isDark={isDark} onToggleDark={onToggleDark} />

      <main id="konten-utama" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 outline-none">
        {/* Hero */}
        <RevealSection as="div" className="mb-10 max-w-3xl" refreshKey={eventsWithProposals.length}>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]">Peluang sponsorship</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Dukung event pilihan di Metropolitan Mall Bekasi</h1>
          <p className="mt-3 text-base leading-7 text-[var(--wf-ink-muted)]">
            Ekspos brand Anda di hadapan ribuan pengunjung mall. Pilih event yang sesuai dengan target audiens Anda, lalu kirim minat sponsorship untuk kami tindak lanjuti.
          </p>
          <p className="mt-4 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board)] px-4 py-3 text-sm leading-6 text-[var(--wf-ink-muted)]">
            Mengirim formulir ini merupakan pernyataan minat awal, bukan komitmen transaksi langsung. Tim kami akan mengirimkan detail paket dan berdiskusi bersama Anda.
          </p>
        </RevealSection>

        {/* Loading skeleton */}
        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-[var(--wf-board)] shadow-sm ">
                <div className="p-5">
                  <div className="h-4 w-1/2 rounded bg-[var(--wf-rule)]" />
                  <div className="mt-2 h-3 w-3/4 rounded bg-[var(--wf-board-2)]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {!isLoading && fetchError && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <RefreshCw className="h-7 w-7 text-red-500 dark:text-red-400" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Gagal memuat data</p>
            <Button
              variant="ghost"
              onClick={() => setRetryCount(c => c + 1)}
              className="mt-6 h-auto items-center gap-2 rounded-full bg-[var(--wf-accent)]! px-5 py-2.5 text-sm font-medium text-[var(--wf-accent-ink)] shadow-sm transition hover:bg-[var(--wf-accent)]! hover:text-[var(--wf-accent-ink)]! active:translate-y-0!"
            >
              <RefreshCw className="h-4 w-4" />
              Coba lagi
            </Button>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !fetchError && eventsWithProposals.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--wf-board-2)]">
              <Handshake className="h-7 w-7 text-[var(--wf-ink-muted)]" />
            </div>
            <p className="mt-4 text-lg font-semibold text-[var(--wf-ink-muted)]">Belum ada Proposal Event yang sedang dibuka</p>
            <p className="mt-1 max-w-md text-sm leading-6 text-[var(--wf-ink-muted)]">
              Ingin berdiskusi soal peluang sponsorship umum?{' '}
              <a
                href={MARCOMM_WHATSAPP.andy}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--wf-accent)] hover:underline"
              >
                Hubungi tim kami via WhatsApp
              </a>
              .
            </p>
          </div>
        )}

        {/* Event grid — kartu berisi <a> interaktif, jadi TIDAK dibungkus
            RevealSection (konvensi subtree interaktif). */}
        {!isLoading && !fetchError && eventsWithProposals.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {eventsWithProposals.map(({ event, proposal }) => (
              <div key={event.id} className="flex flex-col rounded-2xl bg-[var(--wf-board)] p-5 shadow-sm transition hover:shadow-lg ">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--wf-ink-muted)]">
                  <CalendarDays className="h-3.5 w-3.5 text-[var(--brand-tosca-dark)] dark:text-[var(--brand-tosca-soft)]" aria-hidden="true" />
                  {formatEventDate(event.dateStr)}
                </div>
                <h2 className="mt-2 text-lg font-bold leading-snug text-[var(--wf-ink)]">{event.acara}</h2>
                {event.lokasi && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--wf-ink-muted)]">
                    <MapPin className="h-3 w-3" aria-hidden="true" /> {event.lokasi}
                  </p>
                )}
                <div className="mt-auto pt-4">
                  <a
                    href={proposal.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--wf-ink-muted)] transition hover:bg-[var(--wf-board-2)]"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    Lihat proposal
                  </a>
                  <a
                    href="#sponsor-form"
                    onClick={() => setField('eventId', event.id)}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--wf-accent)] px-4 py-2.5 text-sm font-bold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]"
                  >
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    Saya tertarik mendukung event
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Form dan heading di luar RevealSection — konvensi repo: subtree
            interaktif tidak boleh di dalam wrapper reveal. */}
        {!isLoading && !fetchError && eventsWithProposals.length > 0 && (
        <div id="sponsor-form" className="mx-auto mt-14 max-w-2xl scroll-mt-24">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Kirim minat sponsorship Anda</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--wf-ink-muted)]">
              Isi formulir di bawah. Tim Marketing Communications Metropolitan Mall Bekasi akan menghubungi Anda untuk membahas detail paket dan manfaat kolaborasi.
            </p>
            {submitted ? (
              <div className="rounded-3xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-8">
                <span className="inline-flex items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--brand-tosca)_12%,white)] px-3 py-1 text-xs font-bold text-[var(--brand-tosca-dark)] dark:bg-[color-mix(in_srgb,var(--brand-tosca)_25%,black)] dark:text-[var(--brand-tosca-soft)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Minat Diterima
                </span>
                <h3 className="mt-4 text-2xl font-bold leading-tight text-[var(--wf-ink)]">Terima kasih! Minat sponsorship Anda sudah kami terima</h3>
                <p className="mt-3 text-sm leading-7 ui-text-secondary">
                  Tim Marketing Communications Metropolitan Mall Bekasi telah mencatat minat dukungan dari {form.companyName.trim() || 'brand Anda'}
                  {selectedEvent ? ` untuk ${selectedEvent.acara}` : ''}. Kami akan menghubungi {form.contactName.trim() || 'PIC Anda'} lewat WhatsApp atau email dalam 2 hari kerja untuk membahas detail paket dan manfaat kolaborasi.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <a
                    href={`${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(
                      `Halo tim Marcomm Metmal Bekasi, saya ${form.contactName.trim()} dari ${form.companyName.trim()} baru saja mengirim minat sponsorship${selectedEvent ? ` untuk event ${selectedEvent.acara}` : ''} lewat website. Mohon infonya untuk diskusi paket lebih lanjut.`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--wf-accent)] px-5 py-3 text-sm font-bold text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)] ui-focus-ring"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Hubungi tim via WhatsApp
                  </a>
                  <Link
                    to="/events"
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline"
                  >
                    Lihat event lainnya
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="rounded-3xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-6 sm:p-8">
                {submitErrorKind === 'network' && (
                  <div className="mb-4 rounded-xl border border-[var(--wf-error)] bg-[var(--wf-board-2)] px-4 py-3" role="alert">
                    <p className="text-sm font-bold text-[var(--wf-ink)]">Pengajuan belum berhasil terkirim</p>
                    <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">
                      {submitError || 'Koneksi ke server sedang terganggu. Isian formulir di halaman ini belum hilang, silakan coba kirim ulang beberapa saat lagi.'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3">
                      <a href={MARCOMM_WHATSAPP.andy} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--wf-accent)] hover:underline">
                        Hubungi tim via WhatsApp
                      </a>
                    </div>
                  </div>
                )}
                {submitErrorKind === 'rate' && (
                  <div className="mb-4 rounded-xl border border-[var(--wf-error)] bg-[var(--wf-board-2)] px-4 py-3" role="alert">
                    <p className="text-sm font-bold text-[var(--wf-ink)]">Terlalu banyak percobaan pengiriman</p>
                    <p className="mt-1 text-sm leading-6 text-[var(--wf-ink-muted)]">Mohon tunggu sekitar 1 menit sebelum mengirim pengajuan berikutnya.</p>
                  </div>
                )}
                {submitErrorKind === 'invalid' && submitError && (
                  <div className="mb-4 rounded-xl border border-[var(--wf-error)] bg-[var(--wf-board-2)] px-4 py-3 text-sm text-[var(--wf-ink)]" role="alert">
                    {submitError}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <Label htmlFor="sp-event" className={labelClass}>Pilih event yang diminati <span className="text-rose-600" aria-hidden="true">*</span> <span className="sr-only">(wajib diisi)</span></Label>
                    <NativeSelect
                      id="sp-event"
                      value={form.eventId}
                      onChange={e => setField('eventId', e.target.value)}
                      required
                      className="w-full [&>select]:h-auto [&>select]:rounded-2xl [&>select]:border-[var(--wf-rule-control)]! [&>select]:bg-[var(--wf-board-2)]! [&>select]:py-3 [&>select]:pl-4 [&>select]:focus-visible:ring-2! [&>select]:focus-visible:ring-[var(--brand-tosca)]!"
                      aria-invalid={!!fieldErrors.eventId}
                      aria-describedby={fieldErrors.eventId ? 'sp-event-err' : 'sp-event-hint'}
                    >
                      <option value="">Pilih event dengan Proposal Event</option>
                      {eventsWithProposals.map(({ event }) => (
                        <option key={event.id} value={event.id}>
                          {formatEventDate(event.dateStr)} · {event.acara}
                        </option>
                      ))}
                    </NativeSelect>
                    {fieldErrors.eventId ? (
                      <p id="sp-event-err" className="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">{fieldErrors.eventId}</p>
                    ) : (
                      <p id="sp-event-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">
                        Menampilkan daftar event terbuka yang sudah dilengkapi Proposal Event. Tombol unduh proposal ada di kartu event di atas.
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="sp-company" className={labelClass}>Nama brand / perusahaan <span className="text-rose-600" aria-hidden="true">*</span> <span className="sr-only">(wajib diisi)</span></Label>
                    <Input
                      id="sp-company"
                      value={form.companyName}
                      onChange={e => setField('companyName', e.target.value)}
                      placeholder="Contoh: PT Maju Bersama atau Kopi Kenangan"
                      required
                      className={inputClass}
                      aria-invalid={!!fieldErrors.companyName}
                      aria-describedby={fieldErrors.companyName ? 'sp-company-err' : 'sp-company-hint'}
                    />
                    {fieldErrors.companyName ? (
                      <p id="sp-company-err" className="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">{fieldErrors.companyName}</p>
                    ) : (
                      <p id="sp-company-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">Tulis nama brand, perusahaan, atau agensi yang Anda wakili.</p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="sp-pic" className={labelClass}>Nama lengkap PIC <span className="text-rose-600" aria-hidden="true">*</span> <span className="sr-only">(wajib diisi)</span></Label>
                      <Input
                        id="sp-pic"
                        value={form.contactName}
                        onChange={e => setField('contactName', e.target.value)}
                        placeholder="Contoh: Dimas Pratama"
                        required
                        className={inputClass}
                        aria-invalid={!!fieldErrors.contactName}
                        aria-describedby={fieldErrors.contactName ? 'sp-pic-err' : 'sp-pic-hint'}
                      />
                      {fieldErrors.contactName ? (
                        <p id="sp-pic-err" className="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">{fieldErrors.contactName}</p>
                      ) : (
                        <p id="sp-pic-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">Nama penanggung jawab yang akan berdiskusi dengan tim kami.</p>
                      )}
                    </div>
                    <div>
                      <Label htmlFor="sp-phone" className={labelClass}>Nomor WhatsApp aktif <span className="text-rose-600" aria-hidden="true">*</span> <span className="sr-only">(wajib diisi)</span></Label>
                      <Input
                        id="sp-phone"
                        value={form.phone}
                        onChange={e => setField('phone', e.target.value)}
                        placeholder="Contoh: 081234567890"
                        type="tel"
                        autoComplete="tel"
                        required
                        className={inputClass}
                        aria-invalid={!!fieldErrors.phone}
                        aria-describedby={fieldErrors.phone ? 'sp-phone-err' : 'sp-phone-hint'}
                      />
                      {fieldErrors.phone ? (
                        <p id="sp-phone-err" className="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">{fieldErrors.phone}</p>
                      ) : (
                        <p id="sp-phone-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">Tim kami akan menghubungi nomor ini untuk diskusi paket sponsorship.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="sp-email" className={labelClass}>Alamat email bisnis <span className="text-rose-600" aria-hidden="true">*</span> <span className="sr-only">(wajib diisi)</span></Label>
                    <Input
                      id="sp-email"
                      value={form.email}
                      onChange={e => setField('email', e.target.value)}
                      placeholder="Contoh: dimas@perusahaan.co.id"
                      type="email"
                      autoComplete="email"
                      required
                      className={inputClass}
                      aria-invalid={!!fieldErrors.email}
                      aria-describedby={fieldErrors.email ? 'sp-email-err' : 'sp-email-hint'}
                    />
                    {fieldErrors.email ? (
                      <p id="sp-email-err" className="mt-1 text-sm text-rose-600 dark:text-rose-400" role="alert">{fieldErrors.email}</p>
                    ) : (
                      <p id="sp-email-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">Digunakan untuk pengiriman deck penawaran atau proposal lanjutan.</p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="sp-message" className={labelClass}>Catatan atau pertanyaan tambahan</Label>
                    <Textarea
                      id="sp-message"
                      value={form.message}
                      onChange={e => setField('message', e.target.value)}
                      rows={4}
                      placeholder="Contoh: Kami tertarik aktivasi sampling produk dan logo di backdrop utama"
                      className={`${inputClass} resize-none`}
                      aria-describedby="sp-message-hint"
                    />
                    <p id="sp-message-hint" className="mt-1 text-xs leading-5 text-[var(--wf-ink-muted)]">Opsional. Ceritakan kebutuhan eksposur atau ide kolaborasi brand Anda.</p>
                  </div>

                  <Button
                    type="submit"
                    variant="ghost"
                    disabled={submitting}
                    className="h-auto w-full items-center justify-center gap-2 rounded-full bg-[var(--wf-accent)]! px-6 py-3 text-sm font-bold! text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! active:translate-y-0! disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Mengirim minat...
                      </>
                    ) : (
                      <>
                        <Handshake className="h-4 w-4" aria-hidden="true" />
                        Kirim minat sponsorship
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
        </div>
        )}
      </main>

      <footer className="border-t border-[var(--wf-rule)] py-8 text-center text-xs text-[var(--wf-ink-muted)]">
        &copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life
      </footer>
    </div>
  );
}
