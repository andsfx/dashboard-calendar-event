import { useEffect } from 'react';
import type { ToastMessage, EventItem, DraftEventItem, AnnualTheme } from '../types';
import { useEventHandlers, type EventHandlersResult } from './useEventHandlers';
import { useDraftHandlers, type DraftHandlersResult } from './useDraftHandlers';
import { useThemeHandlers, type ThemeHandlersResult } from './useThemeHandlers';

import { useRegistrationHandlers, type RegistrationHandlersResult } from './useRegistrationHandlers';
import { useSiteSettingsHandlers, type SiteSettingsHandlersResult } from './useSiteSettingsHandlers';

import type { ConfirmOptions } from '../components/modals/useConfirmDialog';
import type { AdminError } from '../lib/adminError';

type ShowToast = (type: ToastMessage['type'], title: string, message: string) => void;

export type DashboardHandlersDeps = {
  showToast: ShowToast;
  logout: () => Promise<{ ok: boolean; error?: string } | void> | void;
  events: EventItem[];
  /** Pesan error terakhir dari useEvents, dibaca sinkron setelah mutasi gagal. */
  getLastError: () => AdminError | null;
  addEvent: (event: EventItem) => Promise<boolean>;
  updateEvent: (event: EventItem, lifecycle?: 'draft' | 'published') => Promise<boolean>;
  setEventVisibility: (event: EventItem, hidden: boolean) => Promise<boolean>;
  deleteEvent: (id: string) => Promise<boolean>;
  /** Pesan terakhir kegagalan mutasi draft (dari useDraftEvents). */
  getMutationError: () => string | null;
  addRecurringEvents: (events: EventItem[]) => Promise<boolean>;
  deleteRecurringSeries: (groupId: string) => Promise<boolean>;
  addTheme: (theme: AnnualTheme) => Promise<boolean>;
  updateTheme: (theme: AnnualTheme) => Promise<boolean>;
  deleteTheme: (id: string) => Promise<boolean>;
  refreshEvents: () => Promise<void> | void;
  draftEvents: DraftEventItem[];
  addDraft: (draft: DraftEventItem) => Promise<boolean>;
  updateDraft: (draft: DraftEventItem) => Promise<boolean>;
  deleteDraft: (id: string) => Promise<boolean>;
  publishDraft: (id: string) => Promise<boolean>;
  restoreDraft: (id: string) => Promise<boolean>;
  canViewRegistrations: boolean;
  dashboardPath: string;
  /** True hanya di `/dashboard/*`; lihat useRegistrationHandlers untuk alasannya. */
  isDashboardRoute: boolean;
  /** Prefetch konten publik; matikan di rute formulir survei anonim. */
  prefetchPublic?: boolean;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  draftError: string | null;
};

