import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

// Hook via domainApi REST (barrel rename 2026-09-09: supabaseApi → domainApi).

// Mock domainApi
vi.mock('../../utils/domainApi', () => ({
  fetchTenantSurveys: vi.fn(),
  fetchTenantSurveyById: vi.fn(),
  createTenantSurvey: vi.fn(),
  updateTenantSurvey: vi.fn(),
  submitTenantSurvey: vi.fn(),
  reviewTenantSurvey: vi.fn(),
  reopenTenantSurvey: vi.fn(),
  deleteTenantSurvey: vi.fn(),
  fetchTenantSurveyAnalytics: vi.fn(),
  checkTenantSurveyDuplicate: vi.fn(),
}));

import { useTenantSurveys, useTenantSurveyAnalytics, useTenantSurveyDuplicate } from '../useTenantSurveys';
import type { TenantEventSurvey } from '../../types';
import {
  fetchTenantSurveys,
  createTenantSurvey,
  submitTenantSurvey,
  reviewTenantSurvey,
  reopenTenantSurvey,
  deleteTenantSurvey,
  fetchTenantSurveyAnalytics,
  checkTenantSurveyDuplicate,
} from '../../utils/domainApi';

const mockSurvey: TenantEventSurvey = {
  id: 'survey-1',
  eventId: 'evt-1',
  tenantUserId: 'user-1',
  tenantName: 'Test EO',
  tenantOrganization: 'Test Org',
  tenantEmail: 'test@example.com',
  tenantPhone: '081234567890',
  businessCategory: 'other',
  businessSubcategory: '',
  venueRating: 4,
  managementRating: 4,
  eventOrganizationRating: 4,
  boothFacilityRating: 4,
  overallRating: 4,
  feedbackComment: 'Good event',
  improvementSuggestion: 'More parking',
  status: 'submitted',
  submittedAt: '2026-01-01T00:00:00Z',
  reviewedBy: null,
  reviewedAt: null,
  reviewNotes: '',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('useTenantSurveys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should fetch surveys on mount', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey]);

    const { result } = renderHook(() => useTenantSurveys());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.surveys).toHaveLength(1);
    expect(result.current.surveys[0]?.id).toBe('survey-1');
    expect(result.current.error).toBeNull();
  });

  it('should set error when fetch fails', async () => {
    vi.mocked(fetchTenantSurveys).mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.surveys).toHaveLength(0);
  });

  it('should create a new survey', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([]);
    vi.mocked(createTenantSurvey).mockResolvedValueOnce(mockSurvey);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.createSurvey({
        event_id: 'evt-1',
        tenant_name: 'Test EO',
        business_category: 'other',
        business_subcategory: '',
        venue_rating: 4,
        management_rating: 4,
        event_organization_rating: 4,
        booth_facility_rating: 4,
      });
    });

    await waitFor(() => {
      expect(result.current.surveys).toHaveLength(1);
    });
    expect(createTenantSurvey).toHaveBeenCalled();
  });

  it('should submit a draft survey', async () => {
    const draft = { ...mockSurvey, status: 'draft' as const };
    const submitted = { ...mockSurvey, status: 'submitted' as const };

    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([draft]);
    vi.mocked(submitTenantSurvey).mockResolvedValueOnce(submitted);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.submit('survey-1');
    });

    await waitFor(() => {
      expect(result.current.surveys[0]?.status).toBe('submitted');
    });
    expect(submitTenantSurvey).toHaveBeenCalledWith('survey-1');
  });

  it('should review a submitted survey', async () => {
    const submitted = { ...mockSurvey, status: 'submitted' as const };
    const reviewed = {
      ...mockSurvey,
      status: 'reviewed' as const,
      reviewNotes: 'OK',
    };

    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([submitted]);
    vi.mocked(reviewTenantSurvey).mockResolvedValueOnce(reviewed);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.review('survey-1', 'OK');
    });

    await waitFor(() => {
      expect(result.current.surveys[0]?.status).toBe('reviewed');
    });
    expect(reviewTenantSurvey).toHaveBeenCalledWith('survey-1', 'OK');
  });

  it('should reopen a reviewed survey and restore submitted state', async () => {
    const reviewed = { ...mockSurvey, status: 'reviewed' as const, reviewedBy: 'u_admin', reviewedAt: '2026-12-06T01:00:00Z' };
    const reopened = { ...reviewed, status: 'submitted' as const, reviewedBy: null, reviewedAt: null };

    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([reviewed]);
    vi.mocked(reopenTenantSurvey).mockResolvedValueOnce(reopened);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.reopen('survey-1');
    });

    await waitFor(() => {
      expect(result.current.surveys[0]?.status).toBe('submitted');
    });
    expect(result.current.surveys[0]?.reviewedBy).toBeNull();
    expect(reopenTenantSurvey).toHaveBeenCalledWith('survey-1');
  });

  it('should remove a survey', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey]);
    vi.mocked(deleteTenantSurvey).mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.remove('survey-1');
    });

    await waitFor(() => {
      expect(result.current.surveys).toHaveLength(0);
    });
    expect(deleteTenantSurvey).toHaveBeenCalledWith('survey-1');
  });

  it('should refresh surveys', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey]);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey, { ...mockSurvey, id: 'survey-2' }]);

    await act(async () => {
      await result.current.refreshSurveys();
    });

    await waitFor(() => {
      expect(result.current.surveys).toHaveLength(2);
    });
  });

  it('kegagalan refresh silent dengan data lama menjadi peringatan non-blocking, bukan menghapus daftar', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey]);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    vi.mocked(fetchTenantSurveys).mockRejectedValueOnce(new Error('Koneksi terputus'));

    await act(async () => {
      await result.current.refreshSurveys({ silent: true });
    });

    await waitFor(() => {
      expect(result.current.refreshError).toContain('Koneksi terputus');
    });
    expect(result.current.error).toBeNull();
    expect(result.current.surveys).toHaveLength(1);

    // Refresh berikutnya yang berhasil menghapus peringatan.
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([mockSurvey]);

    await act(async () => {
      await result.current.refreshSurveys({ silent: true });
    });

    await waitFor(() => {
      expect(result.current.refreshError).toBeNull();
    });
  });

  it('fetch sukses [] lalu refresh silent gagal tetap menjadi refreshError, bukan error penuh', async () => {
    vi.mocked(fetchTenantSurveys).mockResolvedValueOnce([]);

    const { result } = renderHook(() => useTenantSurveys());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    vi.mocked(fetchTenantSurveys).mockRejectedValueOnce(new Error('Koneksi terputus'));

    await act(async () => {
      await result.current.refreshSurveys({ silent: true });
    });

    await waitFor(() => {
      expect(result.current.refreshError).toContain('Koneksi terputus');
    });
    expect(result.current.error).toBeNull();
  });
});

