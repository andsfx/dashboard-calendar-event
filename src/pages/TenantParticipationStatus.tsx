import { useState, type FormEvent } from 'react';
import { ClipboardCheck, Search } from 'lucide-react';
import type { TenantParticipationOptionPublic, TenantParticipationStatusResult } from '../types';
import { fetchTenantParticipationStatus, tenantParticipationOptionLabel } from '../utils/domainApi';
import { formatDateRange } from '../utils/eventUtils';
import { ApiError } from '../lib/rest';
import { MARCOMM_WHATSAPP } from '../constants/sop';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { Label } from '../components/shadcn/label';
import { Card } from '../components/shadcn/card';
import { STATUS_LABELS, STATUS_TONE, focusRing, inputClass, labelClass } from './TenantParticipationShared';

const STATUS_HINT: Record<string, string> = {
  pending: 'Pengajuan Anda sudah masuk dan sedang dicek oleh tim kami. Mohon tunggu kabar konfirmasi ya.',
  contacted: 'Tim kami sedang menghubungi PIC gerai Anda untuk koordinasi lanjutan.',
  approved: 'Selamat! Partisipasi gerai Anda telah disetujui dan tampil pada halaman event. Tim kami akan menginformasikan detail teknis H-1.',
  rejected: 'Mohon maaf, pengajuan ini belum dapat disetujui untuk jadwal terpilih. Hubungi tim kami bila ingin mendiskusikan jadwal lain.',
};

interface Props {
  options: TenantParticipationOptionPublic[];
}

