import { useState, useCallback, useEffect, useMemo, Suspense, lazy, type ComponentProps } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import { ScrollToTop } from './components/nav/ScrollToTop';
import { DashboardSkeleton } from './components/ui/DashboardSkeleton';
import { ToastContainer } from './components/ui/ToastContainer';
import type { SectionNavItem } from './components/ui/SectionNav';
import type { DashboardPageAuth, DashboardPageEvents, DashboardPageDrafts, DashboardPageExhibitions, DashboardPageTenantProposals, DashboardPageTenantParticipations, DashboardPageFilters, DashboardPageView, DashboardPageHandlers, DashboardPageModalState, DashboardPageModalData, DashboardPageRegistrations, DashboardPageSiteSettings } from './components/dashboard/DashboardPage';
import { getAllowedDashboardPaths, getDefaultDashboardPath, getDefaultAppPath } from './components/dashboard/dashboardNavigation';
import { deriveCommunityStats } from './components/community/communityStats';
import { useEvents } from './hooks/useEvents';
import { useDraftEvents } from './hooks/useDraftEvents';
import { useToast } from './hooks/useToast';
import { useAuth } from './hooks/useAuth';
import { usePermission } from './hooks/usePermission';
import { useExhibitions } from './hooks/useExhibitions';
import { useTenantEventProposals } from './hooks/useTenantEventProposals';
import { useTenantParticipations } from './hooks/useTenantParticipations';
import { useDashboardHandlers } from './hooks/useDashboardHandlers';
import { useConfirmDialog } from './components/modals/useConfirmDialog';
import { ViewMode } from './types';
import mallLogo from './assets/brand/LOGOMETMAL2016-01.svg';

