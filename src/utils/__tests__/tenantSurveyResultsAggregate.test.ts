import { describe, it, expect } from 'vitest';
import {
  aggregateResults,
  filterSurveys,
  EMPTY_FILTER,
} from '../tenantSurveyResultsAggregate';
import type { TenantEventSurvey } from '../../types';

function row(partial: Partial<TenantEventSurvey>): TenantEventSurvey {
  return {
    id: partial.id || 's1',
    eventId: partial.eventId || 'e1',
    tenant_user_id: null,
    tenantName: partial.tenantName || 'Toko A',
    tenant_organization: '',
    tenant_email: '',
    tenant_phone: '',
    business_category: 'other',
    business_subcategory: '',
    feedbackComment: '',
    improvement_suggestion: '',
    status: partial.status || 'submitted',
    submittedAt: partial.submittedAt || '2026-06-01T00:00:00Z',
    reviewed_by: null,
    reviewed_at: null,
    review_notes: '',
    createdAt: partial.createdAt || '2026-06-01T00:00:00Z',
    updatedAt: partial.createdAt || '2026-06-01T00:00:00Z',
    namaGerai: partial.namaGerai ?? 'Toko A',
    lokasiZona: partial.lokasiZona ?? 'Atrium Utama',
    kategori: partial.kategori ?? 'Food & Beverage (F&B)',
    kenaikanTraffic: partial.kenaikanTraffic ?? 'Signifikan',
    kenaikanSales: partial.kenaikanSales ?? '10% - 30%',
    feedbackTeks: partial.feedbackTeks ?? '',
  };
}

describe('tenantSurveyResultsAggregate', () => {
  it('hides draft rows', () => {
    const rows = [
      row({ id: '1', status: 'draft' }),
      row({ id: '2', status: 'submitted' }),
    ];
    const filtered = filterSurveys(rows, EMPTY_FILTER);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.id).toBe('2');
  });

  it('filters by zona and kategori', () => {
    const rows = [
      row({ id: '1', lokasiZona: 'Atrium Utama', kategori: 'Food & Beverage (F&B)' }),
      row({ id: '2', lokasiZona: 'Lantai 1', kategori: 'Fashion & Aksesoris' }),
    ];
    const filtered = filterSurveys(rows, {
      ...EMPTY_FILTER,
      zona: 'Lantai 1',
      kategori: 'Fashion & Aksesoris',
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.id).toBe('2');
  });

  it('aggregates v3 KPI and zona dist', () => {
    const rows = [
      row({
        id: '1',
        namaGerai: 'A',
        kenaikanTraffic: 'Signifikan',
        kenaikanSales: '10% - 30%',
        lokasiZona: 'Atrium Utama',
        feedbackTeks: 'Bagus',
      }),
      row({
        id: '2',
        namaGerai: 'B',
        kenaikanTraffic: 'Menurun',
        kenaikanSales: 'Tidak ada kenaikan / Sama saja',
        lokasiZona: 'Lantai 2',
      }),
    ];
    const agg = aggregateResults(rows);
    expect(agg.total).toBe(2);
    expect(agg.uniqueGerai).toBe(2);
    expect(agg.trafficPosPct).toBe(50);
    expect(agg.salesPosPct).toBe(50);
    expect(agg.zonaDist.counts['Atrium Utama']).toBe(1);
    expect(agg.zonaDist.counts['Lantai 2']).toBe(1);
    expect(agg.feedback).toHaveLength(1);
    expect(agg.topGerai[0]?.nama_gerai).toBe('A');
  });
});