export function TenantParticipationStatusCard({ options }: Props) {
  const [statusCode, setStatusCode] = useState('');
  const [statusPhone, setStatusPhone] = useState('');
  const [statusChecking, setStatusChecking] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusResult, setStatusResult] = useState<TenantParticipationStatusResult | null>(null);

  const handleCheckStatus = async (event: FormEvent) => {
    event.preventDefault();
    if (statusCode.trim().length < 4 || statusPhone.trim().length < 8) {
      setStatusError('Isi kode partisipasi dan nomor WhatsApp PIC yang dipakai saat mengajukan.');
      setStatusResult(null);
      return;
    }
    setStatusChecking(true);
    setStatusError('');
    setStatusResult(null);
    try {
      const result = await fetchTenantParticipationStatus(statusCode.trim(), statusPhone.trim());
      if (!result) {
        setStatusError('Kode TPR dan nomor WhatsApp tidak cocok. Periksa kembali penulisan kode (TPR-XXXXXX) dan nomor HP yang Anda gunakan saat mendaftar.');
      } else {
        setStatusResult(result);
      }
    } catch (err) {
      const notFound = err instanceof ApiError && err.code === '404';
      setStatusError(notFound
        ? 'Kode TPR dan nomor WhatsApp tidak cocok. Periksa kembali penulisan kode (TPR-XXXXXX) dan nomor HP yang Anda gunakan saat mendaftar.'
        : userFacingError(err, 'Gagal memeriksa status. Coba lagi.'));
    } finally {
      setStatusChecking(false);
    }
  };

  return (
    <section aria-labelledby="status-title" className="mt-6">
      <Card className="public-form-card gap-0 overflow-visible ring-0">
      <h2 id="status-title" className="flex items-start gap-3 font-display text-2xl font-bold">
        <ClipboardCheck className="mt-1 h-6 w-6 shrink-0" aria-hidden="true" /> Cek progres partisipasi gerai Anda
      </h2>
      <p className="mt-4 text-base leading-7 ui-text-secondary">
        Masukkan kode partisipasi (format <span className="font-mono">TPR-XXXXXX</span>) dan nomor WhatsApp PIC yang dipakai saat mendaftar.
      </p>
      <div aria-busy={statusChecking}>
        <form onSubmit={handleCheckStatus} className="mt-6 grid min-w-0 gap-6 sm:grid-cols-2 sm:items-end" noValidate>
          <div>
            <Label className={labelClass} htmlFor="tp-status-code">Kode Partisipasi <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span></Label>
            <Input
              id="tp-status-code"
              className={`${inputClass} font-mono uppercase`}
              value={statusCode}
              onChange={(e) => setStatusCode(e.target.value.toUpperCase())}
              maxLength={30}
              placeholder="Contoh: TPR-849201"
              autoComplete="off"
              aria-invalid={Boolean(statusError)}
              aria-describedby={statusError ? 'tp-status-error' : undefined}
            />
          </div>
          <div>
            <Label className={labelClass} htmlFor="tp-status-phone">Nomor WhatsApp PIC <span className="text-rose-700 dark:text-rose-400" aria-hidden="true">*</span></Label>
            <Input
              id="tp-status-phone"
              className={inputClass}
              value={statusPhone}
              onChange={(e) => setStatusPhone(e.target.value)}
              placeholder="Nomor HP yang dipakai saat mendaftar"
              autoComplete="tel"
              aria-invalid={Boolean(statusError)}
              aria-describedby={statusError ? 'tp-status-error' : undefined}
            />
          </div>
          <Button
            type="submit"
            variant="ghost"
            disabled={statusChecking}
            className={`${focusRing} inline-flex h-auto min-h-11 items-center justify-center gap-2 whitespace-normal! rounded-full! border border-[var(--brand-tosca-600)] px-5 py-3 text-sm font-bold! text-[var(--brand-tosca-600)] transition hover:bg-[var(--wf-accent-soft)]! hover:text-[var(--brand-tosca-600)]! focus-visible:border-[var(--brand-tosca-600)]! dark:hover:bg-[var(--wf-accent-soft)]! dark:hover:text-[var(--brand-tosca-600)]! active:translate-y-0! disabled:opacity-60 sm:col-span-2 sm:justify-self-start`}
          >
            <Search className="size-4" aria-hidden="true" />
            {statusChecking ? 'Mencari data...' : 'Cek status'}
          </Button>
        </form>

        <p className="mt-3 text-xs leading-5 text-[var(--wf-ink-muted)]">
          Lupa kode TPR Anda?{' '}
          <a
            href={`${MARCOMM_WHATSAPP.andy}?text=${encodeURIComponent(
              `Halo tim Marcomm Metmal Bekasi, saya lupa kode TPR untuk pendaftaran partisipasi tenant. Nomor WA yang saya daftarkan adalah ${statusPhone || '[nomor]'}. Mohon bantuannya ya.`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--brand-tosca-600)] underline-offset-2 hover:underline dark:text-[var(--brand-tosca-soft)]"
          >
            Minta bantuan tim Marcomm via WhatsApp
          </a>
        </p>

        {statusError && (
          <p id="tp-status-error" role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-400">{statusError}</p>
        )}

        {statusResult && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 rounded-[var(--radius-card)] border p-4 text-sm ${STATUS_TONE[statusResult.status]}`}
          >
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold">{STATUS_LABELS[statusResult.status]}</span>
              <span className="opacity-70">·</span>
              <span className="font-mono text-xs">{statusResult.code}</span>
            </p>
            <p className="mt-2 font-semibold">{statusResult.tenantName}</p>
            <p className="mt-0.5 text-xs opacity-80">
              {statusResult.eventTitle}
              {statusResult.eventDate && ` · ${statusResult.eventDate}`}
              {' · '}
              {statusResult.kind === 'booth' ? 'Open booth' : statusResult.kind === 'voucher' ? 'Voucher' : 'Booth + voucher'}
            </p>
            {statusResult.kind !== 'voucher' && statusResult.boothArea && (
              <p className="mt-2 text-xs opacity-90">
                Booth: {statusResult.boothArea}
                {statusResult.boothStart && ` · ${formatDateRange(statusResult.boothStart, statusResult.boothEnd || statusResult.boothStart)}`}
              </p>
            )}
            {statusResult.kind !== 'booth' && statusResult.voucherTerms && (
              <p className="mt-1 text-xs opacity-90 [overflow-wrap:anywhere]">Voucher: {statusResult.voucherTerms}</p>
            )}
            {statusResult.kind !== 'booth' && statusResult.voucherType && (
              <p className="mt-1 text-xs opacity-90">
                Jenis voucher: {tenantParticipationOptionLabel('voucher_type', statusResult.voucherType, options)}
                {' · '}
                Format: {tenantParticipationOptionLabel('voucher_format', statusResult.voucherFormat, options)}
              </p>
            )}
            <p className="mt-2 text-xs opacity-90">{STATUS_HINT[statusResult.status] ?? ''}</p>
          </div>
        )}
      </div>
      </Card>
    </section>
  );
}

/** Hanya pesan ApiError (sudah Indonesia) yang ditampilkan; error browser dibuang. */
export function userFacingError(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.message ? err.message : fallback;
}
