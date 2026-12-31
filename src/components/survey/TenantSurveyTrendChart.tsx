import { useMemo } from 'react';
import { BarChart3, TrendingUp, DollarSign, AlertCircle } from 'lucide-react';
import { Button } from '../shadcn/button';
import { useTenantSurveyMonthlyTrend } from '../../hooks/useTenantSurveys';
import { POSITIVE_SALES_BUCKETS, POSITIVE_TRAFFIC_BUCKETS, positiveSharePct } from '../../utils/surveyUtils';

function TrendBar({
  label,
  total,
  v2,
  v3,
  maxTotal,
}: {
  label: string;
  total: number;
  v2: number;
  v3: number;
  maxTotal: number;
}) {
  // `period` datang dari kolom hasil SQL (`to_char(DATE_TRUNC(...))`), sehingga
  // bisa null bila `created_at` dan `submitted_at` sama-sama kosong. Tipe prop
  // string tidak menolong: nilainya hanya di-cast dari respons JSON.
  const safeLabel = typeof label === 'string' ? label : '';
  const barH = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
  const v2H = total > 0 ? (v2 / total) * barH : 0;
  const v3H = total > 0 ? (v3 / total) * barH : 0;
  const shortLabel = safeLabel.replace(/^\d{4}-(\d{2})$/, (_, m) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return months[parseInt(m, 10) - 1] || m;
  });

  return (
    <div className="flex flex-col items-center gap-1" title={`${safeLabel}: ${total} submissions`}>
      <div className="flex items-end" style={{ height: '140px' }}>
        <div
          className="flex w-8 flex-col-reverse overflow-hidden rounded-t-md transition-[height] duration-500"
          style={{ height: `${barH}%`, minHeight: v2H + v3H > 0 ? '4px' : '0' }}
        >
          {v3 > 0 && (
            <div
              className="w-full bg-[var(--wf-accent)] transition-[height] duration-500"
              style={{ height: `${v3H > 0 ? (v3H / (v2H + v3H)) * 100 : 0}%`, minHeight: v3H > 0 ? '2px' : '0' }}
            />
          )}
          {v2 > 0 && (
            <div
              className="w-full bg-blue-400 transition-[height] duration-500"
              style={{ height: `${v2H > 0 ? (v2H / (v2H + v3H)) * 100 : 100}%`, minHeight: v2H > 0 ? '2px' : '0' }}
            />
          )}
        </div>
      </div>
      <span className="text-[10px] text-[var(--wf-ink-muted)]">{shortLabel}</span>
      <span className="text-[10px] font-bold text-[var(--wf-ink)]">{total}</span>
    </div>
  );
}