describe('useTenantSurveyAnalytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should fetch analytics on mount', async () => {
    const mockAnalytics = [
      {
        tenantUserId: 'user-1',
        tenantOrganization: 'Test Org',
        totalSurveys: 5,
        submittedSurveys: 5,
        avgVenueRating: 4.2,
        avgManagementRating: 4.0,
        avgEventOrganizationRating: 4.4,
        avgBoothFacilityRating: 3.8,
        avgOverallRating: 4.1,
        lastSurveyAt: '2026-01-01T00:00:00Z',
      },
    ];
    vi.mocked(fetchTenantSurveyAnalytics).mockResolvedValueOnce(mockAnalytics as never);

    const { result } = renderHook(() => useTenantSurveyAnalytics());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.analytics).toHaveLength(1);
    expect(result.current.analytics[0]?.avgOverallRating).toBe(4.1);
  });
});

describe('useTenantSurveyDuplicate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return not-submitted when no eventId', async () => {
    const { result } = renderHook(() => useTenantSurveyDuplicate(null, 'user-1'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.duplicate.alreadySubmitted).toBe(false);
  });

  it('should return not-submitted when no tenantUserId', async () => {
    const { result } = renderHook(() => useTenantSurveyDuplicate('evt-1', null));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.duplicate.alreadySubmitted).toBe(false);
  });

  it('should detect duplicate submission', async () => {
    vi.mocked(checkTenantSurveyDuplicate).mockResolvedValueOnce({
      alreadySubmitted: true,
      existingSurveyId: 'survey-1',
    });

    const { result } = renderHook(() => useTenantSurveyDuplicate('evt-1', 'user-1'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.duplicate.alreadySubmitted).toBe(true);
    expect(result.current.duplicate.existingSurveyId).toBe('survey-1');
  });

  it('should detect no duplicate', async () => {
    vi.mocked(checkTenantSurveyDuplicate).mockResolvedValueOnce({
      alreadySubmitted: false,
    });

    const { result } = renderHook(() => useTenantSurveyDuplicate('evt-1', 'user-1'));

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.duplicate.alreadySubmitted).toBe(false);
    expect(result.current.duplicate.existingSurveyId).toBeUndefined();
  });
});
