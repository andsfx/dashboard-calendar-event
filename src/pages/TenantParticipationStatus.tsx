import { useState, type FormEvent } from 'react';
import { ClipboardCheck, Search } from 'lucide-react';
import type { TenantParticipationOptionPublic, TenantParticipationStatusResult } from '../types';
import { fetchTenantParticipationStatus, tenantParticipationOptionLabel } from '../utils/domainApi';
import { formatDateRange } from '../utils/eventUtils';
import { ApiError } from '../lib/rest';
import { Button } from '../components/shadcn/button';
import { Input } from '../components/shadcn/input';
import { Label } from '../components/shadcn/label';
import { STATUS_LABELS, STATUS_TONE, focusRing, inputClass, labelClass } from './TenantParticipationShared';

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
      setStatusError('Isi kode pengajuan dan nomor telepon yang dipakai saat mengajukan.');
      setStatusResult(null);
      return;
    }
    setStatusChecking(true);
    setStatusError('');
    setStatusResult(null);
    try {
      const result = await fetchTenantParticipationStatus(statusCode.trim(), statusPhone.trim());
      if (!result) {
        setStatusError('Pengajuan tidak ditemukan. Periksa kembali kode dan nomor teleponnya.');
      } else {
        setStatusResult(result);
      }
    } catch (err) {
      setStatusError(userFacingError(err, 'Gagal memeriksa status. Coba lagi.'));
    } finally {
      setStatusChecking(false);
    }
  };

  return (
    <section aria-labelledby="status-title" className="mt-8 rounded-[var(--radius-card-lg)] border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 sm:p-6">
      <h2 id="status-title" className="flex items-center gap-2 font-display text-lg font-bold">
        <ClipboardCheck className="h-5 w-5" aria-hidden="true" /> Cek status pengajuan
      </h2>
      <p className="mt-2 text-sm ui-text-secondary">
        Masukkan kode pengajuan (format <span className="font-mono">TPR-XXXXXX</span>) dan nomor telepon yang dipakai saat mengajukan.
      </p>
      <div aria-busy={statusChecking}>
        <form onSubmit={handleCheckStatus} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate>
          <div>
            <Label className={labelClass} htmlFor="tp-status-code">Kode pengajuan</Label>
            <Input
              id="tp-status-code"
              className={`${inputClass} font-mono uppercase`}
              value={statusCode}
              onChange={(e) => setStatusCode(e.target.value.toUpperCase())}
              maxLength={30}
              placeholder="TPR-XXXXXX"
              autoComplete="off"
              aria-invalid={Boolean(statusError)}
              aria-describedby={statusError ? 'tp-status-error' : undefined}
            />
          </div>
          <div>
            <Label className={labelClass} htmlFor="tp-status-phone">Nomor telepon</Label>
            <Input
              id="tp-status-phone"
              className={inputClass}
              value={statusPhone}
              onChange={(e) => setStatusPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              autoComplete="tel"
              aria-invalid={Boolean(statusError)}
              aria-describedby={statusError ? 'tp-status-error' : undefined}
            />
          </div>
          <Button
            type="submit"
            variant="ghost"
            disabled={statusChecking}
            className={`${focusRing} inline-flex h-auto min-h-11 items-center justify-center gap-2 whitespace-normal! rounded-full! border border-[var(--brand-tosca-600)] px-5 py-3 text-sm font-bold! text-[var(--brand-tosca-600)] transition hover:bg-[var(--wf-accent-soft)]! hover:text-[var(--brand-tosca-600)]! focus-visible:border-[var(--brand-tosca-600)]! dark:hover:bg-[var(--wf-accent-soft)]! dark:hover:text-[var(--brand-tosca-600)]! active:translate-y-0! disabled:opacity-60`}
          >
            <Search className="size-4" aria-hidden="true" />
            {statusChecking ? 'Memeriksa…' : 'Cek status'}
          </Button>
        </form>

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
            {statusResult.status === 'approved' && (
              <p className="mt-3 text-xs opacity-80">
                Partisipasi kamu tampil di halaman event. Tim akan menghubungi PIC untuk detail teknis bila diperlukan.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Hanya pesan ApiError (sudah Indonesia) yang ditampilkan; error browser dibuang. */
export function userFacingError(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.message ? err.message : fallback;
}
