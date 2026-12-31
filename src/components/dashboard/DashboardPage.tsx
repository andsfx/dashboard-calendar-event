import { Suspense, lazy, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio, Clock3 } from 'lucide-react';
import { Skeleton } from '../shadcn/skeleton';
import { Empty, EmptyDescription, EmptyTitle } from '../shadcn/empty';
import { Button } from '../shadcn/button';
import type { AuthUser, LoginResult } from '../../types/auth';
import type { Permissions } from '../../hooks/usePermission';
import type { EventItem, DraftEventItem, AnnualTheme, HolidayItem, ViewMode, CommunityRegistration, PhotoAlbum, EventStatus, RegistrationStatus, EventArea, ExhibitionActivation, ExhibitionInput, ExhibitionLead, ExhibitionSlot, TenantEventProposal, TenantEventProposalStatus, TenantParticipation, TenantParticipationStatus, InsightAction } from '../../types';
import type { TenantParticipationPatch } from '../../utils/api/tenantParticipationsApi';
import type { AdminExhibition, CollaborationReviewPatch, ExhibitionSlotInput } from '../../utils/api/exhibitionsApi';
import type { SectionNavItem } from '../ui/SectionNav';
import { DashboardShell } from './DashboardShell';
import { DashboardHeader } from './DashboardHeader';
import { DashboardStats } from './DashboardStats';
import { CommandCenterSummary } from './CommandCenterSummary';
import { CommandCenterAgenda } from './CommandCenterAgenda';
import { CommandCenterDirectory } from './CommandCenterDirectory';
import { EventInsightsPanel } from './EventInsightsPanel';
import { useInsightContext } from '../../hooks/useInsightContext';
import { DashboardModals } from './DashboardModals';
import { ViewToggle } from './ViewToggle';
import { getAllowedDashboardPaths } from './dashboardNavigation';
import { getAvailableViewTabs } from './viewTabs';
import { sortEvents } from '../../utils/eventUtils';

const FeaturedEvents = lazy(() => import('../events/FeaturedEvents').then(m => ({ default: m.FeaturedEvents })));
const QuarterTimeline = lazy(() => import('../views/QuarterTimeline').then(m => ({ default: m.QuarterTimeline })));
const DashboardCalendarView = lazy(() => import('./DashboardCalendarView').then(m => ({ default: m.DashboardCalendarView })));
const AdminDraftSection = lazy(() => import('../drafts/AdminDraftSection').then(m => ({ default: m.AdminDraftSection })));
const CommunityRegistrationSection = lazy(() => import('../community/CommunityRegistrationSection').then(m => ({ default: m.CommunityRegistrationSection })));
const DashboardViewsSection = lazy(() => import('../views/DashboardViewsSection').then(m => ({ default: m.DashboardViewsSection })));
const AnalyticsDashboard = lazy(() => import('../admin/AnalyticsDashboard').then(m => ({ default: m.AnalyticsDashboard })));
const SurveyDashboard = lazy(() => import('../survey/SurveyDashboard').then(m => ({ default: m.SurveyDashboard })));
const TenantSurveyPage = lazy(() => import('../survey/TenantSurveyPage'));
const UserManagement = lazy(() => import('../admin/UserManagement').then(m => ({ default: m.UserManagement })));
const ActivityLog = lazy(() => import('../admin/ActivityLog').then(m => ({ default: m.ActivityLog })));
const ExhibitionManager = lazy(() => import('../admin/ExhibitionManager').then(m => ({ default: m.ExhibitionManager })));
const TenantProposalManager = lazy(() => import('../admin/TenantProposalManager').then(m => ({ default: m.TenantProposalManager })));
const TenantParticipationManager = lazy(() => import('../admin/TenantParticipationManager').then(m => ({ default: m.TenantParticipationManager })));
/* Modul konten — dulu modal, kini halaman pada rute /dashboard/content/*. */
const InstagramSettingsModal = lazy(() => import('../modals/InstagramSettingsModal').then(m => ({ default: m.InstagramSettingsModal })));
const AlbumManagerModal = lazy(() => import('../modals/AlbumManagerModal').then(m => ({ default: m.AlbumManagerModal })));
const EventAreaManagerModal = lazy(() => import('../modals/EventAreaManagerModal').then(m => ({ default: m.EventAreaManagerModal })));
const NewsManagerModal = lazy(() => import('../modals/NewsManagerModal').then(m => ({ default: m.NewsManagerModal })));
const LetterWorkspace = lazy(() => import('../letters/LetterWorkspace').then(m => ({ default: m.LetterWorkspace })));
const SponsorManagerModal = lazy(() => import('../modals/SponsorManagerModal').then(m => ({ default: m.SponsorManagerModal })));

function SectionFallback({ height = 'h-32' }: { height?: string }) {
  return <Skeleton className={`rounded-xl border border-[var(--wf-rule)] bg-[var(--wf-board-2)] ${height}`} />;
}

// ─── Props ───────────────────────────────────────────────────────

export interface DashboardPageAuth {
  user: AuthUser | null;
  isSuperadmin: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
}

export interface DashboardPageEvents {
  events: EventItem[];
  publicEvents: EventItem[];
  visibleEvents: EventItem[];
  visibleStats: { total: number; ongoing: number; upcoming: number; past: number };
  ongoingEvents: EventItem[];
  upcomingEvents: EventItem[];
  holidays: HolidayItem[];
  annualThemes: AnnualTheme[];
  error: string | null;
  /** Muat ulang jadwal + tema setelah galat. */
  onRetry?: () => void;
}

