import { type RefObject } from 'react';
import { RevealSection } from './CommunityRevealPrimitives';
import { CommunityScheduleError } from './CommunityScheduleError';
import { formatStat } from './countFormat';
import { COMMUNITY_STAT_LABELS } from './communityStats';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { useCountUp } from './useCountUp';

interface Props {
  totalCompleted?: number;
  totalOrganizers?: number;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function AnimatedStatBadge({ value, label }: { value: number; label: string }) {
  const { ref, isVisible } = useScrollReveal();
  const counted = useCountUp(value, isVisible);
  return (
    <div ref={ref as RefObject<HTMLDivElement>} className="flex min-w-0 flex-col gap-2 border-l border-[var(--wf-rule)] pl-4 sm:pl-6">
      <span className="font-display text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-none tracking-tight tabular-nums text-[var(--wf-ink)]">
        {formatStat(counted)}
      </span>
      <span className="text-left text-sm leading-5 text-[var(--wf-ink-muted)]">{label}</span>
    </div>
  );
}

function StatBadgeSkeleton({ label }: { label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 border-l border-[var(--wf-rule)] pl-4 sm:pl-6">
      <span className="inline-block h-9 w-20 animate-pulse rounded-md bg-[var(--wf-rule)] motion-reduce:animate-none" />
      <span className="text-left text-sm leading-5 text-[var(--wf-ink-muted)]">{label}</span>
    </div>
  );
}

const sectionClass = 'community-trust bg-[var(--surface-base)] px-4 pb-20 sm:px-6 lg:px-8 lg:pb-24';

export function CommunitySocialProof({ totalCompleted = 0, totalOrganizers = 0, isLoading = false, error, onRetry }: Props) {
  if (!isLoading && error) {
    return (
      <section aria-label="Statistik komunitas" className={sectionClass}>
        <div className="mx-auto max-w-7xl rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-board)] p-5 lg:p-8">
          <CommunityScheduleError message="Statistik komunitas belum bisa dimuat." onRetry={onRetry} />
        </div>
      </section>
    );
  }

  return (
    <RevealSection aria-label="Statistik komunitas" className={sectionClass}>
      <div className="mx-auto grid max-w-7xl gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 md:grid-cols-2 md:items-center md:gap-8 lg:grid-cols-4 lg:p-8">
        <div className="max-w-xl lg:col-span-2">
          <h2 className="text-xl font-semibold leading-snug tracking-tight text-[var(--wf-ink)]">Sudah jadi rumah bagi ratusan penyelenggara acara di Bekasi</h2>
        </div>
        <div className="grid w-full grid-cols-2 gap-x-5 gap-y-4 lg:col-span-2" aria-live="polite" aria-busy={isLoading}>
          {isLoading ? (
            <>
              <StatBadgeSkeleton label={COMMUNITY_STAT_LABELS.completed} />
              <StatBadgeSkeleton label={COMMUNITY_STAT_LABELS.organizers} />
            </>
          ) : (
            <>
              <AnimatedStatBadge value={totalCompleted} label={COMMUNITY_STAT_LABELS.completed} />
              <AnimatedStatBadge value={totalOrganizers} label={COMMUNITY_STAT_LABELS.organizers} />
            </>
          )}
        </div>
      </div>
    </RevealSection>
  );
}
