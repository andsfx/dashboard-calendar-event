import { Suspense, lazy, useEffect, useState } from 'react';
import { AdminLoginModal } from '../modals/AdminLoginModal';
import type { EventItem, DraftEventItem, AnnualTheme, CommunityRegistration, RegistrationStatus, EventArea } from '../../types';

const EventCrudModal = lazy(() => import('../modals/EventCrudModal').then(m => ({ default: m.EventCrudModal })));
const DraftCrudModal = lazy(() => import('../modals/DraftCrudModal').then(m => ({ default: m.DraftCrudModal })));
const AnnualThemeCrudModal = lazy(() => import('../modals/AnnualThemeCrudModal').then(m => ({ default: m.AnnualThemeCrudModal })));
const DeleteConfirmModal = lazy(() => import('../modals/DeleteConfirmModal').then(m => ({ default: m.DeleteConfirmModal })));
const EventDetailModal = lazy(() => import('../modals/EventDetailModal').then(m => ({ default: m.EventDetailModal })));
const CommunityRegistrationDetailModal = lazy(() => import('../modals/CommunityRegistrationDetailModal').then(m => ({ default: m.CommunityRegistrationDetailModal })));
import type { LoginResult } from '../../types/auth';

interface DashboardModalsProps {
  // Login modal
  showLoginModal: boolean;
  onCloseLoginModal: () => void;
  onEmailLogin: (email: string, password: string) => Promise<LoginResult>;