export interface DashboardPageDrafts {
  activeDrafts: DraftEventItem[];
  draftHistory: DraftEventItem[];
  draftEvents: DraftEventItem[];
  isDraftLoading: boolean;
  draftError: string | null;
  /** Muat ulang antrean draft setelah galat. */
  onRetry?: () => void;
}
export interface DashboardPageExhibitions {
  exhibitions: AdminExhibition[];
  leads: ExhibitionLead[];
  activations: ExhibitionActivation[];
  slots: ExhibitionSlot[];
  isLoading: boolean;
  error: string;
  /** Galat muat daftar saja, terpisah dari galat mutasi. */
  loadError: string;
  onRetry: () => void;
  onSave: (input: ExhibitionInput, id?: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onTogglePublication: (id: string, published: boolean) => Promise<boolean>;
  onReviewLead: (id: string, patch: CollaborationReviewPatch) => Promise<boolean>;
  onPublishLead: (id: string) => Promise<boolean>;
  onSaveSlot: (exhibitionId: string, input: ExhibitionSlotInput, id?: string) => Promise<boolean>;
  onDeleteSlot: (id: string) => Promise<boolean>;
  onGenerateSlots: (exhibitionId: string) => Promise<boolean>;
  onLinkActivation: (exhibitionId: string, eventId: string) => Promise<boolean>;
  onUnlinkActivation: (eventId: string) => Promise<boolean>;
}

export interface DashboardPageTenantProposals {
  proposals: TenantEventProposal[];
  isLoading: boolean;
  error: string;
  /** Galat muat daftar saja, terpisah dari galat mutasi. */
  loadError: string;
  onRetry: () => void;
  onReview: (id: string, status: TenantEventProposalStatus) => Promise<boolean>;
  onSaveNotes: (id: string, notes: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export interface DashboardPageTenantParticipations {
  participations: TenantParticipation[];
  isLoading: boolean;
  error: string;
  /** Galat muat daftar saja, terpisah dari galat mutasi. */
  loadError: string;
  onRetry: () => void;
  onReview: (id: string, status: TenantParticipationStatus) => Promise<boolean>;
  onSaveNotes: (id: string, notes: string) => Promise<boolean>;
  onSaveCorrection: (id: string, patch: TenantParticipationPatch) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export interface DashboardPageFilters {
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  activeFilter: EventStatus | 'Semua';
  setActiveFilter: (v: EventStatus | 'Semua') => void;
  activeCategory: string;
  setActiveCategory: (v: string) => void;
  activePriority: string;
  setActivePriority: (v: string) => void;
  activeMonth: string;
  setActiveMonth: (v: string) => void;
  visibleCategories: string[];
  visibleMonths: string[];
}

export interface DashboardPageView {
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
}

export interface DashboardPageHandlers {
  handleLogout: () => void;
  handleAddNew: () => void;
  handleEdit: (ev: EventItem) => void;
  handleAddDraft: () => void;
  handleEditDraft: (draft: DraftEventItem) => void;
  handleAddTheme: () => void;
  handleEditTheme: (theme: AnnualTheme) => void;
  handleSaveTheme: (theme: AnnualTheme) => Promise<boolean>;
  handleDeleteTheme: (theme: AnnualTheme) => void;
  handleUpdateRegStatus: (id: string, status: RegistrationStatus, adminNote: string) => Promise<boolean>;
  handleDeleteClick: (ev: EventItem) => void;
  handleDetailClick: (ev: EventItem) => void;
  /** Sembunyikan/tampilkan event di halaman publik (flag lifecycle `draft`). */
  handleToggleVisibility: (ev: EventItem) => Promise<boolean>;
  handleSave: (data: Partial<EventItem>, lifecycle?: 'draft' | 'published', overrideConflicts?: boolean) => Promise<boolean>;
  handleSaveBatch: (evs: EventItem[], overrideConflicts?: boolean) => Promise<boolean>;
  handleDeleteSeries: (groupId: string) => Promise<boolean>;
  handleDeleteConfirm: () => Promise<boolean>;
  handleSaveDraft: (data: Partial<DraftEventItem>) => Promise<boolean>;
  handleDeleteDraft: (draft: DraftEventItem) => void;
  handlePublishDraft: (draft: DraftEventItem) => void;
  handleDraftProgressChange: (draft: DraftEventItem, progress: DraftEventItem['progress']) => void;
  handleRestoreDraft: (draft: DraftEventItem) => void;
  handleCreateEventFromRegistration: (registration: CommunityRegistration) => void;
  handleSaveInstagramPosts: (posts: string[]) => Promise<boolean>;
  handleSaveHeroImage: (url: string) => Promise<boolean>;
  handleRegDetail: (reg: CommunityRegistration) => void;
}

export interface DashboardPageModalState {
  showLoginModal: boolean;           setShowLoginModal: (v: boolean) => void;
  showCrudModal: boolean;            setShowCrudModal: (v: boolean) => void;
  showDraftModal: boolean;           setShowDraftModal: (v: boolean) => void;
  showDeleteModal: boolean;          setShowDeleteModal: (v: boolean) => void;
  showDetailModal: boolean;          setShowDetailModal: (v: boolean) => void;
  showDraftHistory: boolean;         setShowDraftHistory: React.Dispatch<React.SetStateAction<boolean>>;
  showThemeModal: boolean;           setShowThemeModal: (v: boolean) => void;
  openConfirm: (options: import('../modals/ConfirmDialog').ConfirmOptions) => Promise<boolean>;
}

export interface DashboardPageModalData {
  editingEvent: EventItem | null;           setEditingEvent: (v: EventItem | null) => void;
  editingDraft: DraftEventItem | null;       setEditingDraft: (v: DraftEventItem | null) => void;
  editingTheme: AnnualTheme | null;          setEditingTheme: (v: AnnualTheme | null) => void;
  deletingEvent: EventItem | null;           setDeletingEvent: (v: EventItem | null) => void;
  detailEvent: EventItem | null;             setDetailEvent: (v: EventItem | null) => void;
  initialEventData: Partial<EventItem> | null; setInitialEventData: (v: Partial<EventItem> | null) => void;
}

export interface DashboardPageRegistrations {
  communityRegistrations: CommunityRegistration[];
  isRegLoading: boolean;
  regError: string | null;
  onRetry: () => void;
  showRegDetail: boolean;                   setShowRegDetail: (v: boolean) => void;
  selectedRegistration: CommunityRegistration | null; setSelectedRegistration: (v: CommunityRegistration | null) => void;
}

export interface DashboardPageSiteSettings {
  instagramPosts: string[];
  heroImageUrl: string;
  landingAlbums: PhotoAlbum[];
  eventAreas: EventArea[];
  /** Muat ulang daftar area (hanya yang aktif) — dipanggil setelah pengelolaan area berubah. */
  refreshEventAreas: () => Promise<void>;
  /** Gagal memuat setting/album/area — form konten dikunci agar tidak menimpa data. */
  loadError?: string | null;
}

export interface DashboardPageProps {
  isAdmin: boolean;
  isLoading: boolean;
  permissions: Permissions;
  canSeeInternalSchedule: boolean;
  isDark: boolean;
  onToggleDark: () => void;
  dashboardPath: string;
  publicSectionItems: SectionNavItem[];
  auth: DashboardPageAuth;
  events: DashboardPageEvents;
  drafts: DashboardPageDrafts;
  exhibitions: DashboardPageExhibitions;
  tenantProposals: DashboardPageTenantProposals;
  tenantParticipations: DashboardPageTenantParticipations;
  filters: DashboardPageFilters;
  view: DashboardPageView;
  handlers: DashboardPageHandlers;
  modalState: DashboardPageModalState;
  modalData: DashboardPageModalData;
  registrations: DashboardPageRegistrations;
  siteSettings: DashboardPageSiteSettings;
}

// ─── Component ───────────────────────────────────────────────────

export function DashboardPage({
  isAdmin, isLoading, permissions, canSeeInternalSchedule,
  isDark, onToggleDark, dashboardPath, publicSectionItems,
  auth, events, drafts, exhibitions, tenantProposals, tenantParticipations, filters, view,
  handlers, modalState, modalData, registrations, siteSettings,
}: DashboardPageProps) {
  const navigate = useNavigate();
  /** Akun demo / tanpa izin kelola: halaman konten tampil tanpa aksi mutasi. */
  const readOnly = !permissions.canManageSettings;
  const availableViewTabs = getAvailableViewTabs(permissions.canEditEvents);
  const organizationOptions = registrations.communityRegistrations
    .filter((r) => r.status === 'approved' && r.organizationName.trim())
    .map((r) => ({ id: r.id, name: r.organizationName.trim() }));

  // Insight Cerdas: data lintas-modul dimuat sekali & gagal senyap; izin tetap
  // ditentukan di sini (hook hanya tahu "muat atau tidak").
  const insightContext = useInsightContext({
    surveys: permissions.canViewTenantSurveys,
    exhibitionLeads: permissions.canViewExhibitions,
    tenantProposals: permissions.canViewTenantProposals,
    tenantParticipations: permissions.canViewTenantParticipations,
    enabled: dashboardPath === '/insights' && !permissions.isDemo && !permissions.isEoTenant,
  });
  const allowedInsightPaths = useMemo(() => getAllowedDashboardPaths(permissions), [permissions]);

  /**
   * Daftar event untuk modul Survey Kepuasan.
   *
   * `eo_tenant` hanya boleh melihat event yang ditugaskan padanya
   * (`assignedEvents` dari `/auth/me`), bukan seluruh event mall. Staf dan
   * viewer tetap melihat semuanya. Tombol CSV tidak dirender untuk eo karena
   * ekspor global bukan haknya (lihat `canExportSurvey`).
   */
  const surveyEvents = useMemo(() => {
    const base = events.events.map(e => ({ id: e.id, acara: e.acara, status: e.status }));
    if (auth.user?.role !== 'eo_tenant') return base;
    const assigned = new Set(auth.user.assignedEvents ?? []);
    return base.filter(e => assigned.has(e.id));
  }, [events.events, auth.user]);

  const tenantSurveyEvents = useMemo(() => {
    if (auth.user?.role !== 'eo_tenant') return events.events;
    const assigned = new Set(auth.user.assignedEvents ?? []);
    return events.events.filter(e => assigned.has(e.id));
  }, [events.events, auth.user]);

  /**
   * Agenda band reads the FULL event set, not the filter pipeline.
   *
   * `events.ongoingEvents` / `events.upcomingEvents` come from `filteredEvents`,
   * and the shared filter starts at `'upcoming'`. Wired to those, the agenda's
   * "Sedang berlangsung" column was always empty on a fresh load while the strip
   * directly above it counted one running event: the page contradicted itself.
   * The band states a fact about today, so it must agree with the strip, which
   * counts `events.events`. Drafts stay out either way because they carry status
   * `'draft'`, never `'ongoing'`/`'upcoming'`.
   */
  const agendaEvents = useMemo(() => ({
    ongoing: sortEvents(events.events.filter(e => e.status === 'ongoing')),
    upcoming: sortEvents(events.events.filter(e => e.status === 'upcoming')),
  }), [events.events]);

  /** Terapkan filter insight ke halaman, lalu navigasi. Relatif ke /dashboard. */
  const handleInsightAction = useCallback((action: InsightAction) => {
    const { status, category, month, priority, search } = action.filter ?? {};
    filters.setActiveFilter(status ?? 'Semua');
    filters.setActiveCategory(category ?? 'Semua');
    filters.setActivePriority(priority ?? 'Semua');
    filters.setActiveMonth(month ?? 'Semua');
    filters.setSearchQuery(search ?? '');
    navigate(`/dashboard${action.path}`);
  }, [filters, navigate]);
  return (
    <DashboardShell
      isAdmin={isAdmin}
      isLoading={isLoading}
      isDark={isDark}
      onToggleDark={onToggleDark}
      onLogout={handlers.handleLogout}
      user={auth.user}
      permissions={permissions}
      onLoginClick={() => modalState.setShowLoginModal(true)}
      ongoingCount={events.visibleStats.ongoing}
      publicSectionItems={publicSectionItems}
      modals={
        <DashboardModals
          eventAreas={siteSettings.eventAreas}
          showLoginModal={modalState.showLoginModal}
          onCloseLoginModal={() => modalState.setShowLoginModal(false)}
          onEmailLogin={auth.login}
          showCrudModal={modalState.showCrudModal}
          onCloseCrudModal={() => { modalState.setShowCrudModal(false); modalData.setEditingEvent(null); modalData.setInitialEventData(null); }}
          onSave={handlers.handleSave}
          onSaveBatch={handlers.handleSaveBatch}
          editingEvent={modalData.editingEvent}
          events={events.events}
          organizationOptions={organizationOptions}
          showDraftModal={modalState.showDraftModal}
          onCloseDraftModal={() => { modalState.setShowDraftModal(false); modalData.setEditingDraft(null); }}
          onSaveDraft={handlers.handleSaveDraft}
          editingDraft={modalData.editingDraft}
          draftEvents={drafts.draftEvents}
          showThemeModal={modalState.showThemeModal}
          onCloseThemeModal={() => { modalState.setShowThemeModal(false); modalData.setEditingTheme(null); }}
          onSaveTheme={handlers.handleSaveTheme}
          editingTheme={modalData.editingTheme}
          showDeleteModal={modalState.showDeleteModal}
          onCloseDeleteModal={() => { modalState.setShowDeleteModal(false); modalData.setDeletingEvent(null); }}
          deletingEvent={modalData.deletingEvent}
          onDeleteConfirm={handlers.handleDeleteConfirm}
          showDetailModal={modalState.showDetailModal}
          onCloseDetailModal={() => { modalState.setShowDetailModal(false); modalData.setDetailEvent(null); }}
          detailEvent={modalData.detailEvent}
          onEdit={permissions.canEditEvents ? handlers.handleEdit : undefined}
          onDelete={permissions.canDeleteEvents ? handlers.handleDeleteClick : undefined}
          onDeleteSeries={permissions.canDeleteEvents ? handlers.handleDeleteSeries : undefined}
          isAdmin={isAdmin}
          showRegDetail={registrations.showRegDetail}
          onCloseRegDetail={() => { registrations.setShowRegDetail(false); registrations.setSelectedRegistration(null); }}
          selectedRegistration={registrations.selectedRegistration}
          onUpdateRegStatus={handlers.handleUpdateRegStatus}
          onCreateEventFromRegistration={handlers.handleCreateEventFromRegistration}
          initialEventData={modalData.initialEventData}
          readOnly={!permissions.canManageSettings}
        />
      }
    >
      <DashboardHeader
        isAdmin={isAdmin}
        /* Pencarian milik toolbar jadwal (/dashboard/events), bukan kepala
           halaman: dua input dengan filter yang sama hanya membingungkan.
           Aksi utama tetap di sini karena Pusat Komando adalah tempat operator
           menerima panggilan; modul lain mengelola tombol buatnya sendiri di
           badan halaman, jadi menawarkan pembuat event di sana memberi aksi
           utama yang salah. */
        primaryAction={
          dashboardPath === '/themes'
            ? (permissions.canManageThemes ? { label: 'Tambah tema', onClick: handlers.handleAddTheme } : undefined)
            : permissions.canEditEvents && (dashboardPath === '/' || dashboardPath === '/events')
              ? {
                  label: 'Tambah',
                  onClick: handlers.handleAddNew,
                  /* Target sentuh 44 px hanya di rute jadwal; Pusat Komando
                     tetap memakai tinggi tombol bawaannya. */
                  className: dashboardPath === '/events' ? 'min-h-11 sm:min-h-0' : undefined,
                }
              : undefined
        }
        dashboardPath={dashboardPath}
      />

      {/* 1. Pusat Komando: triage + wayfinding, satu pertanyaan: apa yang perlu
          saya tindak hari ini, dan ke mana saya pergi?
          Susunannya: strip status (angka antrian memimpin, rujukan di baris
          tenang) → register "Perlu tindakan" → agenda hari ini → direktori
          "Semua modul". Analitik penjelajahan tidak lagi dirender di sini dan
          jadwal penuh tidak lagi disalin dari `/dashboard/events` (ADR-009). */}
      {isAdmin && dashboardPath === '/' && (
        <section id="overview" className="scroll-mt-20 space-y-6">
          <DashboardStats
            stats={events.visibleStats}
            attention={{
              draftCount: drafts.activeDrafts.length,
              registrationsLoading: permissions.canViewRegistrations && registrations.isRegLoading,
              pendingRegistrations: registrations.communityRegistrations.filter(r => r.status === 'pending').length,
              pendingExhibitionLeads: permissions.canViewExhibitions
                ? exhibitions.leads.filter(lead => lead.status === 'submitted').length
                : 0,
              pendingTenantProposals: permissions.canViewTenantProposals
                ? tenantProposals.proposals.filter(item => item.status === 'pending').length
                : 0,
              pendingTenantParticipations: permissions.canViewTenantParticipations
                ? tenantParticipations.participations.filter(item => item.status === 'pending').length
                : 0,
              errors: [
                ...(permissions.canViewRegistrations && registrations.regError
                  ? [{ label: 'Pendaftaran', message: registrations.regError }]
                  : []),
                ...(drafts.draftError ? [{ label: 'Draf event', message: drafts.draftError }] : []),
                ...(permissions.canViewExhibitions && exhibitions.loadError
                  ? [{ label: 'Pameran & aktivasi', message: exhibitions.loadError }]
                  : []),
                ...(permissions.canViewTenantProposals && tenantProposals.loadError
                  ? [{ label: 'Kolaborasi tenant', message: tenantProposals.loadError }]
                  : []),
                ...(permissions.canViewTenantParticipations && tenantParticipations.loadError
                  ? [{ label: 'Partisipasi tenant', message: tenantParticipations.loadError }]
                  : []),
              ],
            }}
          />
          <CommandCenterSummary
            activeDrafts={drafts.activeDrafts}
            annualThemes={events.annualThemes}
            communityRegistrations={registrations.communityRegistrations}
            exhibitionLeads={exhibitions.leads}
            tenantProposals={tenantProposals.proposals}
            tenantParticipations={tenantParticipations.participations}
            draftsError={drafts.draftError}
            registrationsLoading={registrations.isRegLoading}
            queueErrors={{ registrations: registrations.regError, exhibitions: exhibitions.loadError, tenantProposals: tenantProposals.loadError, tenantParticipations: tenantParticipations.loadError }}
            queueRetries={{ registrations: registrations.onRetry, exhibitions: exhibitions.onRetry, tenantProposals: tenantProposals.onRetry, tenantParticipations: tenantParticipations.onRetry }}
            permissions={permissions}
          />
          <CommandCenterAgenda
            ongoingEvents={agendaEvents.ongoing}
            upcomingEvents={agendaEvents.upcoming}
            error={events.error}
            onDetail={handlers.handleDetailClick}
          />
          <CommandCenterDirectory
            activeDrafts={drafts.activeDrafts}
            annualThemes={events.annualThemes}
            communityRegistrations={registrations.communityRegistrations}
            exhibitionLeads={exhibitions.leads}
            tenantProposals={tenantProposals.proposals}
            tenantParticipations={tenantParticipations.participations}
            registrationsLoading={registrations.isRegLoading}
            queueErrors={{ registrations: registrations.regError, exhibitions: exhibitions.loadError, tenantProposals: tenantProposals.loadError, tenantParticipations: tenantParticipations.loadError }}
            permissions={permissions}
          />
        </section>
      )}

      {/* 1b. Insight Cerdas — kini halaman tersendiri, bukan menyatu di Pusat
          Komando. Panelnya tinggi (ringkasan AI + saringan + daftar aksi
          bertombol), jadi menempelkannya di halaman yang dibuka harian hanya
          menambah gulir tanpa menambah keputusan. Pintu masuknya rail
          "Ringkasan" dan register "Semua modul" di Pusat Komando. */}
      {isAdmin && !permissions.isDemo && !permissions.isEoTenant && dashboardPath === '/insights' && (
        <section id="insights" className="scroll-mt-20 space-y-4">
          <p className="rounded-[var(--wf-radius-control)] bg-[var(--wf-board-2)] px-3 py-2 text-xs text-[var(--wf-ink-muted)]">
            Temuan dihitung di browser dari data yang sudah dimuat halaman ini. Ringkasan AI hanya merangkum temuan tersebut, bukan meramalkan.
          </p>
          {insightContext.error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-600/10 p-3 text-xs text-red-700 dark:border-red-800 dark:text-red-300"
            >
              <span className="flex-1">{insightContext.error}</span>
            </div>
          )}
          <EventInsightsPanel
            events={events.events}
            activeDrafts={drafts.activeDrafts}
            communityRegistrations={registrations.communityRegistrations}
            areas={siteSettings.eventAreas}
            surveys={insightContext.surveys}
            exhibitionLeads={insightContext.exhibitionLeads}
            tenantProposals={insightContext.tenantProposals}
            tenantParticipations={insightContext.tenantParticipations}
            allowedPaths={allowedInsightPaths}
            onAction={handleInsightAction}
          />
        </section>
      )}

      {/* 2. Jadwal Event: hanya rute yang memilikinya. Pusat Komando tidak lagi
          merender salinan halaman ini; ia menaut ke sini (lihat ADR-009). */}
      {isAdmin && dashboardPath === '/events' && (
        <section id="views" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-80" />}>
            <DashboardViewsSection
              viewMode={view.viewMode}
              viewTabs={availableViewTabs}
              onSelectView={view.setViewMode}
              isAdmin={isAdmin}
              showInternalDraftFilter={canSeeInternalSchedule}
              canUseCalendarKanban={permissions.canEditEvents}
              canExportSchedulePdf={permissions.canExport}
              visibleEvents={events.visibleEvents}
              visibleStats={{ total: events.visibleStats.total }}
              holidays={events.holidays}
              error={events.error}
              searchQuery={filters.searchQuery}
              setSearchQuery={filters.setSearchQuery}
              activeFilter={filters.activeFilter}
              setActiveFilter={filters.setActiveFilter}
              activeCategory={filters.activeCategory}
              setActiveCategory={filters.setActiveCategory}
              activePriority={filters.activePriority}
              setActivePriority={filters.setActivePriority}
              activeMonth={filters.activeMonth}
              setActiveMonth={filters.setActiveMonth}
              visibleCategories={filters.visibleCategories}
              visibleMonths={filters.visibleMonths}
              areas={siteSettings.eventAreas}
              onEdit={permissions.canEditEvents ? handlers.handleEdit : undefined}
              onDelete={permissions.canDeleteEvents ? handlers.handleDeleteClick : undefined}
              onToggleVisibility={permissions.canEditEvents ? handlers.handleToggleVisibility : undefined}
              onDetail={handlers.handleDetailClick}
            />
          </Suspense>
        </section>
      )}


      {/* 3. Draft Queue */}
      {permissions.canViewDrafts && dashboardPath === '/drafts' && (
        <section id="draft-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-64" />}>
            <AdminDraftSection
              activeDrafts={drafts.activeDrafts}
              draftHistory={drafts.draftHistory}
              draftError={drafts.draftError}
              isDraftLoading={drafts.isDraftLoading}
              showDraftHistory={modalState.showDraftHistory}
              setShowDraftHistory={modalState.setShowDraftHistory}
              onAddDraft={permissions.canEditEvents ? handlers.handleAddDraft : undefined}
              onEditDraft={permissions.canEditEvents ? handlers.handleEditDraft : undefined}
              onDeleteDraft={permissions.canEditEvents ? handlers.handleDeleteDraft : undefined}
              onPublishDraft={permissions.canEditEvents ? handlers.handlePublishDraft : undefined}
              onDraftProgressChange={permissions.canEditEvents ? handlers.handleDraftProgressChange : undefined}
              onRestoreDraft={permissions.canEditEvents ? handlers.handleRestoreDraft : undefined}
              onRetry={drafts.onRetry}
            />
          </Suspense>
        </section>
      )}

      {/* Exhibitions — pameran & aktivasi */}
      {permissions.canViewExhibitions && dashboardPath === '/exhibitions' && (
        <section id="exhibitions-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-64" />}>
            <ExhibitionManager
              exhibitions={exhibitions.exhibitions}
              leads={exhibitions.leads}
              activations={exhibitions.activations}
              slots={exhibitions.slots}
              events={events.events}
              isLoading={exhibitions.isLoading}
              error={exhibitions.error}
              loadError={exhibitions.loadError}
              onRetry={exhibitions.onRetry}
              canDelete={permissions.canDeleteEvents}
              onSave={exhibitions.onSave}
              onDelete={exhibitions.onDelete}
              onTogglePublication={exhibitions.onTogglePublication}
              onReviewLead={exhibitions.onReviewLead}
              onPublishLead={exhibitions.onPublishLead}
              onSaveSlot={exhibitions.onSaveSlot}
              onDeleteSlot={exhibitions.onDeleteSlot}
              onGenerateSlots={exhibitions.onGenerateSlots}
              onLinkActivation={exhibitions.onLinkActivation}
              onUnlinkActivation={exhibitions.onUnlinkActivation}
              onConfirm={modalState.openConfirm}
              readOnly={!permissions.canEditEvents}
            />
          </Suspense>
        </section>
      )}

      {/* Kolaborasi Tenant — antrean pengajuan event dari tenant */}
      {permissions.canViewTenantProposals && dashboardPath === '/tenant-proposals' && (
        <section id="tenant-proposals-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-64" />}>
            <TenantProposalManager
              proposals={tenantProposals.proposals}
              isLoading={tenantProposals.isLoading}
              error={tenantProposals.error}
              onRetry={tenantProposals.onRetry}
              onReview={tenantProposals.onReview}
              onSaveNotes={tenantProposals.onSaveNotes}
              onDelete={tenantProposals.onDelete}
              onConfirm={modalState.openConfirm}
              readOnly={!permissions.canEditEvents}
            />
          </Suspense>
        </section>
      )}

