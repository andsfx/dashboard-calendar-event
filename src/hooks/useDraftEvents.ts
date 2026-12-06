import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DraftEventItem } from '../types';
import {
  fetchDraftEvents,
  createDraftEvent as apiCreateDraft,
  updateDraftEvent as apiUpdateDraft,
  deleteDraftEvent as apiDeleteDraft,
  publishDraftEvent as apiPublishDraft,
  restoreDraftEvent as apiRestoreDraft,
} from '../utils/domainApi';
import { canPublishDraft, sortDraftActive, sortDraftHistory } from '../utils/draftUtils';

export function useDraftEvents(enabled = false) {
  const [draftEvents, setDraftEvents] = useState<DraftEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  // Ref mendampingi state: handler UI memanggil getMutationError() tepat
  // setelah `await mutate()` gagal, saat closure render lama masih memegang
  // nilai sebelum kegagalan. Ref selalu berisi pesan terbaru.
  const mutationErrorRef = useRef<string | null>(null);
  const reportMutationError = useCallback((message: string) => {
    mutationErrorRef.current = message;
    setMutationError(message);
  }, []);

  const refreshDrafts = useCallback(async (opts?: { silent?: boolean }) => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    if (!opts?.silent) setIsLoading(true);
    setError(null);
    mutationErrorRef.current = null;
    setMutationError(null);
    try {
      const drafts = await fetchDraftEvents();
      setDraftEvents(drafts);
    } catch (err) {
      console.error('Draft fetch error:', err);
      setError('Gagal memuat draf event.');
    } finally {
      if (!opts?.silent) setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setDraftEvents([]);
      setError(null);
      setIsLoading(false);
      return;
    }
    refreshDrafts();
  }, [enabled, refreshDrafts]);

  // Opsi B: polling 60s — pengganti channel Realtime (realtime dihapus
  // bersama supabase-js).
  // Auto-refresh on draft changes via interval (enabled hanya saat mount).
  useEffect(() => {
    if (!enabled) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      refreshDrafts({ silent: true });
    }, 60_000);

    return () => {
      clearInterval(intervalId);
    };
  }, [enabled, refreshDrafts]);

  const activeDrafts = useMemo(
    () => draftEvents
      .filter(draft => !draft.published && !draft.deleted && (draft.progress === 'draft' || draft.progress === 'confirm'))
      .sort(sortDraftActive),
    [draftEvents]
  );

  const draftHistory = useMemo(
    () => draftEvents
      .filter(draft => draft.published || draft.deleted || draft.progress === 'cancel')
      .sort(sortDraftHistory),
    [draftEvents]
  );

  const addDraft = useCallback(async (draft: DraftEventItem): Promise<boolean> => {
    const tempId = draft.id;
    setDraftEvents(prev => [draft, ...prev]);
    try {
      const { id, sheetRow, rowIndex, published, publishedAt, deleted, deletedAt, ...apiData } = draft;
      const created = await apiCreateDraft(apiData);
      setDraftEvents(prev => prev.map(item => item.id === tempId ? { ...item, id: created.id || tempId, sheetRow: created.row } : item));
      return true;
    } catch (err) {
      console.error('Error adding draft:', err);
      reportMutationError(err instanceof Error ? err.message : 'Gagal menambahkan draf.');
      setDraftEvents(prev => prev.filter(item => item.id !== tempId));
      return false;
    }
  }, []);

  const updateDraft = useCallback(async (draft: DraftEventItem): Promise<boolean> => {
    const previous = draftEvents.find(item => item.id === draft.id);
    setDraftEvents(prev => prev.map(item => item.id === draft.id ? draft : item));
    if (!draft.id) return true;

    // Flag lifecycle hanya boleh berubah lewat publish/delete/restore. Buang
    // di sini juga (bukan hanya di mapper) supaya objek apa pun yang disebar
    // pemanggil — mis. `{ ...draft, progress }` — tidak mengirimnya walau
    // suatu saat mapper berubah. State lokal tetap memakai objek penuh.
    const { published: _published, publishedAt: _publishedAt, deleted: _deleted, deletedAt: _deletedAt, ...content } = draft;
    try {
      await apiUpdateDraft(content as DraftEventItem & { id: string });
      return true;
    } catch (err) {
      console.error('Error updating draft:', err);
      reportMutationError(err instanceof Error ? err.message : 'Gagal memperbarui draf.');
      if (previous) {
        setDraftEvents(prev => prev.map(item => item.id === draft.id ? previous : item));
      }
      return false;
    }
  }, [draftEvents]);

  const deleteDraft = useCallback(async (id: string): Promise<boolean> => {
    const target = draftEvents.find(item => item.id === id);
    if (!target) return false;

    const deletedAt = new Date().toISOString();
    const deletedNote = `Dihapus admin pada ${new Date(deletedAt).toLocaleString('id-ID')}`;
    const nextTarget: DraftEventItem = {
      ...target,
      progress: 'cancel',
      deleted: true,
      deletedAt,
      internalNote: target.internalNote ? `${target.internalNote} | ${deletedNote}` : deletedNote,
    };

    setDraftEvents(prev => prev.map(item => item.id === id ? nextTarget : item));
    if (!target?.id) return true;

    try {
      await apiDeleteDraft(target.id);
      return true;
    } catch (err) {
      console.error('Error deleting draft:', err);
      reportMutationError(err instanceof Error ? err.message : 'Gagal memindahkan draf ke Riwayat.');
      setDraftEvents(prev => prev.map(item => item.id === id ? target : item));
      return false;
    }
  }, [draftEvents]);

  const publishDraft = useCallback(async (id: string): Promise<boolean> => {
    const target = draftEvents.find(item => item.id === id);
    if (!target?.id) return false;
    if (!canPublishDraft(target)) return false;

    try {
      await apiPublishDraft(target.id);
      const publishedAt = new Date().toISOString();
      setDraftEvents(prev => prev.map(item => item.id === id ? {
        ...item,
        progress: 'confirm',
        published: true,
        publishedAt,
        deleted: false,
        deletedAt: '',
      } : item));
      return true;
    } catch (err) {
      console.error('Error publishing draft:', err);
      reportMutationError(err instanceof Error ? err.message : 'Gagal menerbitkan draf.');
      return false;
    }
  }, [draftEvents]);

  const restoreDraft = useCallback(async (id: string): Promise<boolean> => {
    const target = draftEvents.find(item => item.id === id);
    if (!target?.id || target.published) return false;

    const restoredAt = new Date().toLocaleString('id-ID');
    const restoredNote = `Dipulihkan admin pada ${restoredAt}`;
    const restoredDraft: DraftEventItem = {
      ...target,
      progress: 'draft',
      deleted: false,
      deletedAt: '',
      internalNote: target.internalNote ? `${target.internalNote} | ${restoredNote}` : restoredNote,
    };

    setDraftEvents(prev => prev.map(item => item.id === id ? restoredDraft : item));

    try {
      await apiRestoreDraft(target.id);
      return true;
    } catch (err) {
      console.error('Error restoring draft:', err);
      reportMutationError(err instanceof Error ? err.message : 'Gagal memulihkan draf.');
      setDraftEvents(prev => prev.map(item => item.id === id ? target : item));
      return false;
    }
  }, [draftEvents]);

  return {
    draftEvents,
    activeDrafts,
    draftHistory,
    isLoading,
    error,
    mutationError,
    // Handler UI membaca pesan terakhir SETELAH await gagal — ref tidak
    // mungkin di sini (state), jadi sediakan accessor terkini via closure.
    getMutationError: () => mutationErrorRef.current,
    refreshDrafts,
    addDraft,
    updateDraft,
    deleteDraft,
    publishDraft,
    restoreDraft,
  };
}
