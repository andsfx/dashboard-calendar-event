import { useState, useEffect, useCallback, useRef } from 'react';
import {
  TenantEventSurvey,
  TenantSurveyFormData,
  TenantSurveyAnalytics,
  TenantSurveyMonthlyTrend,
  DuplicateCheckResult,
} from '../types';
import {
  fetchTenantSurveys,
  createTenantSurvey,
  updateTenantSurvey,
  submitTenantSurvey,
  reviewTenantSurvey,
  reopenTenantSurvey,
  deleteTenantSurvey,
  fetchTenantSurveyAnalytics,
  fetchTenantSurveyMonthlyTrend,
  checkTenantSurveyDuplicate,
  fetchPublicTenantSurveyResults,
  fetchPublicTenantSurveyMonthlyTrend,
} from '../utils/domainApi';

/**
 * useTenantSurveys — manages tenant (EO) self-assessment surveys.
 *
 * Provides CRUD, submit, review, analytics, and polling sync.
 * Follows the same pattern as useEvents for consistency.
 *
 * @param eventId optional event filter
 * @param opts.publicMode use rate-limited public results API (no login, no polling list)
 */
export function useTenantSurveys(
  eventId?: string,
  opts?: { publicMode?: boolean },
) {
  const publicMode = !!opts?.publicMode;
  const [surveys, setSurveys] = useState<TenantEventSurvey[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Kegagalan refresh latar (polling/visibility) setelah fetch pertama yang
  // berhasil (apa pun isinya, termasuk []): peringatan non-blocking, data
  // terakhir tetap tampil.
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  // Epoch request: polling/visibility refresh yang lebih baru menang, respons
  // lama dibuang agar tidak menimpa data terbaru.
  const requestEpochRef = useRef(0);
  // Mutasi yang sedang berjalan: refresh silent ditunda agar tidak menimpa
  // optimistic/baru-saja-baris dengan daftar lama.
  const inFlightMutationsRef = useRef(0);

  // ─── Fetch surveys ─────────────────────────────────────────────
  const refreshSurveys = useCallback(async (opts?: { silent?: boolean }) => {
    if (opts?.silent && inFlightMutationsRef.current > 0) return;
    requestEpochRef.current += 1;
    const epoch = requestEpochRef.current;
    if (!opts?.silent) setIsLoading(true);
    if (!opts?.silent) {
      setError(null);
      setRefreshError(null);
    }
    try {
      const data = publicMode
        ? await fetchPublicTenantSurveyResults(eventId)
        : await fetchTenantSurveys(eventId);
      if (epoch !== requestEpochRef.current || (opts?.silent && inFlightMutationsRef.current > 0)) return;
      hasLoadedRef.current = true;
      setSurveys(data);
      setError(null);
      setRefreshError(null);
    } catch (err) {
      if (epoch !== requestEpochRef.current) return;
      console.error('Fetch tenant surveys error:', err);
      const msg = err instanceof Error && err.message
        ? err.message
        : 'Gagal memuat survei tenant.';
      if (opts?.silent && hasLoadedRef.current) setRefreshError(msg);
      else setError(msg);
    } finally {
      if (epoch === requestEpochRef.current) setIsLoading(false);
    }
  }, [eventId, publicMode]);

  useEffect(() => {
    refreshSurveys();
  }, [refreshSurveys]);

  // ─── Polling 60s (auth only; publicMode skip list poll) ────────
  useEffect(() => {
    if (publicMode) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      refreshSurveys({ silent: true });
    }, 60_000);

    // Interval tetap 60 s; saat tab kembali terlihat, jangan tunggu tick —
    // sekali refresh agar daftar tidak basi.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshSurveys({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshSurveys, publicMode]);

  // ─── CRUD operations ──────────────────────────────────────────
  // Setiap mutasi mematikan in-flight refresh (epoch) dan menahan polling
  // sampai selesai, supaya respons fetch lama tidak menimpa hasil mutasi.
  const runMutation = useCallback(async <T>(mutate: () => Promise<T>): Promise<T> => {
    requestEpochRef.current += 1;
    inFlightMutationsRef.current += 1;
    try {
      return await mutate();
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  }, []);

  const createSurvey = useCallback(async (formData: TenantSurveyFormData): Promise<TenantEventSurvey> => {
    const survey = await runMutation(() => createTenantSurvey(formData));
    setSurveys(prev => [survey, ...prev]);
    return survey;
  }, [runMutation]);

  const editSurvey = useCallback(async (
    id: string,
    updates: Partial<TenantSurveyFormData> & { status?: TenantEventSurvey['status'] },
  ): Promise<TenantEventSurvey> => {
    const updated = await runMutation(() => updateTenantSurvey(id, updates));
    setSurveys(prev => prev.map(s => s.id === id ? updated : s));
    return updated;
  }, [runMutation]);

  const submit = useCallback(async (id: string): Promise<TenantEventSurvey> => {
    const submitted = await runMutation(() => submitTenantSurvey(id));
    setSurveys(prev => prev.map(s => s.id === id ? submitted : s));
    return submitted;
  }, [runMutation]);

  const review = useCallback(async (id: string, reviewNotes = ''): Promise<TenantEventSurvey> => {
    const reviewed = await runMutation(() => reviewTenantSurvey(id, reviewNotes));
    setSurveys(prev => prev.map(s => s.id === id ? reviewed : s));
    return reviewed;
  }, [runMutation]);

  const reopen = useCallback(async (id: string): Promise<TenantEventSurvey> => {
    const reopened = await runMutation(() => reopenTenantSurvey(id));
    setSurveys(prev => prev.map(s => s.id === id ? reopened : s));
    return reopened;
  }, [runMutation]);

  const remove = useCallback(async (id: string): Promise<void> => {
    await runMutation(() => deleteTenantSurvey(id));
    setSurveys(prev => prev.filter(s => s.id !== id));
  }, [runMutation]);

  return {
    surveys,
    isLoading,
    error,
    refreshError,
    refreshSurveys,
    createSurvey,
    editSurvey,
    submit,
    review,
  reopen,
  remove,
  };
}

/**
 * useTenantSurveyAnalytics — fetches aggregated tenant survey analytics
 * with polling auto-refresh on data changes.
 */
export function useTenantSurveyAnalytics(eventId?: string | null, opts?: { enabled?: boolean }) {
  // `enabled: false` = pemanggil tahu role-nya tak punya akses (EO di
  // /tenant/analytics selalu 403) — jangan fetch, jangan polling.
  const enabled = opts?.enabled ?? true;
  const [analytics, setAnalytics] = useState<TenantSurveyAnalytics[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestEpochRef = useRef(0);

  const refreshAnalytics = useCallback(async (opts?: { silent?: boolean }) => {
    if (!enabled) return;
    requestEpochRef.current += 1;
    const epoch = requestEpochRef.current;
    if (!opts?.silent) setIsLoading(true);
    setError(null);
    try {
      const data = await fetchTenantSurveyAnalytics(
        eventId ? { eventId } : {},
      );
      if (epoch !== requestEpochRef.current) return;
      setAnalytics(data as TenantSurveyAnalytics[]);
    } catch (err) {
      if (epoch !== requestEpochRef.current) return;
      console.error('Fetch tenant analytics error:', err);
      setError('Gagal memuat analitik tenant.');
    } finally {
      if (epoch === requestEpochRef.current) setIsLoading(false);
    }
  }, [eventId, enabled]);

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    refreshAnalytics();
  }, [enabled, refreshAnalytics]);

  // Opsi B: polling 60s — pengganti channel Realtime (analytics selalu poll).
  useEffect(() => {
    if (!enabled) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      refreshAnalytics({ silent: true });
    }, 60_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshAnalytics({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshAnalytics, enabled]);

  return { analytics, isLoading, error, refreshAnalytics };
}

/**
 * useTenantSurveyMonthlyTrend — fetches monthly aggregated trend data
 * for the last 12 months. Used for the trend chart in analytics tab.
 */
export function useTenantSurveyMonthlyTrend(
  eventId?: string | null,
  opts?: { publicMode?: boolean },
) {
  const publicMode = !!opts?.publicMode;
  const [trend, setTrend] = useState<TenantSurveyMonthlyTrend[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const epochRef = useRef(0);

  const refreshTrend = useCallback(async () => {
    const epoch = ++epochRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const data = publicMode
        ? await fetchPublicTenantSurveyMonthlyTrend(eventId ?? undefined)
        : await fetchTenantSurveyMonthlyTrend(eventId ?? undefined);
      if (epoch !== epochRef.current) return;
      setTrend(data);
    } catch (err) {
      if (epoch !== epochRef.current) return;
      console.error('Fetch monthly trend error:', err);
      setError('Gagal memuat tren bulanan.');
    } finally {
      if (epoch === epochRef.current) setIsLoading(false);
    }
  }, [eventId, publicMode]);

  useEffect(() => {
    refreshTrend();
  }, [refreshTrend]);

  return { trend, isLoading, error, refreshTrend };
}

/**
 * useTenantSurveyDuplicate — checks if a tenant has already submitted
 * a survey for a specific event. Used by the form to show a
 * duplicate-submission state before allowing a new submission.
 */
export function useTenantSurveyDuplicate(eventId: string | null, tenantUserId: string | null) {
  const [duplicate, setDuplicate] = useState<DuplicateCheckResult>({ alreadySubmitted: false });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const epochRef = useRef(0);

  const checkDuplicate = useCallback(async () => {
    const epoch = ++epochRef.current;
    if (!eventId || !tenantUserId) {
      setDuplicate({ alreadySubmitted: false });
      setError(null);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await checkTenantSurveyDuplicate(eventId, tenantUserId);
      if (epoch !== epochRef.current) return;
      setDuplicate(result);
    } catch (err) {
      if (epoch !== epochRef.current) return;
      console.error('Duplicate check error:', err);
      setError('Gagal memeriksa status survei.');
    } finally {
      if (epoch === epochRef.current) setIsLoading(false);
    }
  }, [eventId, tenantUserId]);

  useEffect(() => {
    checkDuplicate();
  }, [checkDuplicate]);

  return { duplicate, isLoading, error, recheckDuplicate: checkDuplicate };
}