      {/* Partisipasi Tenant — antrean open booth & voucher per event */}
      {permissions.canViewTenantParticipations && dashboardPath === '/tenant-participations' && (
        <section id="tenant-participations-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-64" />}>
            <TenantParticipationManager
              participations={tenantParticipations.participations}
              isLoading={tenantParticipations.isLoading}
              error={tenantParticipations.error}
              onRetry={tenantParticipations.onRetry}
              onReview={tenantParticipations.onReview}
              onSaveNotes={tenantParticipations.onSaveNotes}
              onSaveCorrection={tenantParticipations.onSaveCorrection}
              onDelete={tenantParticipations.onDelete}
              onConfirm={modalState.openConfirm}
              readOnly={!permissions.canEditEvents}
            />
          </Suspense>
        </section>
      )}

      {/* 4. Community Registrations */}
      {permissions.canViewRegistrations && dashboardPath === '/registrations' && (
        <section id="registrations" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-40" />}>
            <CommunityRegistrationSection
              registrations={registrations.communityRegistrations}
              isLoading={registrations.isRegLoading}
              error={registrations.regError}
              onRetry={registrations.onRetry}
              onDetail={handlers.handleRegDetail}
              draftEvents={drafts.draftEvents}
              events={events.events}
              onCreateDraft={permissions.canManageSettings ? handlers.handleCreateEventFromRegistration : undefined}
              readOnly={!permissions.canManageSettings}
            />
          </Suspense>
        </section>
      )}

