import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../DashboardPage';
import type { EventItem } from '../../../types';
import type { Permissions } from '../../../hooks/usePermission';

const tenantSurveySpy = vi.fn();

vi.mock('../../survey/TenantSurveyPage', () => ({
  default: (props: { events: EventItem[] }) => {
    tenantSurveySpy(props);
    return <div data-testid="tenant-survey-page" data-count={props.events.length} />;
  },
}));

vi.mock('../DashboardShell', () => ({
  DashboardShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../DashboardHeader', () => ({
  DashboardHeader: () => null,
}));

vi.mock('../DashboardModals', () => ({
  DashboardModals: () => null,
}));

const eoPermissions: Permissions = {
  canViewDashboard: true,
  canEditEvents: false,
  canDeleteEvents: false,
  canManageThemes: false,
  canManageSurvey: false,
  canViewSurvey: true,
  canViewTenantSurveyResults: false,
  canExportTenantSurveyAnalytics: false,
  canViewRegistrations: false,
  canManageSponsorship: false,
  canManageSettings: false,
  canManageUsers: false,
  canViewActivityLog: false,
  canExport: false,
  canExportSurvey: false,
  canExportTenantSurveyCsv: false,
  isReadOnly: false,
  isEoTenant: true,
  isTenantRelation: false,
  isDemo: false,
  canViewDrafts: false,
  canViewThemes: false,
  canViewExhibitions: false,
  canViewTenantProposals: false,
  canViewTenantParticipations: false,
  canViewUsers: false,
  canViewSettings: false,
  canViewSponsorship: false,
  canViewTenantSurveys: true,
  canViewInternalSchedule: false,
  role: 'eo_tenant',
};

const ev1 = { id: 'ev-1', acara: 'Event Satu', status: 'ongoing' } as EventItem;
const ev2 = { id: 'ev-2', acara: 'Event Dua', status: 'upcoming' } as EventItem;

