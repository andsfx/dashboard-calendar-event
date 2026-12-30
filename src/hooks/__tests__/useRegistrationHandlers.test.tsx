import { act, renderHook, waitFor } from '@testing-library/react';
import { fetchCommunityRegistrations } from '../../utils/domainApi';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRegistrationHandlers } from '../useRegistrationHandlers';
import type { CommunityRegistration, DraftEventItem } from '../../types';

vi.mock('../../utils/domainApi', () => ({
  fetchCommunityRegistrations: vi.fn(),
  updateRegistrationStatus: vi.fn(),
}));

function makeRegistration(overrides: Partial<CommunityRegistration> = {}): CommunityRegistration {
  return {
    id: 'reg-17',
    communityName: 'Komunitas Musik',
    communityType: 'Musik',
    pic: 'Dina',
    phone: '081234567890',
    email: '',
    instagram: '',
    description: 'Pentas komunitas',
    preferredDate: '',
    status: 'approved',
    adminNote: '',
    createdAt: '2026-11-01T00:00:00Z',
    organizationType: 'community',
    organizationName: 'Komunitas Musik',
    typeSpecificData: {},
    proposalFileUrl: '',
    proposalFileName: '',
    proposalFileSize: 0,
    ...overrides,
  };
}

describe('useRegistrationHandlers — manual Draft from registration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps a failed queue unavailable until retry succeeds', async () => {
    const deps = { showToast: vi.fn(), canViewRegistrations: true, dashboardPath: '/', isDashboardRoute: true, setEditingDraft: vi.fn(), setShowDraftModal: vi.fn() };
    vi.mocked(fetchCommunityRegistrations).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([makeRegistration({ status: 'pending' })]);
    const { result, rerender } = renderHook(props => useRegistrationHandlers(props), { initialProps: deps });
    expect(result.current.isRegLoading).toBe(true);
    await waitFor(() => expect(result.current.regError).toBe('Pendaftaran belum bisa dimuat'));
    expect(result.current.isRegLoading).toBe(false);
    rerender({ ...deps, dashboardPath: '/registrations' });
    expect(result.current.regError).toBeTruthy();
    await act(async () => { await result.current.refreshRegistrations(); });
    expect(result.current.regError).toBeNull();
    expect(result.current.communityRegistrations[0]?.status).toBe('pending');
    rerender({ ...deps, canViewRegistrations: false });
    expect(result.current.communityRegistrations).toEqual([]);
    expect(result.current.isRegLoading).toBe(false);
  });

  it('prefills the requested area and support context while retaining the registration link', () => {
    const setEditingDraft = vi.fn<(draft: DraftEventItem | null) => void>();
    const setShowDraftModal = vi.fn();
    const { result } = renderHook(() => useRegistrationHandlers({
      showToast: vi.fn(),
      canViewRegistrations: false,
      dashboardPath: '/registrations',
      isDashboardRoute: false,
      setEditingDraft,
      setShowDraftModal,
    }));

    act(() => result.current.handleCreateEventFromRegistration(makeRegistration({
      preferredAreaId: 'area-4',
      preferredAreaName: 'Atrium Timur',
      supportNeeds: ['promotion', 'tenant_collaboration', 'sponsor_connection'],
    })));

    const draft = setEditingDraft.mock.calls[0]?.[0];
    expect(draft).toEqual(expect.objectContaining({
      id: '',
      acara: 'Komunitas Musik',
      eo: 'Komunitas Musik',
      lokasi: 'Atrium Timur',
      areaId: 'area-4',
      pic: 'Dina',
      phone: '081234567890',
      keterangan: 'Pentas komunitas',
      organizationId: 'reg-17',
      eventModel: 'free',
      internalNote: 'Dari pendaftaran: Komunitas Musik (reg-17)\nKebutuhan dukungan yang diajukan: Promosi acara, Kolaborasi tenant, Koneksi sponsor',
    }));
    expect(setShowDraftModal).toHaveBeenCalledWith(true);
  });

  it('keeps legacy registrations free of area and support additions', () => {
    const setEditingDraft = vi.fn<(draft: DraftEventItem | null) => void>();
    const { result } = renderHook(() => useRegistrationHandlers({
      showToast: vi.fn(),
      canViewRegistrations: false,
      dashboardPath: '/registrations',
      isDashboardRoute: false,
      setEditingDraft,
      setShowDraftModal: vi.fn(),
    }));

    act(() => result.current.handleCreateEventFromRegistration(makeRegistration()));

    const draft = setEditingDraft.mock.calls[0]?.[0];
    expect(draft).toEqual(expect.objectContaining({
      lokasi: '',
      organizationId: 'reg-17',
      eventModel: 'free',
      internalNote: 'Dari pendaftaran: Komunitas Musik (reg-17)',
    }));
    expect(draft).not.toHaveProperty('areaId');
  });
});
