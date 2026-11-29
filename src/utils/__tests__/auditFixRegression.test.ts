/**
 * Regresi audit 2026-11-28 — kontrak yang diperbaiki sesi ini:
 *  - FE2-16: `cn()` tidak boleh menganggap `text-sm` dan `text-white` konflik,
 *    dan HARUS menganggap `bg-red-500`/`bg-blue-500` konflik.
 *  - FE2-17: jadwal bulanan 31 tidak boleh melompati bulan panjang berikutnya.
 *  - FE2-15: agregasi survei harus memakai satu daftar opsi positif dengan
 *    panel Analytics/TrendChart (`'< 10%'` ikut dihitung).
 */
import { describe, expect, it } from 'vitest';

import { cn } from '../cn';
import { generateRecurringDates } from '../eventUtils';
import { aggregateResults } from '../tenantSurveyResultsAggregate';
import { POSITIVE_SALES_OPTIONS } from '../surveyUtils';
import type { TenantEventSurvey } from '../../types';

describe('cn — resolusi konflik per properti (FE2-16)', () => {
  it('text-sm dan text-white bukan konflik (ukuran vs warna)', () => {
    expect(cn('text-sm', 'text-white')).toBe('text-sm text-white');
  });

  it('border-2, border-dashed, border-red-500 bukan konflik', () => {
    expect(cn('border-2', 'border-dashed', 'border-red-500'))
      .toBe('border-2 border-dashed border-red-500');
  });

  it('warna latar yang sama tetap saling menimpa', () => {
    const result = cn('bg-red-500', 'bg-blue-500');
    expect(result).toContain('bg-blue-500');
    expect(result).not.toContain('bg-red-500');
  });
});

describe('generateRecurringDates — bulanan (FE2-17)', () => {
  it('tanggal 31 Jan–Mei tidak melompati Maret/Mei', () => {
    const dates = generateRecurringDates('2026-01-31', {
      frequency: 'monthly',
      dayOfMonth: 31,
      endDate: '2026-05-31',
    });
    expect(dates).toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
  });

  it('tanggal 29 Februari tidak ikut tahun non-kabisat', () => {
    const dates = generateRecurringDates('2027-01-29', {
      frequency: 'monthly',
      dayOfMonth: 29,
      endDate: '2027-04-30',
    });
    expect(dates).toEqual(['2027-01-29', '2027-03-29', '2027-04-29']);
  });
});

describe('agregasi survei — opsi positif (FE2-15)', () => {
  it("'< 10%' dihitung sebagai kenaikan penjualan positif", () => {
    expect(POSITIVE_SALES_OPTIONS).toContain('< 10%');
    const rows = [{
      id: 'srv_1',
      eventId: 'evt_1',
      tenantName: 'Gerai A',
      kenaikanSales: '< 10%',
      kenaikanTraffic: 'Signifikan',
      status: 'submitted',
      createdAt: '2026-11-01T00:00:00.000Z',
    }] as unknown as TenantEventSurvey[];
    const summary = aggregateResults(rows);
    expect(summary.salesDist.counts['< 10%']).toBe(1);
  });
});