  // CRUD modal
  showCrudModal: boolean;
  onCloseCrudModal: () => void;
  onSave: (data: Partial<EventItem>, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => Promise<boolean>;
  onSaveBatch?: (data: EventItem[], overrideConflicts?: boolean) => Promise<boolean>;
  editingEvent: EventItem | null;
  events: EventItem[];
  eventAreas: EventArea[];
  initialEventData?: Partial<EventItem> | null;
  organizationOptions?: { id: string; name: string }[];

  // Draft modal
  showDraftModal: boolean;
  onCloseDraftModal: () => void;
  onSaveDraft: (data: Partial<DraftEventItem>) => Promise<boolean>;
  editingDraft: DraftEventItem | null;
  draftEvents: DraftEventItem[];

  // Theme modal
  showThemeModal: boolean;
  onCloseThemeModal: () => void;
  onSaveTheme: (theme: AnnualTheme) => Promise<boolean>;
  editingTheme: AnnualTheme | null;

  // Delete modal
  showDeleteModal: boolean;
  onCloseDeleteModal: () => void;
  deletingEvent: EventItem | null;
  onDeleteConfirm: () => Promise<boolean>;

  // Detail modal
  showDetailModal: boolean;
  onCloseDetailModal: () => void;
  detailEvent: EventItem | null;
  onEdit?: (ev: EventItem) => void;
  onDelete?: (ev: EventItem) => void;
  onDeleteSeries?: (groupId: string) => Promise<boolean>;
  isAdmin: boolean;

  // Registration detail modal
  showRegDetail: boolean;
  onCloseRegDetail: () => void;
  selectedRegistration: CommunityRegistration | null;
  onUpdateRegStatus: (id: string, status: RegistrationStatus, adminNote: string) => Promise<boolean>;
  /**
   * Wajib: tombol "Buat Draft dari pendaftaran" di modal detail hanya dirender
   * bila prop ini dioper. Sebelumnya opsional dan DashboardPage lupa
   * mengoper-nya, sehingga fitur hilang tanpa error kompilasi.
   */
  onCreateEventFromRegistration: (registration: CommunityRegistration) => void;

  /** Akun demo: modal konten tampil tanpa aksi mutasi. */
  readOnly?: boolean;
}

export function DashboardModals({
  showLoginModal,
  onCloseLoginModal,
  onEmailLogin,
  showCrudModal,
  onCloseCrudModal,
  onSave,
  onSaveBatch,
  editingEvent,
  events,
  eventAreas,
  initialEventData,
  organizationOptions = [],
  showDraftModal,
  onCloseDraftModal,
  onSaveDraft,
  editingDraft,
  draftEvents,
  showThemeModal,
  onCloseThemeModal,
  onSaveTheme,
  editingTheme,
  showDeleteModal,
  onCloseDeleteModal,
  deletingEvent,
  onDeleteConfirm,
  showDetailModal,
  onCloseDetailModal,
  detailEvent,
  onEdit,
  onDelete,
  onDeleteSeries,
  isAdmin,
  showRegDetail,
  onCloseRegDetail,
  selectedRegistration,
  onUpdateRegStatus,
  onCreateEventFromRegistration,
  /** Akun demo: modal konten tampil tanpa aksi mutasi. */
  readOnly = false,
}: DashboardModalsProps) {
  // Pertahankan mount setelah dibuka pertama kali agar Radix Dialog sempat
  // mengembalikan fokus ke pemicu saat isOpen berubah menjadi false (WCAG 2.4.3).
  const [hasOpenedCrud, setHasOpenedCrud] = useState(showCrudModal);
  const [hasOpenedDraft, setHasOpenedDraft] = useState(showDraftModal);
  const [hasOpenedTheme, setHasOpenedTheme] = useState(showThemeModal);
  const [hasOpenedDelete, setHasOpenedDelete] = useState(showDeleteModal);
  const [lastDeletingEvent, setLastDeletingEvent] = useState(deletingEvent);
  const [hasOpenedDetail, setHasOpenedDetail] = useState(showDetailModal);
  const [lastDetailEvent, setLastDetailEvent] = useState(detailEvent);
  const [hasOpenedRegDetail, setHasOpenedRegDetail] = useState(showRegDetail);
  const [lastRegistration, setLastRegistration] = useState(selectedRegistration);

  useEffect(() => {
    if (showCrudModal) setHasOpenedCrud(true);
  }, [showCrudModal]);
  useEffect(() => {
    if (showDraftModal) setHasOpenedDraft(true);
  }, [showDraftModal]);
  useEffect(() => {
    if (showThemeModal) setHasOpenedTheme(true);
  }, [showThemeModal]);
  useEffect(() => {
    if (!showDeleteModal) return;
    setHasOpenedDelete(true);
    if (deletingEvent) setLastDeletingEvent(deletingEvent);
  }, [showDeleteModal, deletingEvent]);
  useEffect(() => {
    if (!showDetailModal) return;
    setHasOpenedDetail(true);
    if (detailEvent) setLastDetailEvent(detailEvent);
  }, [showDetailModal, detailEvent]);
  useEffect(() => {
    if (!showRegDetail) return;
    setHasOpenedRegDetail(true);
    if (selectedRegistration) setLastRegistration(selectedRegistration);
  }, [showRegDetail, selectedRegistration]);

  const effectiveDeletingEvent = deletingEvent ?? lastDeletingEvent;
  const effectiveDetailEvent = detailEvent ?? lastDetailEvent;
  const effectiveRegistration = selectedRegistration ?? lastRegistration;

  return (
    <>
      <AdminLoginModal
        isOpen={showLoginModal}
        onClose={onCloseLoginModal}
        onEmailLogin={onEmailLogin}
      />
      <Suspense fallback={null}>
        {hasOpenedCrud && (
          <EventCrudModal
            isOpen={showCrudModal}
            onClose={onCloseCrudModal}
            onSave={onSave}
            onSaveBatch={onSaveBatch}
            editingEvent={editingEvent}
            events={events}
            eventAreas={eventAreas}
            initialData={initialEventData}
            organizationOptions={organizationOptions}
          />
        )}
        {hasOpenedDraft && (
          <DraftCrudModal
            isOpen={showDraftModal}
            onClose={onCloseDraftModal}
            onSave={onSaveDraft}
            editingDraft={editingDraft}
            events={events}
            eventAreas={eventAreas}
            draftEvents={draftEvents}
            organizationOptions={organizationOptions}
          />
        )}
        {hasOpenedTheme && (
          <AnnualThemeCrudModal
            isOpen={showThemeModal}
            onClose={onCloseThemeModal}
            onSave={onSaveTheme}
            editingTheme={editingTheme}
          />
        )}
        {hasOpenedDelete && effectiveDeletingEvent && (
          <DeleteConfirmModal
            isOpen={showDeleteModal}
            event={effectiveDeletingEvent}
            onClose={onCloseDeleteModal}
            onConfirm={onDeleteConfirm}
          />
        )}
        {hasOpenedDetail && effectiveDetailEvent && (
          <EventDetailModal
            isOpen={showDetailModal}
            event={effectiveDetailEvent}
            onClose={onCloseDetailModal}
            onEdit={onEdit}
            onDelete={onDelete}
            onDeleteSeries={onDeleteSeries}
            events={events}
            isAdmin={isAdmin}
          />
        )}
        {hasOpenedRegDetail && effectiveRegistration && (
          <CommunityRegistrationDetailModal
            isOpen={showRegDetail}
            onClose={onCloseRegDetail}
            registration={effectiveRegistration}
            onUpdateStatus={onUpdateRegStatus}
            onCreateEvent={onCreateEventFromRegistration}
            hasLinkedDraft={Boolean(effectiveRegistration) && draftEvents.some(
              (d) => d.organizationId === effectiveRegistration?.id
                && !d.deleted
                && !d.published
                && d.progress !== 'cancel',
            )}
            readOnly={readOnly}
          />
        )}
      </Suspense>
    </>
  );
}