describe('DashboardPage — eo_tenant assigned_events filtering (P1-21b)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('hanya meneruskan event yang ada di assigned_events ke TenantSurveyPage untuk eo_tenant', async () => {
    render(
      <MemoryRouter>
        <DashboardPage
          isAdmin
          isLoading={false}
          permissions={eoPermissions}
          canSeeInternalSchedule={false}
          isDark={false}
          onToggleDark={vi.fn()}
          dashboardPath="/tenant-surveys"
          publicSectionItems={[]}
          auth={{
            user: {
              id: 'u-eo',
              email: 'eo@example.com',
              displayName: 'EO',
              role: 'eo_tenant',
              assignedEvents: ['ev-1'],
            },
            isSuperadmin: false,
            login: vi.fn(async () => ({ ok: true })),
          }}
          events={{
            events: [ev1, ev2],
            publicEvents: [],
            visibleEvents: [ev1, ev2],
            visibleStats: { total: 2, ongoing: 1, upcoming: 1, past: 0 },
            ongoingEvents: [ev1],
            upcomingEvents: [ev2],
            holidays: [],
            annualThemes: [],
            error: null,
          }}
          drafts={{
            activeDrafts: [],
            draftHistory: [],
            draftEvents: [],
            isDraftLoading: false,
            draftError: null,
          }}
          exhibitions={{
            exhibitions: [],
            leads: [],
            activations: [],
            slots: [],
            isLoading: false,
            error: '',
            loadError: '',
            onRetry: vi.fn(),
            onSave: vi.fn(async () => true),
            onDelete: vi.fn(async () => true),
            onTogglePublication: vi.fn(async () => true),
            onReviewLead: vi.fn(async () => true),
            onPublishLead: vi.fn(async () => true),
            onSaveSlot: vi.fn(async () => true),
            onDeleteSlot: vi.fn(async () => true),
            onGenerateSlots: vi.fn(async () => true),
            onLinkActivation: vi.fn(async () => true),
            onUnlinkActivation: vi.fn(async () => true),
          }}
          tenantProposals={{
            proposals: [],
            isLoading: false,
            error: '',
            loadError: '',
            onRetry: vi.fn(),
            onReview: vi.fn(async () => true),
            onSaveNotes: vi.fn(async () => true),
            onDelete: vi.fn(async () => true),
          }}
          tenantParticipations={{
            participations: [],
            isLoading: false,
            error: '',
            loadError: '',
            onRetry: vi.fn(),
            onReview: vi.fn(async () => true),
            onSaveNotes: vi.fn(async () => true),
            onSaveCorrection: vi.fn(async () => true),
            onDelete: vi.fn(async () => true),
          }}
          filters={{
            searchQuery: '',
            setSearchQuery: vi.fn(),
            activeFilter: 'Semua',
            setActiveFilter: vi.fn(),
            activeCategory: 'Semua',
            setActiveCategory: vi.fn(),
            activePriority: 'Semua',
            setActivePriority: vi.fn(),
            activeMonth: 'Semua',
            setActiveMonth: vi.fn(),
            visibleCategories: [],
            visibleMonths: [],
          }}
          view={{ viewMode: 'table', setViewMode: vi.fn() }}
          handlers={{
            handleLogout: vi.fn(),
            handleAddNew: vi.fn(),
            handleEdit: vi.fn(),
            handleAddDraft: vi.fn(),
            handleEditDraft: vi.fn(),
            handleAddTheme: vi.fn(),
            handleEditTheme: vi.fn(),
            handleSaveTheme: vi.fn(async () => true),
            handleDeleteTheme: vi.fn(async () => true),
            handleDeleteClick: vi.fn(),
            handleDetailClick: vi.fn(),
            handleToggleVisibility: vi.fn(async () => true),
            handleSave: vi.fn(async () => true),
            handleSaveBatch: vi.fn(async () => true),
            handleDeleteSeries: vi.fn(async () => true),
            handleDeleteConfirm: vi.fn(async () => true),
            handleSaveDraft: vi.fn(async () => true),
            handleDeleteDraft: vi.fn(async () => true),
            handlePublishDraft: vi.fn(async () => true),
            handleDraftProgressChange: vi.fn(async () => true),
            handleRestoreDraft: vi.fn(async () => true),
            handleUpdateRegStatus: vi.fn(async () => true),
            handleCreateEventFromRegistration: vi.fn(),
            handleSaveInstagramPosts: vi.fn(async () => true),
            handleSaveHeroImage: vi.fn(async () => true),
            handleRegDetail: vi.fn(),
          }}
          modalState={{
            showLoginModal: false,
            setShowLoginModal: vi.fn(),
            showCrudModal: false,
            setShowCrudModal: vi.fn(),
            showDraftModal: false,
            setShowDraftModal: vi.fn(),
            showDeleteModal: false,
            setShowDeleteModal: vi.fn(),
            showDetailModal: false,
            setShowDetailModal: vi.fn(),
            showDraftHistory: false,
            setShowDraftHistory: vi.fn(),
            showThemeModal: false,
            setShowThemeModal: vi.fn(),
            openConfirm: vi.fn(async () => true),
          }}
          modalData={{
            editingEvent: null,
            setEditingEvent: vi.fn(),
            editingDraft: null,
            setEditingDraft: vi.fn(),
            editingTheme: null,
            setEditingTheme: vi.fn(),
            deletingEvent: null,
            setDeletingEvent: vi.fn(),
            detailEvent: null,
            setDetailEvent: vi.fn(),
            initialEventData: null,
            setInitialEventData: vi.fn(),
          }}
          registrations={{
            communityRegistrations: [],
            isRegLoading: false,
            regError: null,
            onRetry: vi.fn(),
            showRegDetail: false,
            setShowRegDetail: vi.fn(),
            selectedRegistration: null,
            setSelectedRegistration: vi.fn(),
          }}
          siteSettings={{
            instagramPosts: [],
            heroImageUrl: '',
            landingAlbums: [],
            eventAreas: [],
            refreshEventAreas: vi.fn(),
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('tenant-survey-page')).toBeInTheDocument();
    });
    expect(tenantSurveySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        events: [ev1],
      }),
    );
  });
});
