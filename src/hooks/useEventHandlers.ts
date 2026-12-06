import { useState, useCallback } from 'react';
import type { ConfirmOptions } from '../components/modals/ConfirmDialog';
import type { AdminError } from '../lib/adminError';
import { EventItem, ToastMessage } from '../types';
import { createId } from '../utils/eventUtils';

type ShowToast = (type: ToastMessage['type'], title: string, message: string) => void;

export type EventHandlersDeps = {
  showToast: ShowToast;
  eventsLength: number;
  /** Pesan error terakhir (mis. 400 bentrok area) dari useEvents. */
  getLastError: () => AdminError | null;
  addEvent: (event: EventItem, overrideConflicts?: boolean) => Promise<boolean>;
  updateEvent: (event: EventItem, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => Promise<boolean>;
  setEventVisibility: (event: EventItem, hidden: boolean) => Promise<boolean>;
  deleteEvent: (id: string) => Promise<boolean>;
  addRecurringEvents: (events: EventItem[], overrideConflicts?: boolean) => Promise<boolean>;
  deleteRecurringSeries: (groupId: string) => Promise<boolean>;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
};

export interface EventHandlersResult {
  showCrudModal: boolean;
  setShowCrudModal: (v: boolean) => void;
  showDeleteModal: boolean;
  setShowDeleteModal: (v: boolean) => void;
  showDetailModal: boolean;
  setShowDetailModal: (v: boolean) => void;
  editingEvent: EventItem | null;
  setEditingEvent: (v: EventItem | null) => void;
  deletingEvent: EventItem | null;
  setDeletingEvent: (v: EventItem | null) => void;
  detailEvent: EventItem | null;
  setDetailEvent: (v: EventItem | null) => void;
  initialEventData: Partial<EventItem> | null;
  setInitialEventData: (v: Partial<EventItem> | null) => void;
  handleAddNew: () => void;
  handleEdit: (ev: EventItem) => void;
  handleSave: (data: Partial<EventItem>, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => Promise<boolean>;
  handleSaveBatch: (evs: EventItem[], overrideConflicts?: boolean) => Promise<boolean>;
  handleDeleteClick: (ev: EventItem) => void;
  handleDeleteConfirm: () => Promise<boolean>;
  handleDeleteSeries: (groupId: string) => Promise<boolean>;
  handleDetailClick: (ev: EventItem) => void;
  /** Sembunyikan/tampilkan event di halaman publik (flag lifecycle `draft`). */
  handleToggleVisibility: (ev: EventItem) => Promise<boolean>;
}

export function useEventHandlers(deps: EventHandlersDeps): EventHandlersResult {
  const { showToast, eventsLength, getLastError, addEvent, updateEvent, setEventVisibility, deleteEvent, addRecurringEvents, deleteRecurringSeries, confirm } = deps;

  const [showCrudModal, setShowCrudModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<EventItem | null>(null);
  const [detailEvent, setDetailEvent] = useState<EventItem | null>(null);
  const [initialEventData, setInitialEventData] = useState<Partial<EventItem> | null>(null);

  const handleAddNew = useCallback(() => {
    setEditingEvent(null);
    setInitialEventData(null);
    setShowCrudModal(true);
  }, []);

  const handleEdit = useCallback((ev: EventItem) => {
    setEditingEvent(ev);
    setShowCrudModal(true);
  }, []);

  const handleSave = useCallback(async (data: Partial<EventItem>, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => {
    let success = false;
    if (editingEvent) {
      success = await updateEvent({ ...editingEvent, ...data } as EventItem, lifecycle, overrideConflicts);
      if (success) showToast('success', 'Berhasil diperbarui!', `"${data.acara}" telah diperbarui.`);
      else showToast('error', 'Gagal memperbarui', getLastError()?.message || 'Perubahan belum tersimpan. Silakan coba lagi.');
    } else {
      const newEv: EventItem = { ...data as EventItem, id: createId(), rowIndex: eventsLength + 1 };
      success = await addEvent(newEv, overrideConflicts);
      if (success) showToast('success', 'Acara ditambahkan!', `"${data.acara}" berhasil ditambahkan.`);
      else showToast('error', 'Gagal menambahkan', getLastError()?.message || 'Acara belum tersimpan. Silakan periksa koneksi lalu coba lagi.');
    }
    if (success) {
      setShowCrudModal(false);
      setEditingEvent(null);
      setInitialEventData(null);
    }
    return success;
  }, [editingEvent, eventsLength, addEvent, updateEvent, showToast, getLastError]);

  const handleSaveBatch = useCallback(async (evs: EventItem[], overrideConflicts?: boolean) => {
    const success = await addRecurringEvents(evs, overrideConflicts);
    if (success) showToast('success', 'Acara reguler ditambahkan!', `${evs.length} event berhasil dibuat.`);
    else showToast('error', 'Gagal menambahkan', getLastError()?.message || 'Acara reguler belum tersimpan. Coba lagi.');
    if (success) { setShowCrudModal(false); setEditingEvent(null); setInitialEventData(null); }
    return success;
  }, [addRecurringEvents, showToast, getLastError]);

  const handleDeleteClick = useCallback((ev: EventItem) => {
    setDeletingEvent(ev);
    setShowDeleteModal(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingEvent) return false;
    const success = await deleteEvent(deletingEvent.id);
    if (success) showToast('success', 'Acara dihapus!', `"${deletingEvent.acara}" telah dihapus.`);
    setDeletingEvent(null);
    setShowDeleteModal(false);
    if (!success) showToast('error', 'Gagal menghapus', 'Acara belum berhasil dihapus.');
    return success;
  }, [deletingEvent, deleteEvent, showToast]);

  const handleDeleteSeries = useCallback(async (groupId: string) => {
    const ok = await confirm({
      title: 'Hapus seluruh rangkaian?',
      message: 'Seluruh event dalam rangkaian ini akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: 'Hapus semua',
    });
    if (!ok) return false;
    const success = await deleteRecurringSeries(groupId);
    if (success) showToast('success', 'Rangkaian dihapus!', 'Seluruh event dalam rangkaian telah dihapus.');
    else showToast('error', 'Gagal menghapus', 'Rangkaian belum berhasil dihapus.');
    setShowDetailModal(false);
    setDetailEvent(null);
    return success;
  }, [confirm, deleteRecurringSeries, showToast]);

  const handleDetailClick = useCallback((ev: EventItem) => {
    setDetailEvent(ev);
    setShowDetailModal(true);
  }, []);

  // Sembunyikan / tampilkan event di halaman publik. Gerbangnya flag lifecycle
  // kolom `status`, ditulis lewat jalur eksplisit `setEventVisibility` — mapper
  // umum sengaja hanya mengirim 'draft' (ADR 008).
  const handleToggleVisibility = useCallback(async (ev: EventItem) => {
    const hide = ev.status !== 'draft';
    const success = await setEventVisibility(ev, hide);
    if (success) {
      showToast(
        'success',
        hide ? 'Disembunyikan dari halaman publik' : 'Tampil di halaman publik',
        hide
          ? `"${ev.acara}" tidak lagi muncul di halaman publik.`
          : `"${ev.acara}" kembali muncul di halaman publik.`,
      );
    } else {
      showToast(
        'error',
        hide ? 'Gagal menyembunyikan dari halaman publik' : 'Gagal menampilkan di halaman publik',
        `"${ev.acara}" masih seperti sebelumnya. Silakan coba lagi.`,
      );
    }
    return success;
  }, [setEventVisibility, showToast]);

  return {
    showCrudModal, setShowCrudModal,
    showDeleteModal, setShowDeleteModal,
    showDetailModal, setShowDetailModal,
    editingEvent, setEditingEvent,
    deletingEvent, setDeletingEvent,
    detailEvent, setDetailEvent,
    initialEventData, setInitialEventData,
    handleAddNew, handleEdit, handleSave, handleSaveBatch,
    handleDeleteClick, handleDeleteConfirm, handleDeleteSeries, handleDetailClick,
    handleToggleVisibility,
  };
}