import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { EventItem, EventStatus, AnnualTheme, HolidayItem } from '../types';
import { sortEvents, recalculateStatuses, getStatus } from '../utils/eventUtils';
import { fetchEvents, fetchAdminEvents, fetchThemesAndHolidays, createEvent as apiCreate, updateEvent as apiUpdate, setEventVisibility as apiSetVisibility, deleteEvent as apiDelete, createAnnualTheme as apiCreateTheme, updateAnnualTheme as apiUpdateTheme, deleteAnnualTheme as apiDeleteTheme, batchCreateEvents as apiBatchCreate, deleteRecurringSeries as apiDeleteSeries } from '../utils/domainApi';
import { AdminError, toAdminError } from '../lib/adminError';

function normalizeEvent(ev: EventItem): EventItem {
  const normalized = recalculateStatuses([ev])[0];
  if (!normalized) {
    return ev;
  }
  return normalized;
}

export function useEvents(options?: { realtime?: boolean; includeHidden?: boolean; enabled?: boolean }) {
  const realtimeEnabled = options?.realtime ?? true;
  // `includeHidden` = pemakai boleh melihat jadwal internal (admin/superadmin/demo).
  // Hanya mereka yang membaca channel admin (`listEvents`, termasuk event
  // tersembunyi); pengunjung publik tetap membaca GET /events tanpa draft.
  const includeHidden = options?.includeHidden ?? false;
  // `enabled: false` menahan fetch sampai jawaban sesi diketahui. Tanpa ini,
  // dashboard sempat membaca GET /events publik selama /auth/me masih terbang
  // (includeHidden masih false) — persis pencampuran kanal yang dilarang.
  const enabled = options?.enabled ?? true;
  const [events, setEvents] = useState<EventItem[]>([]);
  const [annualThemes, setThemes] = useState<AnnualTheme[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<EventStatus | 'Semua'>('upcoming');
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [activePriority, setActivePriority] = useState('Semua');
  const [activeMonth, setActiveMonth] = useState('Semua');
  const [lastError, setLastError] = useState<AdminError | null>(null);
  // Salinan sinkron dari `lastError` untuk pemanggil yang butuh pesan tepat
  // setelah mutasi gagal (toast di useEventHandlers). State React belum tentu
  // sudah ter-render saat promise `addEvent/updateEvent` selesai dengan `false`.
  const lastErrorRef = useRef<AdminError | null>(null);
  const clearLastError = useCallback(() => {
    lastErrorRef.current = null;
    setLastError(null);
  }, []);
  const getLastError = useCallback(() => lastErrorRef.current, []);
  // Data lokal mungkin sudah tidak sinkron setelah refresh gagal (mis. mutasi
  // sukses 200 tetapi daftar tidak bisa dimuat ulang). Dipakai UI untuk
  // menampilkan ajakan "muat ulang", bukan untuk rollback.
  const [needsRefresh, setNeedsRefresh] = useState(false);
  // Epoch request: respons lama (polling/visibility) tidak boleh menimpa data
  // dari request yang lebih baru atau mutasi optimistik yang sedang berjalan.
  const requestEpochRef = useRef(0);
  const inFlightMutationsRef = useRef(0);
  // Nomor mutasi per-id: rollback hanya boleh terjadi bila tidak ada mutasi
  // lebih baru untuk baris yang sama (mencegah snapshot lama menimpa hasil baru).
  const mutationSeqRef = useRef<Map<string, number>>(new Map());

  /**
   * Permukaan error tunggal untuk kegagalan muat/mutasi. `lastError.message`
   * adalah pesan server apa adanya (mis. 400 validasi, 500) — tanpa ini toast
   * pemanggil hanya berkata "Perubahan belum tersimpan" dan penyebabnya hilang.
   */
  const reportError = useCallback((err: unknown, context: string) => {
    const ae = toAdminError(err);
    lastErrorRef.current = ae;
    setLastError(ae);
    if (ae.kind === 'Conflict') setError('Data berubah di server. Muat ulang lalu coba lagi.');
    else if (ae.kind === 'Unauthorized' || ae.kind === 'Forbidden') setError('Sesi berakhir. Masuk ulang untuk menyimpan perubahan.');
    else if (ae.kind === 'Network') setError('Koneksi ke server terputus. Periksa internet kamu, lalu coba lagi.');
    else setError(ae.message || 'Perubahan belum tersimpan. Coba simpan lagi.');
    console.error(context, err);
  }, []);

  const refreshEvents = useCallback(async (opts?: { silent?: boolean }) => {
    if (!enabled) return;
    if (opts?.silent && inFlightMutationsRef.current > 0) return;
    requestEpochRef.current += 1;
    const epoch = requestEpochRef.current;
    if (!opts?.silent) setIsLoading(true);
    try {
      // Dashboard (includeHidden) memakai channel admin untuk daftar event dan
      // TIDAK menyentuh GET /events publik — dua kanal tetap terpisah.
      if (includeHidden) {
        try {
          const [adminEvents, meta] = await Promise.all([
            fetchAdminEvents(),
            fetchThemesAndHolidays(),
          ]);
          if (epoch !== requestEpochRef.current || (opts?.silent && inFlightMutationsRef.current > 0)) return;
          setError(null);
          setEvents(recalculateStatuses(adminEvents));
          setThemes(meta.themes);
          setHolidays(meta.holidays);
          setNeedsRefresh(false);
          return;
        } catch (err) {
          if (epoch !== requestEpochRef.current) return;
          const ae = toAdminError(err);
          // Fallback ke kanal publik HANYA untuk kegagalan bentuk kontrak
          // (aksi `listEvents` belum ada di API lama, 404, dsb). 401/403 =
          // sesi bermasalah → serahkan ke penanganan sesi (`useAuth` lewat
          // `onUnauthorized`), dan 5xx/jaringan = server bermasalah → tampilkan
          // error. Menelan keduanya membuat dashboard tampil "seperti publik".
          if (ae.kind === 'Unauthorized' || ae.kind === 'Forbidden') {
            setLastError(ae);
            setError('Sesi berakhir. Masuk ulang untuk melihat jadwal internal.');
            return;
          }
          if (ae.kind === 'ServerError' || ae.kind === 'Network') {
            setLastError(ae);
            setError(ae.kind === 'Network'
              ? 'Koneksi ke server terputus. Periksa internet kamu, lalu coba lagi.'
              : 'Jadwal internal belum termuat. Muat ulang halaman ini.');
            return;
          }
          const isMissingAction = ae.kind === 'NotFound'
            || /aksi tidak dikenal|unknown action/i.test(ae.message);
          if (!isMissingAction) {
            setLastError(ae);
            setError('Jadwal internal belum termuat. Muat ulang halaman ini.');
            return;
          }
          // SPA (Vercel, auto-deploy) dan API (VPS, deploy manual) berversi
          // independen: API yang belum punya aksi `listEvents` membalas error.
          // Jangan biarkan dashboard kosong — turun ke kanal publik (tanpa
          // event tersembunyi) supaya jadwal tetap tampil.
          console.warn('listEvents gagal; fallback ke kanal publik.', err);
        }
      }
      const publicData = await fetchEvents();
      if (epoch !== requestEpochRef.current || (opts?.silent && inFlightMutationsRef.current > 0)) return;
      setError(null);
      setEvents(recalculateStatuses(publicData.events));
      setThemes(publicData.themes);
      setHolidays(publicData.holidays);
      setNeedsRefresh(false);
    } catch (err) {
      if (epoch !== requestEpochRef.current) return;
      console.error('Fetch error:', err);
      setError('Gagal memuat data event. Periksa koneksi, lalu coba lagi.');
      setNeedsRefresh(true);
    } finally {
      // Refresh awal yang tersusul refresh silent (visibility/poll) tetap harus
      // menutup skeleton — epoch sama berarti ini request terbaru yang selesai.
      if (epoch === requestEpochRef.current) setIsLoading(false);
    }
  }, [includeHidden, enabled]);

  // Load from REST API (VPS) — setelah sesi diketahui (lihat `enabled`).
  useEffect(() => {
    refreshEvents();
  }, [refreshEvents]);

  // Opsi B: polling debounced — pengganti channel Realtime (realtime dihapus
  // bersama supabase-js).
  // Polling 30s memanggil scheduleRefresh yang sama (debounce 400ms
  // mengkoaleskan burst perubahan, full re-fetch alih-alih row-level patch).
  // silent: true agar skeleton tidak berkedip + scroll/filter tidak reset;
  // jeda saat tab tersembunyi (visibilitychange) agar tidak buang kuota.
  useEffect(() => {
    if (!realtimeEnabled) return;
    let timer: number | undefined;
    const scheduleRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        refreshEvents({ silent: true });
      }, 400);
    };

    // Interval tetap 30 s (jangan diubah). Saat tab kembali terlihat, polling
    // berikutnya bisa masih jauh — refresh sekali di titik itu supaya data
    // tidak basi setelah pengguna berpindah tab. Epoch guard di `refreshEvents`
    // memastikan respons lama tidak menimpa hasil yang lebih baru.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshEvents({ silent: true });
    };

    const intervalId = setInterval(scheduleRefresh, 30_000);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimeout(timer);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshEvents, realtimeEnabled]);

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const months = useMemo(() => {
    const unique = [...new Set(events.map(e => e.month))];
    return ['Semua', ...unique];
  }, [events]);

  const categories = useMemo(() => {
    const unique = [...new Set(events.flatMap(e => e.categories))];
    return ['Semua', ...unique];
  }, [events]);

  const stats = useMemo(() => ({
    total: events.length,
    ongoing: events.filter(e => e.status === 'ongoing').length,
    upcoming: events.filter(e => e.status === 'upcoming').length,
    past: events.filter(e => e.status === 'past').length,
  }), [events]);

  const filteredEvents = useMemo(() => {
    let result = events;
    if (activeFilter !== 'Semua') result = result.filter(e => e.status === activeFilter);
    if (activeCategory !== 'Semua') result = result.filter(e => e.categories.includes(activeCategory));
    if (activePriority !== 'Semua') result = result.filter(e => e.priority === activePriority);
    if (activeMonth !== 'Semua') result = result.filter(e => e.month === activeMonth);
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase();
      result = result.filter(e =>
        e.acara.toLowerCase().includes(q) ||
        e.lokasi.toLowerCase().includes(q) ||
        e.eo.toLowerCase().includes(q) ||
        e.keterangan.toLowerCase().includes(q) ||
        e.categories.some(category => category.toLowerCase().includes(q))
      );
    }
    return sortEvents(result);
  }, [events, activeFilter, activeCategory, activePriority, activeMonth, debouncedSearch]);

  const addEvent = useCallback(async (ev: EventItem, overrideConflicts?: boolean): Promise<boolean> => {
    const tempId = ev.id;
    const normalizedEvent = normalizeEvent(ev);
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    setEvents(prev => [...prev, normalizedEvent]);
    try {
      const { id, rowIndex, ...apiData } = normalizedEvent;
      const created = await apiCreate(apiData, overrideConflicts ? { overrideConflicts } : undefined);
      setEvents(prev => prev.map(e => e.id === tempId ? { ...e, id: created.id || tempId, sheetRow: created.row } : e));
      return true;
    } catch (err) {
      reportError(err, 'Error adding event:');
      setEvents(prev => prev.filter(e => e.id !== tempId));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  }, [reportError]);

  const addRecurringEvents = useCallback(async (evs: EventItem[], overrideConflicts?: boolean): Promise<boolean> => {
    if (evs.length === 0) return false;
    const tempIds = evs.map(e => e.id);
    const normalizedEvents = evs.map(normalizeEvent);
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    setEvents(prev => [...prev, ...normalizedEvents]);
    try {
      const apiDataList = normalizedEvents.map(e => {
        const { id, rowIndex, ...apiData } = e;
        return apiData;
      });
      const { results } = await apiBatchCreate(apiDataList, overrideConflicts ? { overrideConflicts } : undefined);
      setEvents(prev => prev.map(e => {
        const idx = tempIds.indexOf(e.id);
        if (idx >= 0 && results[idx]) {
          return { ...e, id: results[idx].id || e.id, sheetRow: results[idx].row };
        }
        return e;
      }));
      return true;
    } catch (err) {
      reportError(err, 'Error adding recurring events:');
      setEvents(prev => prev.filter(e => !tempIds.includes(e.id)));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  }, [reportError]);

  const updateEvent = useCallback(async (ev: EventItem, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean): Promise<boolean> => {
    const prevEvent = events.find(e => e.id === ev.id);
    const normalizedEvent = normalizeEvent(ev);
    // Lifecycle eksplisit harus tercermin di state lokal sekarang juga, bukan
    // menunggu poll 30 detik: hide → kelompok "Internal", unhide → status
    // temporal. Tanpa ini, unhide tampak gagal walau DB sudah benar.
    const optimisticEvent: EventItem = lifecycle
      ? {
          ...normalizedEvent,
          status: lifecycle === 'draft'
            ? 'draft'
            : getStatus(normalizedEvent.dateStr, normalizedEvent.jam || '', normalizedEvent.dateEnd, normalizedEvent.dayTimeSlots),
        }
      : normalizedEvent;
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    const seq = (mutationSeqRef.current.get(ev.id) ?? 0) + 1;
    mutationSeqRef.current.set(ev.id, seq);
    setEvents(prev => prev.map(e => e.id === ev.id ? optimisticEvent : e));
    try {
      if (ev.id) {
        await apiUpdate(optimisticEvent as EventItem & { id: string }, lifecycle, overrideConflicts ? { overrideConflicts } : undefined);
      }
      return true;
    } catch (err) {
      reportError(err, 'Error updating event:');
      if (prevEvent && mutationSeqRef.current.get(ev.id) === seq) setEvents(prev => prev.map(e => e.id === ev.id ? prevEvent : e));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  }, [events, reportError]);

  /**
   * Sembunyikan/tampilkan event di halaman publik. Jalur eksplisit
   * (`setEventVisibility`) karena mapper umum hanya boleh menulis `'draft'`
   * (ADR 008). Optimistic: state lokal diubah dulu, dikembalikan bila gagal.
   */
  const setEventVisibility = useCallback(async (ev: EventItem, hidden: boolean): Promise<boolean> => {
    const prevEvent = events.find(e => e.id === ev.id);
    const nextStatus: EventStatus = hidden
      ? 'draft'
      : getStatus(ev.dateStr, ev.jam || '', ev.dateEnd, ev.dayTimeSlots);
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    const seq = (mutationSeqRef.current.get(ev.id) ?? 0) + 1;
    mutationSeqRef.current.set(ev.id, seq);
    setEvents(prev => prev.map(e => e.id === ev.id ? { ...e, status: nextStatus } : e));
    try {
      if (ev.id) {
        await apiSetVisibility(ev.id, hidden);
      }
      return true;
    } catch (err) {
      reportError(err, 'Error setting event visibility:');
      if (prevEvent && mutationSeqRef.current.get(ev.id) === seq) setEvents(prev => prev.map(e => e.id === ev.id ? prevEvent : e));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  }, [events, reportError]);

  const deleteEvent = useCallback(async (id: string): Promise<boolean> => {
    const target = events.find(e => e.id === id);
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    setEvents(prev => prev.filter(e => e.id !== id));
    if (!target?.id) {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
      return true;
    }

    // Tahap 1 — mutasi. Hanya kegagalan DI SINI yang boleh rollback.
    try {
      await apiDelete(target.id);
    } catch (err) {
      reportError(err, 'Error deleting event:');
      setEvents(prev => sortEvents([...prev, target]));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }

    // Tahap 2 — sinkronisasi daftar. Baris sudah hilang di server (200); kalau
    // refresh gagal, JANGAN rollback (itu menghidupkan kembali baris yang sudah
    // terhapus dan memunculkan "Gagal menghapus"). `refreshEvents` menandai
    // `needsRefresh` saat fetch-nya gagal.
    await refreshEvents({ silent: true });
    return true;
  }, [events, refreshEvents, reportError]);

  const deleteRecurringSeries = useCallback(async (groupId: string): Promise<boolean> => {
    const targets = events.filter(e => e.recurrenceGroupId === groupId);
    inFlightMutationsRef.current += 1;
    requestEpochRef.current += 1;
    setEvents(prev => prev.filter(e => e.recurrenceGroupId !== groupId));

    // Sama seperti deleteEvent: rollback hanya untuk kegagalan mutasi.
    try {
      await apiDeleteSeries(groupId);
    } catch (err) {
      reportError(err, 'Error deleting recurring series:');
      setEvents(prev => sortEvents([...prev, ...targets]));
      return false;
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }

    await refreshEvents({ silent: true });
    return true;
  }, [events, refreshEvents, reportError]);

  const addTheme = useCallback(async (theme: AnnualTheme): Promise<boolean> => {
    try {
      await apiCreateTheme({
        name: theme.name,
        dateStart: theme.dateStart,
        dateEnd: theme.dateEnd,
        color: theme.color,
      });
      await refreshEvents();
      return true;
    } catch (err) {
      reportError(err, 'Error adding annual theme:');
      return false;
    }
  }, [refreshEvents, reportError]);

  const updateTheme = useCallback(async (theme: AnnualTheme): Promise<boolean> => {
    if (!theme.id) return false;
    try {
      await apiUpdateTheme(theme as AnnualTheme & { id: string });
      await refreshEvents();
      return true;
    } catch (err) {
      reportError(err, 'Error updating annual theme:');
      return false;
    }
  }, [refreshEvents, reportError]);

  const deleteTheme = useCallback(async (themeRef: string | number): Promise<boolean> => {
    try {
      const id = typeof themeRef === 'string'
        ? themeRef
        : (annualThemes.find(theme => theme.sheetRow === themeRef)?.id || '');
      if (!id) return false;
      await apiDeleteTheme(id);
      await refreshEvents();
      return true;
    } catch (err) {
      reportError(err, 'Error deleting annual theme:');
      return false;
    }
  }, [annualThemes, refreshEvents, reportError]);

  return {
    events,
    filteredEvents,
    stats,
    months,
    categories,
    annualThemes,
    holidays,
    isLoading,
    error,
    lastError,
    getLastError,
    clearLastError,
    needsRefresh,
    searchQuery, setSearchQuery,
    activeFilter, setActiveFilter,
    activeCategory, setActiveCategory,
    activePriority, setActivePriority,
    activeMonth, setActiveMonth,
    addEvent, addRecurringEvents, updateEvent, setEventVisibility, deleteEvent, deleteRecurringSeries,
    addTheme, updateTheme, deleteTheme,
    refreshEvents,
  };
}