export function useDashboardHandlers(deps: DashboardHandlersDeps) {
  const {
    showToast, logout,
    events, getLastError, addEvent, updateEvent, setEventVisibility, deleteEvent,
    addRecurringEvents, deleteRecurringSeries,
    addTheme, updateTheme, deleteTheme,
    refreshEvents,
    draftEvents, addDraft, updateDraft, deleteDraft,
    publishDraft, restoreDraft, getMutationError,
    confirm,
    canViewRegistrations, dashboardPath, isDashboardRoute, prefetchPublic, draftError,
  } = deps;

  const event: EventHandlersResult = useEventHandlers({
    showToast,
    eventsLength: events.length,
    getLastError,
    addEvent, updateEvent, setEventVisibility, deleteEvent,
    addRecurringEvents, deleteRecurringSeries,
    confirm,
  });

  const draft: DraftHandlersResult = useDraftHandlers({
    showToast,
    addDraft, updateDraft, deleteDraft, publishDraft, restoreDraft, getMutationError,
    draftEventsLength: draftEvents.length,
    refreshEvents,
    confirm,
  });

  const theme: ThemeHandlersResult = useThemeHandlers({
    showToast,
    addTheme, updateTheme, deleteTheme,
    confirm,
  });


  const reg: RegistrationHandlersResult = useRegistrationHandlers({
    showToast,
    canViewRegistrations, dashboardPath, isDashboardRoute,
    setEditingDraft: draft.setEditingDraft,
    setShowDraftModal: draft.setShowDraftModal,
  });

  const site: SiteSettingsHandlersResult = useSiteSettingsHandlers({
    showToast,
    logout,
    // Hanya dashboard: hook ini hidup juga di halaman publik, dan pengunjung
    // landing tidak boleh menerima toast error pengaturan admin.
    showLoadErrors: isDashboardRoute,
    prefetch: prefetchPublic ?? true,
  });

  useEffect(() => {
    if (draftError && dashboardPath === '/drafts') {
      showToast('error', 'Gagal memuat draf', draftError);
    }
  }, [dashboardPath, draftError, showToast]);

  return {
    siteSettingsLoadError: site.loadError,
    showLoginModal: site.showLoginModal,
    setShowLoginModal: site.setShowLoginModal,
    showInstagramSettings: site.showInstagramSettings,
    setShowInstagramSettings: site.setShowInstagramSettings,
    instagramPosts: site.instagramPosts,
    showAlbumManager: site.showAlbumManager,
    setShowAlbumManager: site.setShowAlbumManager,
    heroImageUrl: site.heroImageUrl,
    landingAlbums: site.landingAlbums,
    eventAreas: site.eventAreas,
    refreshEventAreas: site.refreshEventAreas,
    showNewsManager: site.showNewsManager,
    setShowNewsManager: site.setShowNewsManager,
    showSponsorManager: site.showSponsorManager,
    setShowSponsorManager: site.setShowSponsorManager,
    showEventAreaManager: site.showEventAreaManager,
    setShowEventAreaManager: site.setShowEventAreaManager,
    handleSaveInstagramPosts: site.handleSaveInstagramPosts,
    handleSaveHeroImage: site.handleSaveHeroImage,
    handleLogout: site.handleLogout,
    showCrudModal: event.showCrudModal, setShowCrudModal: event.setShowCrudModal,
    showDeleteModal: event.showDeleteModal, setShowDeleteModal: event.setShowDeleteModal,
    showDetailModal: event.showDetailModal, setShowDetailModal: event.setShowDetailModal,
    editingEvent: event.editingEvent, setEditingEvent: event.setEditingEvent,
    deletingEvent: event.deletingEvent, setDeletingEvent: event.setDeletingEvent,
    detailEvent: event.detailEvent, setDetailEvent: event.setDetailEvent,
    initialEventData: event.initialEventData, setInitialEventData: event.setInitialEventData,
    handleAddNew: event.handleAddNew, handleEdit: event.handleEdit,
    handleSave: event.handleSave, handleSaveBatch: event.handleSaveBatch,
    handleDeleteClick: event.handleDeleteClick, handleDeleteConfirm: event.handleDeleteConfirm,
    handleDeleteSeries: event.handleDeleteSeries, handleDetailClick: event.handleDetailClick,
    handleToggleVisibility: event.handleToggleVisibility,

    showDraftModal: draft.showDraftModal, setShowDraftModal: draft.setShowDraftModal,
    showDraftHistory: draft.showDraftHistory, setShowDraftHistory: draft.setShowDraftHistory,
    editingDraft: draft.editingDraft, setEditingDraft: draft.setEditingDraft,
    handleAddDraft: draft.handleAddDraft, handleEditDraft: draft.handleEditDraft,
    handleSaveDraft: draft.handleSaveDraft, handleDeleteDraft: draft.handleDeleteDraft,
    handlePublishDraft: draft.handlePublishDraft,
    handleDraftProgressChange: draft.handleDraftProgressChange,
    handleRestoreDraft: draft.handleRestoreDraft,

    showThemeModal: theme.showThemeModal, setShowThemeModal: theme.setShowThemeModal,
    editingTheme: theme.editingTheme, setEditingTheme: theme.setEditingTheme,
    handleAddTheme: theme.handleAddTheme, handleEditTheme: theme.handleEditTheme,
    handleSaveTheme: theme.handleSaveTheme, handleDeleteTheme: theme.handleDeleteTheme,

    communityRegistrations: reg.communityRegistrations, isRegLoading: reg.isRegLoading, regError: reg.regError,
    showRegDetail: reg.showRegDetail, setShowRegDetail: reg.setShowRegDetail,
    selectedRegistration: reg.selectedRegistration, setSelectedRegistration: reg.setSelectedRegistration,
    refreshRegistrations: reg.refreshRegistrations,
    handleRegDetail: reg.handleRegDetail, handleUpdateRegStatus: reg.handleUpdateRegStatus,
    handleCreateEventFromRegistration: reg.handleCreateEventFromRegistration,
  };
}