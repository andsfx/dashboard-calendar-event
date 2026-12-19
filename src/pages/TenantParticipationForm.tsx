import { type FormEvent, type RefObject, useState } from 'react';
import {
  CalendarDays, Check, CheckCircle2, Copy, MapPin, Send, Store, Tag,
} from 'lucide-react';
import type {
  TenantParticipationEligibleEvent,
  TenantParticipationInput,
  TenantParticipationOptionGroup,
  TenantParticipationOptionPublic,
} from '../types';
import type { TenantDropdownOption } from '../utils/domainApi';
import { MARCOMM_WHATSAPP } from '../constants/sop';
import { TenantSearchSelect } from '../components/survey/TenantSurveyShared';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { Label } from '../components/shadcn/label';
import { NativeSelect } from '../components/shadcn/native-select';
import { Textarea } from '../components/shadcn/textarea';
import { Card } from '../components/shadcn/card';
import { ModalWrapper } from '../components/modals/ModalWrapper';
import VoucherTermsModal from '../components/modals/VoucherTermsModal';
import {
  KIND_OPTIONS, eventDateLabel, fieldErrorClass, focusRing, ghostLinkClass,
  inputClass, labelClass, nativeSelectClass, tenantFieldClass,
} from './TenantParticipationShared';

interface Props {
  form: TenantParticipationInput;
  setField: <K extends keyof TenantParticipationInput>(key: K, value: TenantParticipationInput[K]) => void;
  events: TenantParticipationEligibleEvent[];
  eventsFailed: boolean;
  areaOptions: string[];
  optionsFor: (group: TenantParticipationOptionGroup) => TenantParticipationOptionPublic[];
  selectedEvent: TenantParticipationEligibleEvent | null;
  selectedTenant: TenantDropdownOption | null;
  manualEntry: boolean;
  autoFilled: { unitNumber: boolean; tenantCategory: boolean; boothArea: boolean };
  fieldErrors: Record<string, string>;
  error: string;
  submitting: boolean;
  submittedCode: string | null;
  copied: boolean;
  successRef: RefObject<HTMLDivElement | null>;
  onEventSelect: (eventId: string) => void;
  onTenantSelect: (tenant: TenantDropdownOption | null) => void;
  onSwitchEntryMode: (manual: boolean) => void;
  onSubmit: (event: FormEvent) => void;
  onCopyCode: () => void;
  onReset: () => void;
  onRetryEvents: () => void;
  onCheckStatus: () => void;
}

