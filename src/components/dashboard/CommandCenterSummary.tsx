import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import type { AnnualTheme, CommunityRegistration, DraftEventItem, ExhibitionLead, TenantEventProposal, TenantParticipation } from '../../types';
import type { Permissions } from '../../hooks/usePermission';
import { getCommandCenterCards } from './dashboardNavigation';
import { Button } from '../shadcn/button';

interface CommandCenterSummaryProps {
  activeDrafts: DraftEventItem[];
  annualThemes: AnnualTheme[];
  communityRegistrations: CommunityRegistration[];
  /** Pengajuan pameran/aktivasi yang menunggu review manusia. */
  exhibitionLeads?: ExhibitionLead[];
  /** Pengajuan kolaborasi tenant yang menunggu review manusia. */
  tenantProposals?: TenantEventProposal[];
  tenantParticipations?: TenantParticipation[];
  draftsError?: string | null;
  registrationsLoading?: boolean;
  queueErrors?: Partial<Record<'registrations' | 'exhibitions' | 'tenantProposals' | 'tenantParticipations', string | null>>;
  /** Muat ulang per sumber; hanya dipakai baris yang gagal dimuat. */
  queueRetries?: Partial<Record<'registrations' | 'exhibitions' | 'tenantProposals' | 'tenantParticipations', () => void>>;
  permissions: Permissions;
}

/**
 * Register "Perlu tindakan": modul yang benar-benar menunggu keputusan
 * manusia, dan hanya itu.
 *
 * Modul pasif tidak ikut di sini; mereka ada di register direktori
 * (`CommandCenterDirectory`). Pemisahan itu yang membuat bobot sebuah modul
 * mengikuti keadaannya, bukan mengikuti ukuran kartunya: yang menunggu manusia
 * tampil sebagai baris penuh dengan angka, keadaan, dan aksi; yang tidak,
 * sekadar baris tujuan.
 *
 * Angkanya tidak diulang di tempat lain: total antrian memimpin strip status
 * (`DashboardStats`), sedangkan tiap modul menyebut angkanya sekali di sini.
 *
 * Isinya berasal dari `getCommandCenterCards`, yang memakai **predicate izin
 * yang sama** dengan rail: modul yang tidak boleh dibuka role tidak pernah
 * muncul di sini.
 */
export const CommandCenterSummary = memo(function CommandCenterSummary({
  activeDrafts,
  annualThemes,
  communityRegistrations,
  exhibitionLeads,
  tenantProposals,
  tenantParticipations,
  draftsError,
  registrationsLoading,
  queueErrors,
  queueRetries = {},
  permissions,
}: CommandCenterSummaryProps) {
  const queues = getCommandCenterCards({
    activeDrafts,
    annualThemes,
    communityRegistrations,
    exhibitionLeads,
    tenantProposals,
    tenantParticipations,
    draftsError,
    registrationsLoading,
    queueErrors,
    permissions,
  }).filter(card => card.queue);

  return (
    <section aria-labelledby="cc-queue-title">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="cc-queue-title" className="font-display text-base font-semibold text-[var(--wf-ink)]">
          <span className="mr-2 text-xs font-semibold tabular-nums text-[var(--wf-ink-muted)]">01</span>
          Perlu tindakan
          <span className="ml-2 text-xs font-normal text-[var(--wf-ink-muted)]">
            {queues.length > 0 ? `${queues.length} modul` : ''}
          </span>
        </h2>
        <p className="text-xs text-[var(--wf-ink-muted)]">
          {queues.some(card => card.queue!.error) ? 'Sebagian sumber belum tersedia'
            : queues.some(card => card.queue!.loading) ? 'Memuat antrean…' : 'Siap ditindaklanjuti'}
        </p>
      </div>

      {queues.length > 0 ? (
        <div className="wf-register">
          {queues.map(card => {
            const retry = card.queue!.error
              ? queueRetries[card.id as keyof typeof queueRetries]
              : undefined;
            if (retry) {
              return (
                <div key={card.id} className="wf-row wf-row--queue">
                  <span className="wf-row__icon rounded-[var(--wf-radius-control)] bg-[var(--wf-board-2)] p-2" aria-hidden>
                    {card.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link to={card.route} className="block text-sm font-semibold text-[var(--wf-ink)] hover:underline">
                      {card.title}
                    </Link>
                    <span className="block text-xs text-[var(--wf-ink-muted)]">
                      {card.id === 'registrations' ? card.queue!.error : `Antrian gagal dimuat: ${card.queue!.error}`}
                    </span>
                  </span>
                  <span className="wf-row__count text-lg font-bold tabular-nums" style={{ color: 'var(--wf-ink-muted)' }}>—</span>
                  <Button variant="outline" size="sm" onClick={retry}>Coba lagi</Button>
                </div>
              );
            }
            return (
            <Button
              asChild
              key={card.id}
              variant="ghost"
              className="wf-row wf-row--queue h-auto rounded-none border-0 font-normal whitespace-normal focus-visible:ring-0 active:translate-y-0"
            >
              <Link to={card.route}>
                <span className="wf-row__icon rounded-[var(--wf-radius-control)] bg-[var(--wf-board-2)] p-2" aria-hidden>
                  {card.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--wf-ink)]">{card.title}</span>
                  <span className="block text-xs text-[var(--wf-ink-muted)]">
                    {card.queue!.error
                      ? `Antrian gagal dimuat: ${card.queue!.error}`
                      : card.queue!.state}
                  </span>
                </span>
                <span
                  className="wf-row__count text-lg font-bold tabular-nums"
                  style={card.queue!.error ? { color: 'var(--wf-ink-muted)' } : undefined}
                >
                  {card.queue!.error || card.queue!.loading ? '—' : card.queue!.count}
                </span>
                <span className="wf-row__action">
                  <span className="wf-row__action-label">{card.queue!.action}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
                </span>
              </Link>
            </Button>
            );
          })}
        </div>
      ) : (
        <p className="wf-queue-empty">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--wf-live)]" strokeWidth={1.5} aria-hidden />
          Tidak ada modul yang menunggu tindakan.
        </p>
      )}
    </section>
  );
});
