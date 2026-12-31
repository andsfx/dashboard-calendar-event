import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../DashboardPage';
import type { EventItem } from '../../../types';
import type { Permissions } from '../../../hooks/usePermission';

vi.mock('../DashboardShell', () => ({
  DashboardShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../DashboardHeader', () => ({ DashboardHeader: () => null }));
vi.mock('../DashboardModals', () => ({ DashboardModals: () => null }));

const perms: Permissions = {
  canViewDashboard: true,
  canEditEvents: true,
  canDeleteEvents: true,
  canManageThemes: true,
  canManageSurvey: false,
  canViewSurvey: false,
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
  isEoTenant: false,
  isTenantRelation: false,
  isDemo: false,
  canViewDrafts: false,
  canViewThemes: true,
  canViewExhibitions: false,
  canViewTenantProposals: false,
  canViewTenantParticipations: false,
  canViewUsers: false,
  canViewSettings: false,
  canViewSponsorship: false,
  canViewTenantSurveys: false,
  canViewInternalSchedule: false,
  role: 'admin',
};

const ev = { id: 'ev-1', acara: 'Event Satu', status: 'ongoing' } as EventItem;

describe('DashboardPage — /themes error state (O-2)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('menampilkan galat + Coba lagi, bukan empty "Belum ada tema tahunan"', async () => {
    const onRetry = vi.fn();
    render(
      <MemoryRouter>
        <DashboardPage
          isAdmin
          isLoading={false}
          permissions={perms}
          canSeeInternalSchedule
          isDark={false}
          onToggleDark={vi.fn()}
          dashboardPath="/themes"
          publicSectionItems={[]}
          auth={{ user: null, isSuperadmin: false, login: vi.fn(async () => ({ ok: true })) }}
          events={{
            events: [ev],
            publicEvents: [ev],
            visibleEvents: [ev],
            visibleStats: { total: 1, ongoing: 1, upcoming: 0, past: 0 },
            ongoingEvents: [ev],
            upcomingEvents: [],
            holidays: [],
            annualThemes: [],
            error: 'Gagal memuat data event. Periksa koneksi, lalu coba lagi.',
            onRetry,
          }}
          drafts={{ activeDrafts: [], draftHistory: [], draftEvents: [], isDraftLoading: false, draftError: null }}
          exhibitions={{
            exhibitions: [], leads: [], activations: [], slots: [], isLoading: false, error: '', loadError: '',
            onRetry: vi.fn(), onSave: vi.fn(async () => true), onDelete: vi.fn(async () => true),
            onTogglePublication: vi.fn(async () => true), onReviewLead: vi.fn(async () => true),
            onPublishLead: vi.fn(async () => true), onSaveSlot: vi.fn(async () => true),
            onDeleteSlot: vi.fn(async () => true), onGenerateSlots: vi.fn(async () => true),
            onLinkActivation: vi.fn(async () => true), onUnlinkActivation: vi.fn(async () => true),
          }}
          tenantProposals={{
            proposals: [], isLoading: false, error: '', loadError: '', onRetry: vi.fn(),
            onReview: vi.fn(async () => true), onSaveNotes: vi.fn(async () => true), onDelete: vi.fn(async () => true),
          }}
          tenantParticipations={{
            participations: [], isLoading: false, error: '', loadError: '', onRetry: vi.fn(),
            onReview: vi.fn(async () => true), onSaveNotes: vi.fn(async () => true),
            onSaveCorrection: vi.fn(async () => true), onDelete: vi.fn(async () => true),
          }}
          filters={{
            searchQuery: '', setSearchQuery: vi.fn(), activeFilter: 'Semua', setActiveFilter: vi.fn(),
            activeCategory: 'Semua', setActiveCategory: vi.fn(), activePriority: 'Semua', setActivePriority: vi.fn(),
            activeMonth: 'Semua', setActiveMonth: vi.fn(), visibleCategories: [], visibleMonths: [],
          }}
          view={{ viewMode: 'table', setViewMode: vi.fn() }}
          handlers={{
            handleLogout: vi.fn(), handleAddNew: vi.fn(), handleEdit: vi.fn(), handleAddDraft: vi.fn(),
            handleEditDraft: vi.fn(), handleAddTheme: vi.fn(), handleEditTheme: vi.fn(),
            handleSaveTheme: vi.fn(async () => true), handleDeleteTheme: vi.fn(async () => true),
            handleDeleteClick: vi.fn(), handleDetailClick: vi.fn(),
            handleToggleVisibility: vi.fn(async () => true), handleSave: vi.fn(async () => true),
            handleSaveBatch: vi.fn(async () => true), handleDeleteSeries: vi.fn(async () => true),
            handleDeleteConfirm: vi.fn(async () => true), handleSaveDraft: vi.fn(async () => true),
            handleDeleteDraft: vi.fn(async () => true), handlePublishDraft: vi.fn(async () => true),
            handleDraftProgressChange: vi.fn(async () => true), handleRestoreDraft: vi.fn(async () => true),
            handleUpdateRegStatus: vi.fn(async () => true), handleCreateEventFromRegistration: vi.fn(),
            handleSaveInstagramPosts: vi.fn(async () => true), handleSaveHeroImage: vi.fn(async () => true),
            handleRegDetail: vi.fn(),
          }}
          modalState={{
            showLoginModal: false, setShowLoginModal: vi.fn(), showCrudModal: false, setShowCrudModal: vi.fn(),
            showDraftModal: false, setShowDraftModal: vi.fn(), showDeleteModal: false, setShowDeleteModal: vi.fn(),
            showDetailModal: false, setShowDetailModal: vi.fn(), showDraftHistory: false, setShowDraftHistory: vi.fn(),
            showThemeModal: false, setShowThemeModal: vi.fn(), openConfirm: vi.fn(async () => true),
          }}
          modalData={{
            editingEvent: null, setEditingEvent: vi.fn(), editingDraft: null, setEditingDraft: vi.fn(),
            editingTheme: null, setEditingTheme: vi.fn(), deletingEvent: null, setDeletingEvent: vi.fn(),
            detailEvent: null, setDetailEvent: vi.fn(), initialEventData: null, setInitialEventData: vi.fn(),
          }}
          registrations={{
            communityRegistrations: [], isRegLoading: false, regError: null, onRetry: vi.fn(),
            showRegDetail: false, setShowRegDetail: vi.fn(), selectedRegistration: null, setSelectedRegistration: vi.fn(),
          }}
          siteSettings={{
            instagramPosts: [], heroImageUrl: '', landingAlbums: [], eventAreas: [], refreshEventAreas: vi.fn(),
          }}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Tema tahunan gagal dimuat/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('Belum ada tema tahunan')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tambah tema' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