      {/* 5. Tema Tahunan — admin */}
      {permissions.canViewThemes && dashboardPath === '/themes' && (
        <section id="themes" className="scroll-mt-20 space-y-4">
          <p className="text-sm text-[var(--wf-ink-muted)]">
            Kelompokkan program menurut periode agar susunan tema tahunan mudah dipindai.
          </p>
          {events.error && events.annualThemes.length > 0 && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">
              <span className="flex-1">Daftar tema mungkin belum terbaru. {events.error}</span>
              {events.onRetry && (
                <Button type="button" variant="ghost" onClick={events.onRetry}>Coba lagi</Button>
              )}
            </div>
          )}
          {events.error && events.annualThemes.length === 0 ? (
            <div role="alert" className="ui-dashboard-surface flex flex-wrap items-center gap-3 p-4">
              <p className="flex-1 text-sm text-[var(--wf-danger)]">
                Tema tahunan gagal dimuat. {events.error}
              </p>
              {events.onRetry && (
                <Button type="button" variant="outline" onClick={events.onRetry}>
                  Coba lagi
                </Button>
              )}
            </div>
          ) : events.annualThemes.length === 0 ? (
            <div className="ui-dashboard-surface p-6">
              <Empty className="border-0 bg-transparent p-0">
                <EmptyTitle className="text-sm font-semibold text-[var(--wf-ink)]">Belum ada tema tahunan</EmptyTitle>
                <EmptyDescription className="text-sm text-[var(--wf-ink-muted)]">
                  Tambah tema untuk menyusun agenda setahun; tema aktif tampil di Pusat Komando.
                </EmptyDescription>
                {permissions.canManageThemes && (
                  <Button type="button" onClick={handlers.handleAddTheme}>Tambah tema</Button>
                )}
              </Empty>
            </div>
          ) : (
            <Suspense fallback={<SectionFallback height="h-40" />}>
              <QuarterTimeline themes={events.annualThemes} isAdmin onEditTheme={permissions.canManageThemes ? handlers.handleEditTheme : undefined} onDeleteTheme={permissions.canManageThemes ? handlers.handleDeleteTheme : undefined} />
            </Suspense>
          )}
        </section>
      )}

      {/* Public: 1. Featured Events */}
      {!isAdmin && (events.ongoingEvents.length > 0 || events.upcomingEvents.length > 0) && (
        <section id="featured" className="space-y-4 scroll-mt-32 sm:space-y-5">
          {events.ongoingEvents.length > 0 && (
            <Suspense fallback={<SectionFallback height="h-40" />}>
              <FeaturedEvents events={events.ongoingEvents} title="Sedang Berlangsung" accent="live" icon={<Radio className="h-4 w-4 animate-pulse text-[var(--wf-live)]" />} onDetail={handlers.handleDetailClick} />
            </Suspense>
          )}
          {events.upcomingEvents.length > 0 && (
            <Suspense fallback={<SectionFallback height="h-40" />}>
              <FeaturedEvents events={events.upcomingEvents.slice(0, 3)} title="Segera Dimulai" accent="action" icon={<Clock3 className="h-4 w-4 text-[var(--wf-action)]" />} onDetail={handlers.handleDetailClick} />
            </Suspense>
          )}
        </section>
      )}

      {/* Public: 2. Ringkasan */}
      {!isAdmin && (
        <section id="summary" className="scroll-mt-32">
          <DashboardStats stats={events.visibleStats} compact />
        </section>
      )}

      {/* Public: 3. Kalender Event */}
      {!isAdmin && (
        <section id="calendar" className="space-y-3 scroll-mt-32">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--wf-ink)]">Kalender Event</h2>
            <p className="text-sm text-[var(--wf-ink-muted)]">Lihat semua event publik dalam tampilan kalender.</p>
          </div>
          <Suspense fallback={<SectionFallback height="h-[28rem]" />}>
            <DashboardCalendarView events={events.publicEvents} holidays={events.holidays} onDetail={handlers.handleDetailClick} />
          </Suspense>
        </section>
      )}

      {/* Public: Jadwal Event (landing) */}
      {!isAdmin && dashboardPath === '/' && (
        <section id="views" className="scroll-mt-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--wf-ink)]">Daftar Acara</h2>
              <p className="mt-0.5 text-sm text-[var(--wf-ink-muted)]">Jelajahi jadwal acara publik</p>
            </div>
            <ViewToggle
              tabs={availableViewTabs}
              viewMode={view.viewMode}
              onSelect={view.setViewMode}
            />
          </div>
          <Suspense fallback={<SectionFallback height="h-80" />}>
            <DashboardViewsSection
              viewMode={view.viewMode}
              isAdmin={isAdmin}
              showInternalDraftFilter={canSeeInternalSchedule}
              canUseCalendarKanban={permissions.canEditEvents}
              canExportSchedulePdf={permissions.canExport}
              visibleEvents={events.visibleEvents}
              visibleStats={{ total: events.visibleStats.total }}
              holidays={events.holidays}
              error={events.error}
              searchQuery={filters.searchQuery}
              setSearchQuery={filters.setSearchQuery}
              activeFilter={filters.activeFilter}
              setActiveFilter={filters.setActiveFilter}
              activeCategory={filters.activeCategory}
              setActiveCategory={filters.setActiveCategory}
              activePriority={filters.activePriority}
              setActivePriority={filters.setActivePriority}
              activeMonth={filters.activeMonth}
              setActiveMonth={filters.setActiveMonth}
              visibleCategories={filters.visibleCategories}
              visibleMonths={filters.visibleMonths}
              areas={siteSettings.eventAreas}
              onEdit={permissions.canEditEvents ? handlers.handleEdit : undefined}
              onDelete={permissions.canDeleteEvents ? handlers.handleDeleteClick : undefined}
              onToggleVisibility={permissions.canEditEvents ? handlers.handleToggleVisibility : undefined}
              onDetail={handlers.handleDetailClick}
            />
          </Suspense>
        </section>
      )}
      {/* 7. Analytics */}
      {permissions.canViewSurvey && dashboardPath === '/analytics' && (
        <section id="category-chart" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-80" />}>
            <AnalyticsDashboard events={events.events} />
          </Suspense>
        </section>
      )}

      {/* 8. Survey Kepuasan */}
      {permissions.canViewSurvey && dashboardPath === '/survey' && (
        <section id="survey-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <SurveyDashboard
              events={surveyEvents}
              readOnly={!permissions.canManageSurvey}
              canExport={permissions.canExportSurvey}
            />
          </Suspense>
        </section>
      )}

      {/* 8b. Tenant Self-Assessment */}
      {permissions.canViewTenantSurveys && dashboardPath === '/tenant-surveys' && (
        <section id="tenant-surveys-section" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <TenantSurveyPage
              events={tenantSurveyEvents}
              isAdmin={permissions.canEditEvents}
              canWrite={permissions.canEditEvents || permissions.isEoTenant}
              isSuperadmin={auth.isSuperadmin}
              canExportCsv={permissions.canExportTenantSurveyCsv}
              canViewResults={permissions.canViewTenantSurveyResults}
              // Analitik server-side: staff/TR/demo (bukan eo_tenant).
              canViewAnalytics={permissions.canViewTenantSurveyResults || permissions.isDemo}
            />
          </Suspense>
        </section>
      )}

      {/* 9. User Management */}
      {permissions.canViewUsers && dashboardPath === '/users' && (
        <section id="user-management" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <UserManagement
              readOnly={!permissions.canManageUsers}
              currentUserId={auth.user?.id}
              assignableEvents={events.events.map(e => ({ id: e.id, acara: e.acara }))}
            />
          </Suspense>
        </section>
      )}

      {/* 10. Activity Log */}
      {permissions.canViewActivityLog && dashboardPath === '/activity-log' && (
        <section id="activity-log" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <ActivityLog />
          </Suspense>
        </section>
      )}

      {/* 11. Konten — satu rute per modul (dulu modal, kini halaman).
          Gate di sini memakai flag *View* yang sama dengan rail
          (`dashboardNavigation.tsx`), bukan `canManageSettings`. Sebelumnya
          rail memakai `canViewSettings` sementara badan memakai
          `canManageSettings`, sehingga akun demo — yang melihat semua menu
          tapi tidak boleh mengubah — mendarat di halaman kosong. Modul
          menerima `readOnly` dan menyembunyikan aksi mutasi; backend tetap
          menolak tulis dari demo (allowlist `READ_ONLY_ACTIONS`). */}
      {permissions.canViewSettings && dashboardPath === '/content/landing' && (
        <section id="content-landing" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <InstagramSettingsModal
              posts={siteSettings.instagramPosts}
              onSave={handlers.handleSaveInstagramPosts}
              heroImageUrl={siteSettings.heroImageUrl}
              onSaveHeroImage={handlers.handleSaveHeroImage}
              readOnly={readOnly}
              loadError={siteSettings.loadError}
            />
          </Suspense>
        </section>
      )}

      {permissions.canViewSettings && dashboardPath === '/content/galeri' && (
        <section id="content-galeri" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <AlbumManagerModal
              pastEvents={events.events.filter(e => e.status === 'past')}
              annualThemes={events.annualThemes}
              readOnly={readOnly}
            />
          </Suspense>
        </section>
      )}

      {permissions.canViewSettings && dashboardPath === '/content/foto-area' && (
        <section id="content-foto-area" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <EventAreaManagerModal readOnly={readOnly} onAreasChanged={siteSettings.refreshEventAreas} />
          </Suspense>
        </section>
      )}

      {permissions.canViewSettings && dashboardPath === '/content/surat' && (
        <section id="content-surat" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <LetterWorkspace events={events.events} readOnly={readOnly} />
          </Suspense>
        </section>
      )}

      {permissions.canViewSettings && dashboardPath === '/content/berita' && (
        <section id="content-berita" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <NewsManagerModal readOnly={readOnly} />
          </Suspense>
        </section>
      )}

      {permissions.canViewSponsorship && dashboardPath === '/content/sponsorship' && (
        <section id="content-sponsorship" className="scroll-mt-20">
          <Suspense fallback={<SectionFallback height="h-48" />}>
            <SponsorManagerModal readOnly={readOnly} />
          </Suspense>
        </section>
      )}

      {/* Public: 5. Tema Tahunan */}
      {!isAdmin && (
        <section id="themes" className="scroll-mt-32">
          <Suspense fallback={<SectionFallback height="h-40" />}>
            <QuarterTimeline themes={events.annualThemes} />
          </Suspense>
        </section>
      )}
    </DashboardShell>
  );
}