export function TenantParticipationFormCard({
  form, setField, events, eventsFailed, areaOptions, optionsFor, selectedEvent,
  selectedTenant, manualEntry, autoFilled, fieldErrors, error, submitting, submittedCode,
  copied, successRef, onEventSelect, onTenantSelect, onSwitchEntryMode, onSubmit,
  onCopyCode, onReset, onRetryEvents, onCheckStatus,
}: Props) {
  // Modal S&K Voucher (A-008): dibuka dari tautan di bagian voucher.
  const [voucherTermsOpen, setVoucherTermsOpen] = useState(false);
  const includeBooth = form.kind !== 'voucher';
  const includeVoucher = form.kind !== 'booth';

  return (
    <section aria-labelledby="form-title" className="mt-6">
      <Card className="public-form-card gap-0 overflow-visible ring-0">
      <h2 id="form-title" className="font-display text-2xl font-bold">Formulir pengajuan</h2>
      {submittedCode ? (
        <div ref={successRef} tabIndex={-1} className="mt-4 rounded-[var(--radius-card)] border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 outline-none dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/70 px-2.5 py-1 text-xs font-bold dark:bg-emerald-900/60">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Partisipasi Tercatat
          </span>
          <h3 className="mt-3 text-lg font-bold leading-tight">Pengajuan partisipasi gerai Anda sudah diterima!</h3>
          <p className="mt-1 leading-6">
            Terima kasih{form.contactName ? `, ${form.contactName}` : ''} dari {form.tenantName || 'gerai Anda'}.
            {selectedEvent ? ` Pengajuan partisipasi untuk event ${selectedEvent.acara}` : ' Pengajuan partisipasi Anda'} sedang ditinjau oleh tim kami.
          </p>
          <div className="mt-3 rounded-[var(--radius-control)] border border-emerald-300 bg-white/80 p-3 dark:border-emerald-800 dark:bg-emerald-950/60">
            <p className="text-xs font-semibold uppercase tracking-wide">Kode Partisipasi Anda (Wajib Disimpan)</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-[var(--radius-control)] border border-emerald-300 bg-white px-4 py-2 font-mono text-base font-bold tracking-wider text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100">
                {submittedCode}
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={onCopyCode}
                className={`${focusRing} inline-flex h-auto min-h-11 items-center gap-2 rounded-full! border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100! hover:text-emerald-800! focus-visible:border-emerald-300! dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100 dark:hover:bg-emerald-900/60! dark:hover:text-emerald-100! dark:focus-visible:border-emerald-700! active:translate-y-0!`}
              >
                {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                {copied ? 'Kode tersalin!' : 'Salin kode'}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-5 text-emerald-800 dark:text-emerald-300">
              Simpan atau screenshot kode ini sekarang. Anda akan membutuhkannya bersama nomor WhatsApp untuk mengecek status persetujuan.
            </p>
          </div>
          <p className="mt-3 text-xs leading-5 text-emerald-800 dark:text-emerald-300">
            Setelah disetujui, nama gerai dan penawaran promo Anda akan tampil di halaman detail event publik (tanpa menampilkan nomor HP/data pribadi PIC).
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={onCheckStatus}
              className={`${focusRing} inline-flex h-auto min-h-11 items-center whitespace-normal! rounded-full! bg-emerald-700 px-4 py-2 text-xs font-bold! text-white transition hover:bg-emerald-800! hover:text-white! active:translate-y-0!`}
            >
              Cek status partisipasi
            </Button>
            <a
              href={`${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(
                `Halo tim Marcomm Metmal Bekasi, saya ${form.contactName} dari ${form.tenantName} baru saja mendaftar partisipasi tenant dengan kode ${submittedCode}. Mohon info proses review-nya ya.`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline dark:text-emerald-200"
            >
              Konfirmasi via WhatsApp
            </a>
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={onReset}
            className={`${focusRing} mt-3 inline-flex h-auto min-h-11 items-center whitespace-normal! text-xs font-semibold text-emerald-800 underline-offset-2 hover:bg-transparent hover:text-emerald-800! hover:underline dark:text-emerald-200 dark:hover:bg-transparent dark:hover:text-emerald-200! active:translate-y-0!`}
          >
            Ajukan partisipasi lagi
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 grid min-w-0 gap-6 sm:grid-cols-2" noValidate aria-busy={submitting}>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">Event tujuan</legend>
            {eventsFailed ? (
              <div role="alert" className="rounded-[var(--radius-control)] border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                <p>Gagal memuat daftar event. Periksa koneksi, lalu coba lagi.</p>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onRetryEvents}
                  className={`${focusRing} mt-2 inline-flex h-auto min-h-11 items-center whitespace-normal! text-xs font-semibold text-rose-800 underline-offset-2 hover:bg-transparent hover:text-rose-800! hover:underline dark:text-rose-200 dark:hover:bg-transparent dark:hover:text-rose-200! active:translate-y-0!`}
                >
                  Coba lagi
                </Button>
              </div>
            ) : events.length === 0 ? (
              <p className="rounded-[var(--radius-control)] border border-[var(--wf-rule-strong)] bg-[var(--wf-board-2)] px-4 py-3 text-sm ui-text-secondary">
                Belum ada event yang bisa diajukan saat ini. Pengajuan dibuka untuk event yang belum berjalan
                dan ditutup paling lambat sehari sebelum event mulai.
              </p>
            ) : (
              <>
                <Label className={labelClass} htmlFor="tp-event">
                  Pilih event terjadwal <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                </Label>
                <NativeSelect
                  id="tp-event"
                  className={nativeSelectClass}
                  value={form.eventId}
                  onChange={(e) => onEventSelect(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.eventId)}
                  aria-describedby={fieldErrors.eventId ? 'tp-event-err' : 'tp-event-hint'}
                >
                  <option value="">Pilih event yang ingin diikuti</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.acara} ({eventDateLabel(ev)})
                    </option>
                  ))}
                </NativeSelect>
                {fieldErrors.eventId
                  ? <p id="tp-event-err" className={fieldErrorClass}>{fieldErrors.eventId}</p>
                  : <p id="tp-event-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Pendaftaran partisipasi ditutup otomatis pada H-1 pukul 23.59 WIB sebelum hari H event.</p>}
                {selectedEvent && (
                  <div className="mt-2 rounded-[var(--radius-control)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-3 py-2">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--wf-ink-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        {eventDateLabel(selectedEvent)}
                      </span>
                      {selectedEvent.lokasi && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          {selectedEvent.lokasi}
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </>
            )}
          </fieldset>

          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">
              Jenis partisipasi <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {KIND_OPTIONS.map((option) => {
                const selected = form.kind === option.value;
                return (
                  <Label
                    key={option.value}
                    className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border px-4 py-3 leading-normal select-text! transition-colors focus-within:ring-2 focus-within:ring-[var(--brand-tosca)] ${
                      selected
                        ? 'border-[var(--wf-accent)] bg-[var(--wf-accent-soft)]'
                        : 'border-[var(--wf-rule-control)] bg-[var(--wf-board)] hover:border-[var(--wf-rule-control)]'
                    }`}
                  >
                    <Input
                      type="radio"
                      name="kind"
                      value={option.value}
                      checked={selected}
                      onChange={() => setField('kind', option.value)}
                      className="mt-0.5 h-4! w-4! shrink-0 border-0! p-0! accent-[var(--brand-tosca-600)] focus-visible:ring-0! dark:bg-transparent"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--wf-ink)]">{option.label}</span>
                      <span className="mt-0.5 block text-xs text-[var(--wf-ink-muted)]">{option.hint}</span>
                    </span>
                  </Label>
                );
              })}
            </div>
          </fieldset>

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
                    onTenantSelect={onTenantSelect}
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
                    onClick={() => onSwitchEntryMode(true)}
                    className={ghostLinkClass}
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
                  {fieldErrors.tenantName && <p id="tp-tenant-err" className={fieldErrorClass}>{fieldErrors.tenantName}</p>}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onSwitchEntryMode(false)}
                    className={ghostLinkClass}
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
                  Nama PIC gerai <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                </Label>
                <Input
                  id="tp-contact"
                  className={inputClass}
                  value={form.contactName}
                  onChange={(e) => setField('contactName', e.target.value)}
                  placeholder="Contoh: Rina Wijaya"
                  maxLength={100}
                  aria-invalid={Boolean(fieldErrors.contactName)}
                  aria-describedby={fieldErrors.contactName ? 'tp-contact-err' : 'tp-contact-hint'}
                />
                {fieldErrors.contactName
                  ? <p id="tp-contact-err" className={fieldErrorClass}>{fieldErrors.contactName}</p>
                  : <p id="tp-contact-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Penanggung jawab gerai untuk koordinasi teknis booth atau penukaran voucher.</p>}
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
                  ? <p id="tp-phone-err" className={fieldErrorClass}>{fieldErrors.phone}</p>
                  : <p id="tp-phone-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Nomor ini juga digunakan untuk mengecek status partisipasi bersama kode TPR Anda.</p>}
              </div>
              <div className="sm:col-span-2">
                <Label className={labelClass} htmlFor="tp-email">Email</Label>
                <Input
                  id="tp-email"
                  type="email"
                  className={inputClass}
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  maxLength={255}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'tp-email-err' : undefined}
                />
                {fieldErrors.email && <p id="tp-email-err" className={fieldErrorClass}>{fieldErrors.email}</p>}
              </div>
            </div>
          </fieldset>

          {includeBooth && (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">
                <Store className="h-3.5 w-3.5" aria-hidden="true" /> Data booth
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-area">
                    Area yang diminta <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                  </Label>
                  {areaOptions.length > 0 ? (
                    <NativeSelect
                      id="tp-booth-area"
                      className={nativeSelectClass}
                      value={form.boothArea}
                      onChange={(e) => setField('boothArea', e.target.value)}
                      aria-invalid={Boolean(fieldErrors.boothArea)}
                      aria-describedby={fieldErrors.boothArea ? 'tp-booth-area-err' : (autoFilled.boothArea ? 'tp-booth-area-hint' : undefined)}
                    >
                      <option value="">Pilih area…</option>
                      {areaOptions.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                      {form.boothArea && !areaOptions.includes(form.boothArea) && (
                        <option value={form.boothArea}>{form.boothArea} (tidak tersedia lagi)</option>
                      )}
                    </NativeSelect>
                  ) : (
                    <Input
                      id="tp-booth-area"
                      className={inputClass}
                      value={form.boothArea}
                      onChange={(e) => setField('boothArea', e.target.value)}
                      maxLength={200}
                      placeholder="Contoh: Main Atrium"
                      aria-invalid={Boolean(fieldErrors.boothArea)}
                      aria-describedby={fieldErrors.boothArea ? 'tp-booth-area-err' : (autoFilled.boothArea ? 'tp-booth-area-hint' : undefined)}
                    />
                  )}
                  {fieldErrors.boothArea
                    ? <p id="tp-booth-area-err" className={fieldErrorClass}>{fieldErrors.boothArea}</p>
                    : (autoFilled.boothArea && <p id="tp-booth-area-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Terisi otomatis dari lokasi event; sesuaikan bila perlu.</p>)}
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-size">Ukuran booth yang dibutuhkan</Label>
                  {optionsFor('booth_size').length > 0 ? (
                    <NativeSelect
                      id="tp-booth-size"
                      className={nativeSelectClass}
                      value={form.boothSize}
                      onChange={(e) => setField('boothSize', e.target.value)}
                    >
                      <option value="">Pilih ukuran…</option>
                      {optionsFor('booth_size').map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Input
                      id="tp-booth-size"
                      className={inputClass}
                      value={form.boothSize}
                      onChange={(e) => setField('boothSize', e.target.value)}
                      maxLength={100}
                      placeholder="Contoh: 2×2 m"
                    />
                  )}
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-start">
                    Mulai booth <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                  </Label>
                  <Input
                    id="tp-booth-start"
                    type="date"
                    className={inputClass}
                    value={form.boothStart}
                    onChange={(e) => setField('boothStart', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.boothStart)}
                    aria-describedby={fieldErrors.boothStart ? 'tp-booth-start-err' : undefined}
                  />
                  {fieldErrors.boothStart && <p id="tp-booth-start-err" className={fieldErrorClass}>{fieldErrors.boothStart}</p>}
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-end">Selesai booth</Label>
                  <Input
                    id="tp-booth-end"
                    type="date"
                    className={inputClass}
                    value={form.boothEnd}
                    min={form.boothStart || undefined}
                    onChange={(e) => setField('boothEnd', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.boothEnd)}
                    aria-describedby={fieldErrors.boothEnd ? 'tp-booth-end-err' : 'tp-booth-end-hint'}
                  />
                  {fieldErrors.boothEnd
                    ? <p id="tp-booth-end-err" className={fieldErrorClass}>{fieldErrors.boothEnd}</p>
                    : <p id="tp-booth-end-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Terisi otomatis dari tanggal event; sesuaikan bila perlu.</p>}
                </div>
                <div className="sm:col-span-2">
                  <Label className={labelClass} htmlFor="tp-booth-products">
                    Produk atau jasa yang dijual <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                  </Label>
                  <Textarea
                    id="tp-booth-products"
                    rows={2}
                    className={`${inputClass} inline-block field-sizing-fixed`}
                    value={form.boothProducts}
                    onChange={(e) => setField('boothProducts', e.target.value)}
                    maxLength={1000}
                    placeholder="Contoh: aneka kopi kemasan 200gr dan merchandise"
                    aria-invalid={Boolean(fieldErrors.boothProducts)}
                    aria-describedby={fieldErrors.boothProducts ? 'tp-booth-products-err' : undefined}
                  />
                  {fieldErrors.boothProducts && <p id="tp-booth-products-err" className={fieldErrorClass}>{fieldErrors.boothProducts}</p>}
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-scheme">Skema booth</Label>
                  <NativeSelect id="tp-booth-scheme" className={nativeSelectClass} value={form.boothScheme} onChange={(e) => setField('boothScheme', e.target.value as TenantParticipationInput['boothScheme'])}>
                    {optionsFor('booth_scheme').map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-booth-needs">Kebutuhan fasilitas</Label>
                  <Input id="tp-booth-needs" className={inputClass} value={form.boothNeeds} onChange={(e) => setField('boothNeeds', e.target.value)} maxLength={2000} placeholder="Contoh: listrik 1 titik, 2 meja" />
                </div>
              </div>
            </fieldset>
          )}

          {includeVoucher && (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)]">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" /> Data voucher
              </legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className={labelClass} htmlFor="tp-voucher-type">Jenis voucher</Label>
                  <NativeSelect id="tp-voucher-type" className={nativeSelectClass} value={form.voucherType} onChange={(e) => setField('voucherType', e.target.value as TenantParticipationInput['voucherType'])}>
                    {optionsFor('voucher_type').map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-voucher-format">Format voucher</Label>
                  <NativeSelect id="tp-voucher-format" className={nativeSelectClass} value={form.voucherFormat} onChange={(e) => setField('voucherFormat', e.target.value as TenantParticipationInput['voucherFormat'])}>
                    {optionsFor('voucher_format').map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label className={labelClass} htmlFor="tp-voucher-quota">Kuota voucher (opsional)</Label>
                  <Input
                    id="tp-voucher-quota"
                    type="number"
                    min={0}
                    max={100000}
                    className={inputClass}
                    value={form.voucherQuota === '' ? '' : String(form.voucherQuota)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setField('voucherQuota', raw === '' ? '' : Number(raw));
                    }}
                    placeholder="Contoh: 100"
                    aria-invalid={Boolean(fieldErrors.voucherQuota)}
                    aria-describedby={fieldErrors.voucherQuota ? 'tp-voucher-quota-err' : 'tp-voucher-quota-hint'}
                  />
                  {fieldErrors.voucherQuota
                    ? <p id="tp-voucher-quota-err" className={fieldErrorClass}>{fieldErrors.voucherQuota}</p>
                    : <p id="tp-voucher-quota-hint" className="mt-1 text-xs text-[var(--wf-ink-muted)]">Kosongkan bila tanpa batas kuota.</p>}
                </div>
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <Label className={labelClass} htmlFor="tp-voucher-terms">
                      Ketentuan voucher <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span><span className="sr-only">(wajib diisi)</span>
                    </Label>
                    <button
                      type="button"
                      onClick={() => setVoucherTermsOpen(true)}
                      className="text-xs font-semibold text-[var(--brand-tosca-600)] underline underline-offset-2 hover:text-[var(--brand-tosca)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-tosca)]"
                    >
                      Baca S&amp;K Voucher
                    </button>
                  </div>
                  <Textarea
                    id="tp-voucher-terms"
                    rows={3}
                    className={`${inputClass} inline-block field-sizing-fixed`}
                    value={form.voucherTerms}
                    onChange={(e) => setField('voucherTerms', e.target.value)}
                    maxLength={2000}
                    placeholder="Contoh: Diskon 20% untuk semua menu, minimum belanja Rp50.000, tidak berlaku dengan promo lain."
                    aria-invalid={Boolean(fieldErrors.voucherTerms)}
                    aria-describedby={fieldErrors.voucherTerms ? 'tp-voucher-terms-err' : undefined}
                  />
                  {fieldErrors.voucherTerms && <p id="tp-voucher-terms-err" className={fieldErrorClass}>{fieldErrors.voucherTerms}</p>}
                </div>
              </div>
            </fieldset>
          )}

          {error && (
            <p role="alert" className="sm:col-span-2 text-sm text-rose-700 dark:text-rose-400">{error}</p>
          )}

          <div className="sm:col-span-2">
            <Button
              type="submit"
              variant="ghost"
              disabled={submitting || events.length === 0}
              className={`${focusRing} inline-flex h-auto min-h-11 items-center gap-2 whitespace-normal! rounded-full! bg-[var(--wf-accent)] px-6 py-3 text-sm font-bold! text-[var(--wf-accent-ink)] transition hover:bg-[var(--wf-accent-hover)]! hover:text-[var(--wf-accent-ink)]! active:translate-y-0! disabled:opacity-60`}
            >
              <Send className="size-4" aria-hidden="true" />
              {submitting ? 'Mengirim pengajuan...' : 'Kirim pengajuan partisipasi'}
            </Button>
            <p className="mt-2 text-xs text-[var(--wf-ink-muted)]">
              Data kontak hanya dipakai tim Metropolitan Mall Bekasi untuk menindaklanjuti pengajuan ini.
            </p>
          </div>
        </form>
      )}
      </Card>

      <ModalWrapper
        isOpen={voucherTermsOpen}
        onClose={() => setVoucherTermsOpen(false)}
        maxWidth="max-w-2xl"
        ariaLabel="Syarat dan ketentuan voucher tenant"
      >
        <div className="max-h-[85vh] overflow-hidden rounded-[var(--radius-card)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5">
          <VoucherTermsModal onClose={() => setVoucherTermsOpen(false)} />
        </div>
      </ModalWrapper>
    </section>
  );
}