const DashboardPage = lazy(() => import('./components/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const DashboardShell = lazy(() => import('./components/dashboard/DashboardShell').then(m => ({ default: m.DashboardShell })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
// `EventDetailModal` dipakai halaman PUBLIK (`/`, `/events`). Modulnya
// mengimpor `ModalWrapper` (shadcn `Dialog`) secara statis, jadi `lazy()` saja
// TIDAK cukup: elemen lazy yang tetap dirender saat boot langsung memicu
// import()-nya dan menyeret Dialog + Radix ke initial load halaman publik.
// Karena itu render-nya digerbangi `isOpen` — pola yang sama dengan
// `DashboardModals` di dashboard — sehingga dialog baru diunduh saat pengguna
// benar-benar membuka detail event.
const EventDetailModal = lazy(() => import('./components/modals/EventDetailModal').then(m => ({ default: m.EventDetailModal })));

/**
 * Detail event untuk halaman publik — md-free dan tidak memuat apa pun sampai
 * benar-benar dibuka.
 *
 * `Suspense fallback={null}` meniru `useConfirmDialog`/`ModalWrapper`: batas
 * Suspense TERDEKAT menahan suspend saat chunk modal diunduh, supaya skeleton
 * halaman penuh (boundary rute di bawah) tidak berkedip di tengah interaksi.
 */
function PublicEventDetailModal({
  events: _adminEvents,
  ...props
}: ComponentProps<typeof EventDetailModal>) {
  // Modal harus tetap ter-mount saat `isOpen` turun ke false: Radix baru
  // mengembalikan fokus ke pemicu lewat `onCloseAutoFocus` saat dialog
  // menutup sendiri. Dulu `if (!props.isOpen) return null` mencabut seluruh
  // dialog pada commit yang sama dengan klik Tutup/Escape, sehingga fokus
  // jatuh ke `<body>` (diukur 2026-11-21). Gerbang lazy tetap berlaku: tidak
  // ada yang diunduh sampai pengguna pertama kali membuka detail.
  const [hasOpened, setHasOpened] = useState(props.isOpen);
  const [lastEvent, setLastEvent] = useState(props.event);
  useEffect(() => {
    if (!props.isOpen) return;
    setHasOpened(true);
    setLastEvent(props.event);
  }, [props.isOpen, props.event]);

  if (!hasOpened || !lastEvent) return null;
  return (
    <Suspense fallback={null}>
      <EventDetailModal {...props} event={lastEvent} />
    </Suspense>
  );
}
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage').then(m => ({ default: m.AdminLoginPage })));
const AdminLoginModal = lazy(() => import('./components/modals/AdminLoginModal').then(m => ({ default: m.AdminLoginModal })));

const CommunityLandingPage = lazy(() => import('./pages/CommunityLandingPage').then(m => ({ default: m.CommunityLandingPage })));
const EventSubmissionPage = lazy(() => import('./pages/EventSubmissionPage').then(m => ({ default: m.EventSubmissionPage })));
const EventsLandingPage = lazy(() => import('./pages/EventsLandingPage').then(m => ({ default: m.EventsLandingPage })));
const EventPublicDetailPage = lazy(() => import('./pages/EventPublicDetailPage').then(m => ({ default: m.EventPublicDetailPage })));
const GalleryIndexPage = lazy(() => import('./pages/GalleryIndexPage').then(m => ({ default: m.GalleryIndexPage })));
const GalleryAlbumPage = lazy(() => import('./pages/GalleryAlbumPage').then(m => ({ default: m.GalleryAlbumPage })));
const NewsIndexPage = lazy(() => import('./pages/NewsIndexPage').then(m => ({ default: m.NewsIndexPage })));
const NewsArticlePage = lazy(() => import('./pages/NewsArticlePage').then(m => ({ default: m.NewsArticlePage })));
const SponsorLandingPage = lazy(() => import('./pages/SponsorLandingPage').then(m => ({ default: m.SponsorLandingPage })));
const DocsPage = lazy(() => import('./pages/DocsPage').then(m => ({ default: m.DocsPage })));
// Lab motion: bench GSAP, sengaja tidak ditautkan dari nav mana pun dan hanya
// ada di build dev. `vite build` meng-inline `import.meta.env.DEV` jadi false,
// sehingga lazy import halaman ini ikut dibuang dari bundle produksi.
const MotionLabPage = import.meta.env.DEV
  ? lazy(() => import('./pages/MotionLabPage').then(m => ({ default: m.MotionLabPage })))
  : null;
const TenantDirectoryPage = lazy(() => import('./pages/TenantDirectoryPage').then(m => ({ default: m.TenantDirectoryPage })));
const CommunityDirectoryPage = lazy(() => import('./pages/CommunityDirectoryPage').then(m => ({ default: m.CommunityDirectoryPage })));
const ExhibitionsLandingPage = lazy(() => import('./pages/ExhibitionsLandingPage').then(m => ({ default: m.ExhibitionsLandingPage })));
const RegistrationPage = lazy(() => import('./pages/RegistrationPage').then(m => ({ default: m.RegistrationPage })));
const TenantCollaborationPage = lazy(() => import('./pages/TenantCollaborationPage').then(m => ({ default: m.TenantCollaborationPage })));
const TenantParticipationPage = lazy(() => import('./pages/TenantParticipationPage').then(m => ({ default: m.TenantParticipationPage })));
const SurveyPage = lazy(() => import('./components/survey/SurveyPage'));
const PublicLetterViewer = lazy(() => import('./pages/PublicLetterViewer').then(m => ({ default: m.PublicLetterViewer })));
const TenantSurveyPublicPage = lazy(() => import('./components/survey/TenantSurveyPublicPage'));
const TenantSurveyEventPicker = lazy(() => import('./components/survey/TenantSurveyEventPicker'));
const DigitalPosterPage = lazy(() => import('./pages/DigitalPosterPage').then(m => ({ default: m.DigitalPosterPage })));
const TenantSurveyResultsPage = lazy(() => import('./components/survey/TenantSurveyResultsPage'));
function RedirectToTenantSurveyResults() {
  return <Navigate to="/tenant-survey-results" replace />;
}

/**
 * `/tenant-survey-results` tidak punya section `featured/summary/calendar/views/themes`
 * (itu milik halaman Event). Sebelumnya daftar yang sama dikirim ke rute ini,
 * jadi lima tab di rail tidak melakukan apa-apa. `SectionNav` menyembunyikan
 * dirinya saat daftar kosong — chrome shell tetap, tanpa tab mati. Konstanta
 * modul (bukan literal `[]`) menjaga referensi stabil agar efek observer
 * `SectionNav` tidak dipasang ulang tiap render.
 */
const TENANT_SURVEY_SECTION_ITEMS: SectionNavItem[] = [];
export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboardRoute = location.pathname.startsWith('/dashboard');
  const dashboardPath = location.pathname.replace('/dashboard', '') || '/';
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    const dark = saved === 'dark';
    if (dark) document.documentElement.classList.add('dark');
    return dark;
  });
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const auth = useAuth();
  const permissions = usePermission(auth.user);
  // Route-aware fetch: data modul hanya ditarik saat modulnya (atau Pusat
  // Komando yang memakai badge/antrian) aktif — mencegah 429 prefetch global
  // saat superadmin berpindah rute cepat. Hook tetap menerima boolean saja.
  const exhibitions = useExhibitions(isDashboardRoute && permissions.canViewExhibitions && ['/', '/exhibitions'].includes(dashboardPath));
  const tenantProposals = useTenantEventProposals(isDashboardRoute && permissions.canViewTenantProposals && ['/', '/tenant-proposals'].includes(dashboardPath));
  const tenantParticipations = useTenantParticipations(isDashboardRoute && permissions.canViewTenantParticipations && ['/', '/tenant-participations'].includes(dashboardPath));
  const isAdmin = permissions.canViewDashboard;
  const canSeeInternalSchedule = permissions.canViewInternalSchedule;
  const { toasts, showToast, removeToast } = useToast();
  // Dialog konfirmasi promise-based — pengganti window.confirm() di seluruh dashboard
  const confirmDialog = useConfirmDialog();
  const {
    events, filteredEvents,
    searchQuery, setSearchQuery,
    activeFilter, setActiveFilter,
    activeCategory, setActiveCategory,
    activePriority, setActivePriority,
    activeMonth, setActiveMonth,
    addEvent, updateEvent, setEventVisibility, deleteEvent,
    addRecurringEvents, deleteRecurringSeries,
    addTheme, updateTheme, deleteTheme,
    annualThemes,
    holidays,
    isLoading,
    error,
    getLastError,
    refreshEvents,
  } = useEvents({
    realtime: location.pathname.startsWith('/dashboard'),
    // Admin/demo melihat jadwal internal → daftar lengkap (termasuk event yang
    // disembunyikan dari halaman publik) supaya bisa ditampilkan kembali.
    // Dibatasi ke route dashboard: dua kanal data tetap terpisah (AGENTS.md),
    // jadi halaman publik tidak pernah menarik daftar admin meski sedang login.
    includeHidden: canSeeInternalSchedule && location.pathname.startsWith('/dashboard'),
    // Tahan fetch HANYA di route dashboard sampai /auth/me selesai: kalau
    // tidak, dashboard sempat memakai channel publik (draft tak ikut) sebelum
    // role diketahui. Halaman publik tidak perlu menunggu sesi.
    enabled: !location.pathname.startsWith('/dashboard') || !auth.isLoading,
  });
  const {
    draftEvents,
    activeDrafts,
    draftHistory,
    isLoading: isDraftLoading,
    error: draftError,
    refreshDrafts,
    addDraft,
    updateDraft,
    deleteDraft,
    publishDraft,
    restoreDraft,
    getMutationError,
  } = useDraftEvents(isDashboardRoute && canSeeInternalSchedule && ['/', '/drafts', '/insights'].includes(dashboardPath));

  const toggleDark = useCallback(() => {
    const next = !document.documentElement.classList.contains('dark');
    const commit = () => {
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      setIsDark(next);
    };
    const startViewTransition = (document as Document & {
      startViewTransition?: (callback: () => void) => Promise<unknown>;
    }).startViewTransition;
    if (typeof startViewTransition === 'function') {
      Promise.resolve(startViewTransition.call(document, commit)).catch(() => commit());
    } else {
      commit();
    }
  }, [setIsDark]);

  const {
    showLoginModal, setShowLoginModal,
    showCrudModal, setShowCrudModal,
    showDraftModal, setShowDraftModal,
    showDeleteModal, setShowDeleteModal,
    showDetailModal, setShowDetailModal,
    showDraftHistory, setShowDraftHistory,
    showThemeModal, setShowThemeModal,
    editingEvent, setEditingEvent,
    editingDraft, setEditingDraft,
    editingTheme, setEditingTheme,
    deletingEvent, setDeletingEvent,
    detailEvent, setDetailEvent,
    instagramPosts,
    heroImageUrl,
    landingAlbums,
    eventAreas,
    refreshEventAreas,
    communityRegistrations,
    isRegLoading,
    regError,
    refreshRegistrations,
    showRegDetail, setShowRegDetail,
    selectedRegistration, setSelectedRegistration,
    initialEventData, setInitialEventData,
    handleRegDetail,
    handleUpdateRegStatus,
    handleCreateEventFromRegistration,
    handleSaveInstagramPosts,
    handleSaveHeroImage,
    handleLogout,
    handleAddNew,
    handleEdit,
    handleAddDraft,
    handleEditDraft,
    handleAddTheme,
    handleEditTheme,
    handleSaveTheme,
    handleDeleteTheme,
    handleDeleteClick,
    handleDetailClick,
    handleToggleVisibility,
    handleSave,
    handleSaveBatch,
    handleDeleteSeries,
    handleDeleteConfirm,
    handleSaveDraft,
    handleDeleteDraft,
    handlePublishDraft,
    handleDraftProgressChange,
    handleRestoreDraft,
  } = useDashboardHandlers({
    showToast,
    logout: auth.logout,
    events,
    getLastError,
    addEvent,
    updateEvent,
    setEventVisibility,
    deleteEvent,
    addRecurringEvents,
    deleteRecurringSeries,
    addTheme,
    updateTheme,
    deleteTheme,
    refreshEvents,
    draftEvents,
    addDraft,
    updateDraft,
    deleteDraft,
    publishDraft,
    restoreDraft,
    getMutationError,
    canViewRegistrations: permissions.canViewRegistrations,
    dashboardPath,
    isDashboardRoute: location.pathname.startsWith('/dashboard'),
    // Formulir survei anonim tanpa header publik: jangan prefetch konten
    // publik (instagram/hero/album/area) di sana.
    prefetchPublic: !(
      location.pathname.startsWith('/survey/') ||
      location.pathname === '/tenant-survey' ||
      location.pathname.startsWith('/tenant-survey/')
    ),
    confirm: confirmDialog.confirm,
    draftError,
  });

  const publicEvents = useMemo(() => events.filter(e => e.status !== 'draft'), [events]);
  // Satu derivasi untuk semua permukaan publik — lihat communityStats.ts (C2).
  const communityStats = useMemo(() => deriveCommunityStats(publicEvents), [publicEvents]);
  const visibleEvents = useMemo(
    () => filteredEvents.filter(e => canSeeInternalSchedule || e.status !== 'draft'),
    [filteredEvents, canSeeInternalSchedule]
  );
  const scheduleSource = canSeeInternalSchedule ? visibleEvents : publicEvents;
  const ongoingEvents = useMemo(() => scheduleSource.filter(e => e.status === 'ongoing'), [scheduleSource]);
  const upcomingEvents = useMemo(() => scheduleSource.filter(e => e.status === 'upcoming'), [scheduleSource]);
  const visibleCategories = useMemo(() => {
    const source = canSeeInternalSchedule ? events : publicEvents;
    const normalized = source.flatMap(e => e.categories).flatMap(c => String(c || '').split(/[|,]/)).map(c => c.trim()).filter(Boolean);
    return ['Semua', ...new Set(normalized)];
  }, [canSeeInternalSchedule, events, publicEvents]);
  const visibleMonths = useMemo(() => {
    const source = canSeeInternalSchedule ? events : publicEvents;
    return ['Semua', ...new Set(source.map(e => e.month))];
  }, [canSeeInternalSchedule, events, publicEvents]);
  const visibleStats = useMemo(() => {
    const source = canSeeInternalSchedule ? events : publicEvents;
    return { total: source.length, ongoing: source.filter(e => e.status === 'ongoing').length, upcoming: source.filter(e => e.status === 'upcoming').length, past: source.filter(e => e.status === 'past').length };
  }, [canSeeInternalSchedule, events, publicEvents]);

  const publicSectionItems = useMemo(() => [
    ...((ongoingEvents.length > 0 || upcomingEvents.length > 0) ? [{ id: 'featured', label: 'Segera Hadir' }] : []),
    { id: 'summary', label: 'Ringkasan' },
    { id: 'calendar', label: 'Kalender' },
    { id: 'views', label: 'Daftar Acara' },
    { id: 'themes', label: 'Tema Tahunan' },
  ], [ongoingEvents.length, upcomingEvents.length]);
  const allowedDashboardPaths = useMemo(() => new Set(getAllowedDashboardPaths(permissions)), [permissions]);
  const defaultDashboardPath = useMemo(() => getDefaultDashboardPath(permissions), [permissions]);
  useEffect(() => { if (!canSeeInternalSchedule && activeFilter === 'draft') setActiveFilter('Semua'); }, [canSeeInternalSchedule, activeFilter, setActiveFilter]);
  useEffect(() => { if (!permissions.canEditEvents && (viewMode === 'calendar' || viewMode === 'kanban')) setViewMode('table'); }, [permissions.canEditEvents, viewMode]);
  useEffect(() => { if (!isAdmin && activePriority !== 'Semua') setActivePriority('Semua'); }, [isAdmin, activePriority, setActivePriority]);
  useEffect(() => { if (!visibleCategories.includes(activeCategory)) setActiveCategory('Semua'); }, [visibleCategories, activeCategory, setActiveCategory]);
  useEffect(() => { if (!visibleMonths.includes(activeMonth)) setActiveMonth('Semua'); }, [visibleMonths, activeMonth, setActiveMonth]);

  useEffect(() => {
    // Tunggu sesi selesai dicek: `isLoading` event hanya menandakan fetch
    // kanal data, bukan status auth. Redirect berbasis role yang belum
    // diketahui bisa menendang tenant ke halaman yang salah.
    if (auth.isLoading || isLoading) return;
    if (permissions.isTenantRelation && !permissions.canEditEvents) {
      if (location.pathname.startsWith('/dashboard')) navigate('/tenant-survey-results', { replace: true });
      return;
    }
    if (!location.pathname.startsWith('/dashboard')) return;
    if (!permissions.canViewDashboard) return;
    if (!allowedDashboardPaths.has(dashboardPath)) {
      navigate(getDefaultAppPath(permissions), { replace: true });
    }
  }, [auth.isLoading, allowedDashboardPaths, dashboardPath, defaultDashboardPath, isLoading, location.pathname, navigate, permissions]);

  // ─── Build sub-props for DashboardPage ───────────────────────
  const [hasOpenedLoginModal, setHasOpenedLoginModal] = useState(showLoginModal);
  useEffect(() => {
    if (showLoginModal) setHasOpenedLoginModal(true);
  }, [showLoginModal]);

  const dpAuth: DashboardPageAuth = { user: auth.user, isSuperadmin: auth.isSuperadmin, login: auth.login };
  const dpEvents: DashboardPageEvents = { events, publicEvents, visibleEvents, visibleStats, ongoingEvents, upcomingEvents, holidays, annualThemes, error };
  const dpDrafts: DashboardPageDrafts = { activeDrafts, draftHistory, draftEvents, isDraftLoading, draftError, onRetry: refreshDrafts };
  const dpExhibitions: DashboardPageExhibitions = {
    exhibitions: exhibitions.exhibitions,
    leads: exhibitions.leads,
    activations: exhibitions.activations,
    slots: exhibitions.slots,
    isLoading: exhibitions.isLoading,
    error: exhibitions.error,
    loadError: exhibitions.loadError,
    onRetry: exhibitions.reload,
    onSave: exhibitions.saveExhibition,
    onDelete: exhibitions.removeExhibition,
    onTogglePublication: exhibitions.togglePublication,
    onReviewLead: exhibitions.reviewLead,
    onPublishLead: exhibitions.publishLead,
    onSaveSlot: exhibitions.saveSlot,
    onDeleteSlot: exhibitions.removeSlot,
    onGenerateSlots: (id: string) => exhibitions.generateSlots(id, {
      startTime: '06:30', endTime: '10:00', zoneName: 'Area Utama', capacity: 3,
    }),
    onLinkActivation: exhibitions.linkActivation,
    onUnlinkActivation: exhibitions.unlinkActivation,
  };
  const dpTenantProposals: DashboardPageTenantProposals = {
    proposals: tenantProposals.proposals,
    isLoading: tenantProposals.isLoading,
    error: tenantProposals.error,
    loadError: tenantProposals.loadError,
    onRetry: tenantProposals.reload,
    onReview: tenantProposals.reviewProposal,
    onSaveNotes: tenantProposals.saveNotes,
    onDelete: tenantProposals.removeProposal,
  };
  const dpTenantParticipations: DashboardPageTenantParticipations = {
    participations: tenantParticipations.participations,
    isLoading: tenantParticipations.isLoading,
    error: tenantParticipations.error,
    loadError: tenantParticipations.loadError,
    onRetry: tenantParticipations.reload,
    onReview: tenantParticipations.reviewParticipation,
    onSaveNotes: tenantParticipations.saveNotes,
    onSaveCorrection: tenantParticipations.saveCorrection,
    onDelete: tenantParticipations.removeParticipation,
  };
  const dpFilters: DashboardPageFilters = { searchQuery, setSearchQuery, activeFilter, setActiveFilter, activeCategory, setActiveCategory, activePriority, setActivePriority, activeMonth, setActiveMonth, visibleCategories, visibleMonths };
  const dpView: DashboardPageView = { viewMode, setViewMode };
  const dpHandlers: DashboardPageHandlers = { handleLogout, handleAddNew, handleEdit, handleAddDraft, handleEditDraft, handleAddTheme, handleEditTheme, handleSaveTheme, handleDeleteTheme, handleDeleteClick, handleDetailClick, handleToggleVisibility, handleSave, handleSaveBatch, handleDeleteSeries, handleDeleteConfirm, handleSaveDraft, handleDeleteDraft, handlePublishDraft, handleDraftProgressChange, handleRestoreDraft, handleUpdateRegStatus, handleCreateEventFromRegistration, handleSaveInstagramPosts, handleSaveHeroImage, handleRegDetail };
  const dpModalState: DashboardPageModalState = { showLoginModal, setShowLoginModal, showCrudModal, setShowCrudModal, showDraftModal, setShowDraftModal, showDeleteModal, setShowDeleteModal, showDetailModal, setShowDetailModal, showDraftHistory, setShowDraftHistory, showThemeModal, setShowThemeModal, openConfirm: confirmDialog.confirm };
  const dpModalData: DashboardPageModalData = { editingEvent, setEditingEvent, editingDraft, setEditingDraft, editingTheme, setEditingTheme, deletingEvent, setDeletingEvent, detailEvent, setDetailEvent, initialEventData, setInitialEventData };
  const dpRegistrations: DashboardPageRegistrations = { communityRegistrations, isRegLoading, regError, onRetry: refreshRegistrations, showRegDetail, setShowRegDetail, selectedRegistration, setSelectedRegistration };
  const dpSiteSettings: DashboardPageSiteSettings = { instagramPosts, heroImageUrl, landingAlbums, eventAreas, refreshEventAreas };
  return (
    <>
    <ScrollToTop />
    <Routes>
      {/* Community Landing Page */}
      <Route path="/" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <CommunityLandingPage
            isDark={isDark}
            onToggleDark={toggleDark}
            instagramPosts={instagramPosts}
            events={publicEvents}
            onEventDetail={handleDetailClick}
            heroImageUrl={heroImageUrl}
            albums={landingAlbums}
            areas={eventAreas}
            isLoading={isLoading}
            error={error}
            onRetry={() => { void refreshEvents(); }}
            stats={communityStats}
          />
          <PublicEventDetailModal
            isOpen={showDetailModal}
            event={detailEvent}
            onClose={() => { setShowDetailModal(false); setDetailEvent(null); }}
            events={publicEvents}
          />
        </Suspense>
      } />
      {/* Public event schedule landing */}
      <Route path="/events" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <EventsLandingPage
            isDark={isDark}
            onToggleDark={toggleDark}
            events={publicEvents}
            holidays={holidays}
            albums={landingAlbums}
            areas={eventAreas}
            themes={annualThemes}
            isLoading={isLoading}
            error={error}
            onRetry={() => { void refreshEvents(); }}
            onDetail={handleDetailClick}
          />
          <PublicEventDetailModal
            isOpen={showDetailModal}
            event={detailEvent}
            onClose={() => { setShowDetailModal(false); setDetailEvent(null); }}
            events={publicEvents}
          />
        </Suspense>
      } />

      {/* Public event detail — permalink shareable + OG via api/event-og rewrite */}
      <Route path="/events/:id" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <EventPublicDetailPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />

      {/* Gallery pages */}
      <Route path="/gallery" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <GalleryIndexPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      <Route path="/gallery/:slug" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <GalleryAlbumPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />

      {/* News / Blog pages */}
      <Route path="/news" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <NewsIndexPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      <Route path="/news/:slug" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <NewsArticlePage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Sponsorship landing */}
      <Route path="/sponsor" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <SponsorLandingPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Dokumentasi fitur — publik */}
      <Route path="/docs" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <DocsPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Lab motion — bench prototipe, hanya di build dev */}
      {import.meta.env.DEV && MotionLabPage && (
        <Route path="/motion-lab" element={
          <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
            <MotionLabPage isDark={isDark} onToggleDark={toggleDark} />
          </Suspense>
        } />
      )}
      {/* Kolaborasi (pameran & aktivasi marcomm) — publik */}
      <Route path="/kolaborasi" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <ExhibitionsLandingPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      <Route path="/kolaborasi/:id" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <ExhibitionsLandingPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Alias lama: tautan /pameran tidak boleh 404. */}
      <Route path="/pameran" element={<Navigate to="/kolaborasi" replace />} />
      <Route path="/pameran/:id" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <ExhibitionsLandingPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Tenant directory — publik */}
      <Route path="/tenants" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <TenantDirectoryPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Pendaftaran organisasi — halaman publik khusus */}
      <Route path="/daftar" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <RegistrationPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Pengajuan event publik — form EO/komunitas masuk antrian draft */}
      <Route path="/ajukan-event" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <EventSubmissionPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Kolaborasi tenant — pengajuan event/kerja sama tenant + lampiran proposal */}
      <Route path="/kolaborasi-tenant" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <TenantCollaborationPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Partisipasi tenant — pengajuan open booth & voucher per event + cek status */}
      <Route path="/partisipasi-tenant" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <TenantParticipationPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      <Route path="/community" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <CommunityDirectoryPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
      {/* Survey — standalone page */}
      <Route path="/survey/:eventId" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <SurveyPage />
        </Suspense>
      } />

      {/* Public Tenant Self-Assessment */}
      <Route path="/tenant-survey" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <div className="public-page min-h-screen bg-[var(--wf-page)] text-[var(--wf-ink)]">
            <main id="konten-utama" tabIndex={-1} className="public-main public-main--form outline-none">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img src={mallLogo} alt="Metropolitan Mall Bekasi" className="h-8 w-auto" />
                  <div className="hidden h-8 w-px bg-[var(--wf-rule)] sm:block" />
                  <span className="hidden text-xs font-bold uppercase tracking-widest text-[var(--wf-ink-muted)] sm:inline">Evaluasi Tenant</span>
                </div>
                <Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--wf-ink-muted)] transition hover:text-[var(--wf-accent)]">
                  Beranda
                </Link>
              </div>
              <div className="public-card overflow-hidden">
                <div className="border-b border-[var(--wf-rule)] bg-[var(--wf-tint)] px-5 py-6 sm:px-8">
                  <h1 className="text-2xl font-extrabold tracking-tight text-[var(--wf-ink)] sm:text-3xl">Evaluasi Dampak Event</h1>
                  <p className="mt-1 text-sm text-[var(--wf-ink-muted)]">Pilih event di bawah untuk mengisi survei tenant dan bantu kami memahami dampak event terhadap tenant kamu.</p>
                </div>
                <div className="px-5 py-6 sm:px-8"><TenantSurveyEventPicker /></div>
              </div>
              <p className="mt-6 text-center text-[11px] text-[var(--wf-ink-muted)]">&copy; {new Date().getFullYear()} Metropolitan Mall Bekasi &middot; Metland Coloring Life</p>
            </main>
          </div>
        </Suspense>
      } />
      <Route path="/tenant-survey/:eventId" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <TenantSurveyPublicPage />
        </Suspense>
      } />
      {/* Poster digital — tampilan kios layar penuh (tanpa header navigasi) */}
      <Route path="/digitalposter" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <DigitalPosterPage />
        </Suspense>
      } />

      {/* Public Letter Viewer */}
      <Route path="/letter/:id" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <PublicLetterViewer isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />

      {/* Tenant survey results — memakai shell rail yang sama dengan /dashboard/*
          agar chrome-nya konsisten (sebelumnya punya top bar sendiri). */}
      <Route path="/tenant-survey-results" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <div className="public-results">
          <DashboardShell
            isAdmin={isAdmin}
            isLoading={isLoading}
            isDark={isDark}
            onToggleDark={toggleDark}
            onLogout={handleLogout}
            user={auth.user}
            permissions={permissions}
            onLoginClick={() => setShowLoginModal(true)}
            ongoingCount={visibleStats.ongoing}
            publicSectionItems={TENANT_SURVEY_SECTION_ITEMS}
            modals={hasOpenedLoginModal ? (
              <Suspense fallback={null}>
                <AdminLoginModal
                  isOpen={showLoginModal}
                  onClose={() => setShowLoginModal(false)}
                  onEmailLogin={auth.login}
                />
              </Suspense>
            ) : null}
          >
            <TenantSurveyResultsPage events={events} canExport={permissions.canExportTenantSurveyAnalytics} publicMode />
          </DashboardShell>
          </div>
        </Suspense>
      } />

      {/* Legacy dashboard path → redirect ke /tenant-survey-results */}
      <Route path="/dashboard/tenant-survey-results" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <RedirectToTenantSurveyResults />
        </Suspense>
      } />

      {/* Dashboard routes */}
      <Route path="/dashboard/*" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={isAdmin} />}>
          {auth.isLoading ? (
            <DashboardSkeleton isAdmin />
          ) : isAdmin ? (<>
            <DashboardPage
              key={auth.user?.id ?? 'guest'}
              isAdmin={isAdmin}
              isLoading={isLoading}
              permissions={permissions}
              canSeeInternalSchedule={canSeeInternalSchedule}
              isDark={isDark}
              onToggleDark={toggleDark}
              dashboardPath={dashboardPath}
              publicSectionItems={publicSectionItems}
              auth={dpAuth}
              events={dpEvents}
              drafts={dpDrafts}
              exhibitions={dpExhibitions}
              tenantProposals={dpTenantProposals}
              tenantParticipations={dpTenantParticipations}
              filters={dpFilters}
              view={dpView}
              handlers={dpHandlers}
              modalState={dpModalState}
              modalData={dpModalData}
              registrations={dpRegistrations}
              siteSettings={dpSiteSettings}
            />
            {confirmDialog.dialog}
          </>) : (
            <AdminLoginPage
              onEmailLogin={auth.login}
              sessionError={auth.sessionError}
            />
          )}
        </Suspense>
      } />
      {/* Catch-all 404 — cegah blank page untuk URL tak dikenal */}
      <Route path="*" element={
        <Suspense fallback={<DashboardSkeleton isAdmin={false} />}>
          <NotFoundPage isDark={isDark} onToggleDark={toggleDark} />
        </Suspense>
      } />
    </Routes>
    {/* Kios poster digital memakai iframe layar penuh — toast error dari hook
        global (useAuth/useEvents) tidak boleh menimpa poster. */}
    {location.pathname !== '/digitalposter' && (
      <ToastContainer
        toasts={toasts}
        onRemove={removeToast}
        // Landing has a sticky bottom CTA on mobile; lift toasts clear of it.
        bottomOffsetClass={location.pathname === '/' ? 'bottom-24' : 'bottom-4'}
      />
    )}
    </>
  );
}