export default function TenantSurveyTrendChart({
  eventFilter,
  publicMode = false,
}: {
  eventFilter?: string | null;
  publicMode?: boolean;
}) {
  const { trend, isLoading, error, refreshTrend } = useTenantSurveyMonthlyTrend(eventFilter, { publicMode });

  const stats = useMemo(() => {
    if (trend.length < 2) return null;

    const latest = trend[0]!;
    const previous = trend[1]!;

    // Definisi positif dipusatkan di surveyUtils — panel Analytics memakai
    // label opsi, TrendChart memakai kolom agregat; keduanya harus sepakat.
    const latestTrafficPos = positiveSharePct(latest, POSITIVE_TRAFFIC_BUCKETS, latest.totalSubmissions);
    const prevTrafficPos = positiveSharePct(previous, POSITIVE_TRAFFIC_BUCKETS, previous.totalSubmissions);
    const latestSalesPos = positiveSharePct(latest, POSITIVE_SALES_BUCKETS, latest.totalSubmissions);
    const prevSalesPos = positiveSharePct(previous, POSITIVE_SALES_BUCKETS, previous.totalSubmissions);

    return {
      latestTrafficPos,
      prevTrafficPos,
      latestSalesPos,
      prevSalesPos,
      trafficChange: latestTrafficPos - prevTrafficPos,
      salesChange: latestSalesPos - prevSalesPos,
      latestSubmissions: latest.totalSubmissions,
      prevSubmissions: previous.totalSubmissions,
      submissionsChange: latest.totalSubmissions - previous.totalSubmissions,
    };
  }, [trend]);

  const maxTotal = useMemo(() => {
    return Math.max(...trend.map(t => t.totalSubmissions), 1);
  }, [trend]);

  if (isLoading) {
    return (
      <div className="ui-dashboard-surface p-4">
        <div className="flex items-center gap-2 text-sm text-[var(--wf-ink-muted)]">
          <BarChart3 className="h-4 w-4 animate-pulse" />
          Memuat tren…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="ui-dashboard-surface flex flex-wrap items-center gap-3 p-4">
        <AlertCircle className="h-4 w-4 shrink-0 text-red-700 dark:text-red-300" />
        <p className="flex-1 text-sm text-[var(--wf-ink)]">Grafik tren bulanan gagal dimuat. {error}</p>
        <Button type="button" variant="outline" onClick={() => { void refreshTrend(); }} className="min-h-11 sm:min-h-0">
          Coba lagi
        </Button>
      </div>
    );
  }

  if (trend.length === 0) return null;

  return (
    <div className="ui-dashboard-surface p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[var(--wf-accent)]" />
          <h3 className="text-sm font-bold text-[var(--wf-ink)]">
            Tren Bulanan
          </h3>
        </div>
        {stats && (
          <div className="flex items-center gap-4 text-[10px] text-[var(--wf-ink-muted)]">
            {stats.submissionsChange !== 0 && (
              <span>
                Isian: {stats.submissionsChange > 0 ? '+' : ''}{stats.submissionsChange}
                <span className="text-[var(--wf-ink-muted)]"> dibanding bulan lalu</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Stat highlights */}
      {stats && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TrendStat
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            label="Isian bulan ini"
            value={stats.latestSubmissions}
            change={stats.submissionsChange}
            changeLabel="dibanding bulan lalu"
          />
          <TrendStat
            icon={<TrendingUp className="h-3.5 w-3.5" />}
            label="Kunjungan naik"
            value={`${stats.latestTrafficPos}%`}
            change={stats.trafficChange}
            changeLabel="poin persentase dari bulan lalu"
          />
          <TrendStat
            icon={<DollarSign className="h-3.5 w-3.5" />}
            label="Penjualan naik"
            value={`${stats.latestSalesPos}%`}
            change={stats.salesChange}
            changeLabel="poin persentase dari bulan lalu"
          />
        </div>
      )}

      {/* Bar chart — last 12 months */}
      <div className="flex items-end justify-between gap-0.5 overflow-x-auto pb-1">
        {trend.map(t => (
          <TrendBar
            key={t.period}
            label={t.period}
            total={t.totalSubmissions}
            v2={t.v2Count}
            v3={t.v3Count}
            maxTotal={maxTotal}
          />
        ))}
      </div>

      {/* Legend */}
      <div className="mt-3 flex items-center gap-4 text-[10px] text-[var(--wf-ink-muted)]">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-400" />
          v2 (Rating)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--wf-accent)]" />
          v3 (Publik)
        </span>
      </div>
    </div>
  );
}

function TrendStat({
  icon,
  label,
  value,
  change,
  changeLabel,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  change: number;
  changeLabel: string;
}) {
  return (
    <div className="rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board-2)] px-3 py-2">
      <div className="flex items-center gap-1.5 text-[var(--wf-accent)]">
        {icon}
        <span className="text-[10px] text-[var(--wf-ink-muted)]">{label}</span>
      </div>
      <p className="mt-0.5 text-base font-bold text-[var(--wf-ink)]">{value}</p>
      {change !== 0 && (
        <p className={`text-[10px] ${change > 0 ? 'text-[var(--wf-live)]' : 'text-red-700 dark:text-red-300'}`}>
          {change > 0 ? '+' : ''}{change} {changeLabel}
        </p>
      )}
      {change === 0 && (
        <p className="text-[10px] text-[var(--wf-ink-muted)]">Sama {changeLabel}</p>
      )}
    </div>
  );
}
