import type {
  TenantParticipationEligibleEvent,
  TenantParticipationInput,
  TenantParticipationKind,
  TenantParticipationStatus,
} from '../types';
import { formatDateRange } from '../utils/eventUtils';

export const KIND_OPTIONS: { value: TenantParticipationKind; label: string; hint: string }[] = [
  { value: 'booth', label: 'Open Booth', hint: 'Berjualan atau promosi di area event' },
  { value: 'voucher', label: 'Voucher Promo', hint: 'Diskon atau penawaran khusus untuk pengunjung event' },
  { value: 'both', label: 'Open Booth & Voucher Promo', hint: 'Booth sekaligus voucher untuk event yang sama' },
];

export const STATUS_LABELS: Record<TenantParticipationStatus, string> = {
  pending: 'Menunggu Review',
  contacted: 'Sedang dihubungi tim',
  approved: 'Disetujui',
  rejected: 'Belum Dapat Diproses',
};

/** Nada status di panel cek — satu kelas per status, bukan warna acak. */
export const STATUS_TONE: Record<TenantParticipationStatus, string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200',
  contacted: 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-200',
  approved: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200',
  rejected: 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200',
};

export const EMPTY_FORM: TenantParticipationInput = {
  tenantId: '',
  tenantName: '', unitNumber: '', tenantCategory: '', tenantLogo: '',
  contactName: '', phone: '', email: '',
  eventId: '', kind: 'both',
  boothArea: '', boothStart: '', boothEnd: '', boothSize: '', boothProducts: '', boothScheme: 'solo', boothNeeds: '',
  voucherType: 'discount_percent', voucherTerms: '', voucherQuota: '', voucherFormat: 'both',
};

/**
 * Kontrol form. `h-auto` menaklukkan tinggi bawaan `Input`/`Textarea` shadcn (`h-8`)
 * sehingga padding asli (`py-3`) tetap yang menentukan tinggi. Sufiks `!` dipakai pada
 * kelas yang kalah urutan dari token bawaan shadcn (`rounded-lg`, `ring-3`,
 * `ring-ring/50`, `aria-invalid:*`) supaya tampilan kontrol tidak bergeser.
 */
export const inputClass = 'h-auto w-full rounded-[var(--radius-control)]! border border-[var(--wf-rule-control)] bg-[var(--wf-board)] px-4 py-3 text-sm text-[var(--wf-ink)] outline-none transition! placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-rule-control)]! focus-visible:ring-2! focus-visible:ring-[var(--brand-tosca)]! aria-invalid:border-[var(--wf-rule-control)]! aria-invalid:ring-0!';
/**
 * `className` pada `NativeSelect` mendarat di pembungkus, bukan di elemen pilihannya, jadi
 * token kontrol lama dioper lewat varian anak (`[&>select]:*`). Padding kanan dibiarkan
 * `pr-8` bawaan agar chevron yang digambar primitive tidak menimpa teks pilihan.
 */
export const nativeSelectClass = 'w-full [&>select]:h-auto [&>select]:rounded-[var(--radius-control)] [&>select]:bg-[var(--wf-board)] [&>select]:pl-4 [&>select]:py-3 [&>select]:transition [&>select]:focus-visible:border-[var(--wf-rule-control)] [&>select]:focus-visible:ring-2 [&>select]:focus-visible:ring-[var(--brand-tosca)] [&>select]:aria-invalid:border-[var(--wf-rule-control)] [&>select]:aria-invalid:ring-0';
export const tenantFieldClass = 'rounded-md border-[var(--wf-rule-control)] py-3 bg-[var(--wf-board-2)] placeholder:text-[var(--wf-ink-muted)]';
export const labelClass = 'mb-1.5 block! select-text! text-xs font-semibold leading-normal text-[var(--wf-ink-muted)]';
export const focusRing = 'ui-focus-ring';
export const fieldErrorClass = 'mt-1 text-xs text-rose-700 dark:text-rose-400';
export const ghostLinkClass = `${focusRing} mt-2 inline-flex h-auto min-h-11 items-center whitespace-normal! text-xs font-semibold text-[var(--brand-tosca-600)] underline-offset-2 hover:bg-transparent hover:text-[var(--brand-tosca-600)]! hover:underline dark:text-[var(--brand-tosca-soft)] dark:hover:bg-transparent dark:hover:text-[var(--brand-tosca-soft)]! active:translate-y-0!`;

/** Label tanggal dari date_str/date_end event — pakai util tanggal yang sudah ada. */
export function eventDateLabel(event: TenantParticipationEligibleEvent): string {
  return formatDateRange(event.dateStr, event.dateEnd || event.dateStr);
}

/** Samakan lokasi event dengan nama area kanonis: exact → trim/case-insensitive → apa adanya. */
export function resolveBoothArea(lokasi: string, areas: string[]): string {
  const trimmed = lokasi.trim();
  if (!trimmed) return '';
  if (areas.includes(trimmed)) return trimmed;
  const loose = areas.find((name) => name.trim().toLowerCase() === trimmed.toLowerCase());
  return loose ?? lokasi;
}

