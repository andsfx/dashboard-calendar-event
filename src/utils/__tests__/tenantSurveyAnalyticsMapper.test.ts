import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  fetchTenantSurveyAnalytics,
  fetchTenantSurveyEventAnalytics,
  fetchTenantSurveyMonthlyTrend,
  fetchPublicTenantSurveyMonthlyTrend,
} from '../api/surveysApi';

/**
 * Boundary fetch → mapper untuk DTO analytics: server mengirim snake_case,
 * mapper wajib mengembalikan camelCase. Mock global fetch per-URL (pola
 * eventAreasApi.test.ts) — bukan mock fungsi di hook, supaya jalur HTTP nyata
 * (termasuk query `group`) benar-benar teruji.
 */
interface RouteSpec { status?: number; body: unknown; }

function mockFetchRoutes(routes: Record<string, RouteSpec>) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : String(input);
    const route = routes[url];
    if (!route) {
      return {
        ok: false,
        status: 404,
        json: async () => ({ success: false, error: `No mock for ${url}` }),
        text: async () => `No mock for ${url}`,
      };
    }
    const status = route.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => route.body,
      text: async () => JSON.stringify(route.body),
    };
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const SNAKE_TENANT_ROW = {
  tenant_user_id: 'user_001',
  tenant_organization: 'Kopi Metmal',
  total_surveys: 2,
  submitted_surveys: 2,
  avg_venue_rating: 4,
  avg_management_rating: 5,
  avg_event_organization_rating: 4,
  avg_booth_facility_rating: 3,
  avg_overall_rating: 4,
  last_survey_at: '2026-07-16T10:00:00Z',
  traffic_signifikan: 1,
  traffic_sedikit_naik: 1,
  traffic_tidak_ada: 0,
  traffic_menurun: 0,
  sales_no_change: 0,
  sales_lt_10: 1,
  sales_10_30: 1,
  sales_30_50: 0,
  sales_gt_50: 0,
};

const SNAKE_EVENT_ROW = {
  event_id: 'evt_1',
  unique_tenants: 3,
  unique_categories: 2,
  total_surveys: 4,
  submitted_surveys: 3,
  avg_venue_rating: 4.5,
  avg_management_rating: null,
  avg_event_organization_rating: null,
  avg_booth_facility_rating: null,
  avg_overall_rating: 4.25,
  last_survey_at: '2026-07-20T10:00:00Z',
  traffic_signifikan: 2,
  traffic_sedikit_naik: 1,
  traffic_tidak_ada: 0,
  traffic_menurun: 0,
  sales_no_change: 1,
  sales_lt_10: 1,
  sales_10_30: 1,
  sales_30_50: 0,
  sales_gt_50: 0,
};

const SNAKE_MONTH_ROW = {
  period: '2026-07',
  total_submissions: 5,
  v2_count: 2,
  v3_count: 3,
  avg_venue_rating: null,
  avg_management_rating: null,
  avg_event_organization_rating: null,
  avg_booth_facility_rating: null,
  avg_overall_rating: null,
  traffic_signifikan: 2,
  traffic_sedikit_naik: 2,
  traffic_tidak_ada: 1,
  traffic_menurun: 0,
  sales_no_change: 1,
  sales_lt_10: 2,
  sales_10_30: 1,
  sales_30_50: 1,
  sales_gt_50: 0,
};

describe('DTO analytics — boundary fetch → mapper (snake → camel)', () => {
  it('fetchTenantSurveyAnalytics (group tenant) memetakan baris snake ke camel', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/analytics': { body: { success: true, data: [SNAKE_TENANT_ROW] } },
    });
    const rows = await fetchTenantSurveyAnalytics();
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.tenantUserId).toBe('user_001');
    expect(row.tenantOrganization).toBe('Kopi Metmal');
    expect(row.totalSurveys).toBe(2);
    expect(row.submittedSurveys).toBe(2);
    expect(row.avgOverallRating).toBe(4);
    expect(row.avgVenueRating).toBe(4);
    expect(row.lastSurveyAt).toBe('2026-07-16T10:00:00Z');
    expect(row.trafficSignifikan).toBe(1);
    expect(row.salesLt10).toBe(1);
    expect(row.sales10_30).toBe(1);
    expect(row.salesGt50).toBe(0);
  });

  it('fetchTenantSurveyAnalytics dengan eventId mengirim query event_id', async () => {
    let requested = '';
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      requested = String(input);
      return {
        ok: true, status: 200,
        json: async () => ({ success: true, data: [SNAKE_TENANT_ROW] }),
        text: async () => JSON.stringify({ success: true, data: [SNAKE_TENANT_ROW] }),
      };
    }));
    await fetchTenantSurveyAnalytics({ eventId: 'evt_9' });
    expect(requested).toBe('/api/v1/tenant/analytics?event_id=evt_9');
  });

  it('group=event memetakan eventId/uniqueTenants/uniqueCategories', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/analytics?group=event&event_id=evt_1': { body: { success: true, data: [SNAKE_EVENT_ROW] } },
    });
    const rows = await fetchTenantSurveyEventAnalytics('evt_1');
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.eventId).toBe('evt_1');
    expect(row.uniqueTenants).toBe(3);
    expect(row.uniqueCategories).toBe(2);
    expect(row.submittedSurveys).toBe(3);
    expect(row.avgOverallRating).toBe(4.25);
    expect(row.avgManagementRating).toBeNull();
  });

  it('group=month memetakan period/totalSubmissions/v2Count/v3Count', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/analytics?group=month': { body: { success: true, data: [SNAKE_MONTH_ROW] } },
    });
    const rows = await fetchTenantSurveyMonthlyTrend();
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.period).toBe('2026-07');
    expect(row.totalSubmissions).toBe(5);
    expect(row.v2Count).toBe(2);
    expect(row.v3Count).toBe(3);
    expect(row.trafficSedikitNaik).toBe(2);
    expect(row.sales30_50).toBe(1);
  });

  it('fetchPublicTenantSurveyMonthlyTrend memetakan /tenant/results-analytics', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/results-analytics?group=month': { body: { success: true, data: [SNAKE_MONTH_ROW] } },
    });
    const rows = await fetchPublicTenantSurveyMonthlyTrend();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.period).toBe('2026-07');
    expect(rows[0]!.totalSubmissions).toBe(5);
  });

  it('period null dari SQL dinormalkan ke string kosong', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/analytics?group=month': {
        body: { success: true, data: [{ ...SNAKE_MONTH_ROW, period: null }] },
      },
    });
    const rows = await fetchTenantSurveyMonthlyTrend();
    expect(rows[0]!.period).toBe('');
  });

  it('respons non-array menghasilkan array kosong, bukan error', async () => {
    mockFetchRoutes({
      '/api/v1/tenant/analytics': { body: { success: true, data: null } },
    });
    const rows = await fetchTenantSurveyAnalytics();
    expect(rows).toEqual([]);
  });
});
