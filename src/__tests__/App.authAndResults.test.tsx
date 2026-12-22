import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';

const useAuthMock = vi.fn();
const useEventsMock = vi.fn();

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('../hooks/useEvents', () => ({
  useEvents: () => useEventsMock(),
}));

/** Nilai default useEvents; tes tertentu menimpanya (mis. error fetch). */
const eventsValue = {
    events: [],
    filteredEvents: [],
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
    addEvent: vi.fn(),
    updateEvent: vi.fn(),
    setEventVisibility: vi.fn(),
    deleteEvent: vi.fn(),
    addRecurringEvents: vi.fn(),
    deleteRecurringSeries: vi.fn(),
    addTheme: vi.fn(),
    updateTheme: vi.fn(),
    deleteTheme: vi.fn(),
    annualThemes: [],
    holidays: [],
    isLoading: false,
    error: null,
    getLastError: () => null,
    refreshEvents: vi.fn(),
};

vi.mock('../hooks/useDraftEvents', () => ({
  useDraftEvents: () => ({
    draftEvents: [],
    activeDrafts: [],
    isLoading: false,
    error: null,
    refreshDrafts: vi.fn(),
    addDraft: vi.fn(),
    updateDraft: vi.fn(),
    deleteDraft: vi.fn(),
    publishDraft: vi.fn(),
    restoreDraft: vi.fn(),
    getMutationError: () => null,
  }),
}));

vi.mock('../hooks/useExhibitions', () => ({
  useExhibitions: () => ({
    leads: [],
    error: null,
    updateLeadStatus: vi.fn(),
    updateLeadNotes: vi.fn(),
    publishLeadToEvent: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../hooks/useTenantEventProposals', () => ({
  useTenantEventProposals: () => ({
    proposals: [],
    error: null,
    updateProposalStatus: vi.fn(),
    updateProposalNotes: vi.fn(),
    deleteProposal: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../hooks/useTenantParticipations', () => ({
  useTenantParticipations: () => ({
    participations: [],
    error: null,
    updateStatus: vi.fn(),
    updateNotes: vi.fn(),
    deleteParticipation: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('../components/survey/TenantSurveyResultsPage', () => ({
  default: () => <div data-testid="tenant-survey-results-stub" />,
}));

vi.mock('../pages/AdminLoginPage', () => ({
  AdminLoginPage: () => <div data-testid="admin-login-page">Login Admin Page</div>,
}));

describe('App — P1-23 & P1-24', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useEventsMock.mockReturnValue(eventsValue);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: [] }),
      text: async () => JSON.stringify({ success: true, data: [] }),
    })));
  });

  it('tombol Admin di /tenant-survey-results membuka AdminLoginModal saat belum login (P1-23)', async () => {
    useAuthMock.mockReturnValue({
      user: null,
      isLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      isSuperadmin: false,
      sessionError: null,
      login: vi.fn(async () => ({ ok: true })),
      logout: vi.fn(async () => ({ ok: true })),
    });

    render(
      <MemoryRouter initialEntries={['/tenant-survey-results']}>
        <App />
      </MemoryRouter>,
    );

    const adminBtn = await screen.findByRole('button', { name: /Admin/i });
    fireEvent.click(adminBtn);

    expect(await screen.findByText('Login Admin')).toBeInTheDocument();
  });

  it('meneruskan error fetch jadwal ke section landing (bukan tampil sebagai kosong)', async () => {
    useAuthMock.mockReturnValue({
      user: null,
      isLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      isSuperadmin: false,
      sessionError: null,
      login: vi.fn(async () => ({ ok: true })),
      logout: vi.fn(async () => ({ ok: true })),
    });
    // Regresi: App.tsx dulu tidak meneruskan `error` ke CommunityUpcomingEvents,
    // sehingga server mati tampil sebagai "Jadwal baru sedang disiapkan".
    useEventsMock.mockReturnValue({
      ...eventsValue,
      error: 'Gagal memuat data event. Periksa koneksi, lalu coba lagi.',
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Gagal memuat jadwal')).toBeInTheDocument();
    expect(screen.queryByText('Jadwal baru sedang disiapkan')).not.toBeInTheDocument();
  });

  it('tidak mem-flash AdminLoginPage di /dashboard/* selama auth.isLoading === true (P1-24)', async () => {
    useAuthMock.mockReturnValue({
      user: null,
      isLoading: true,
      isAuthenticated: false,
      isAdmin: false,
      isSuperadmin: false,
      sessionError: null,
      login: vi.fn(async () => ({ ok: true })),
      logout: vi.fn(async () => ({ ok: true })),
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <App />
      </MemoryRouter>,
    );

    await new Promise(r => setTimeout(r, 30));
    expect(screen.queryByTestId('admin-login-page')).toBeNull();
  });
});
