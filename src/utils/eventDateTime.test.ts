import { describe, expect, it } from 'vitest';
import { getStatus, getTodayIsoLocal, parseIsoDateLocal, parseTimeRange } from './eventDateTime';

describe('eventDateTime utilities', () => {
  it('parses valid ISO date in local timezone', () => {
    const parsed = parseIsoDateLocal('2026-03-24');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(2);
    expect(parsed?.getDate()).toBe(24);
  });

  it('returns null for invalid ISO date format', () => {
    expect(parseIsoDateLocal('24-03-2026')).toBeNull();
    expect(parseIsoDateLocal('')).toBeNull();
  });

  it('parses time range with dot and colon separators', () => {
    expect(parseTimeRange('10.00 - 14.30')).toEqual({
      startHour: 10,
      startMin: 0,
      endHour: 14,
      endMin: 30,
    });
    expect(parseTimeRange('09:15 - 10:45')).toEqual({
      startHour: 9,
      startMin: 15,
      endHour: 10,
      endMin: 45,
    });
  });

  it('returns null for invalid time range', () => {
    expect(parseTimeRange('10 - 14')).toBeNull();
    expect(parseTimeRange('abc')).toBeNull();
  });

  it('computes status upcoming and past correctly by date', () => {
    const now = new Date('2026-03-24T10:00:00+07:00'); // 24 Mar 2026 10:00 WIB
    expect(getStatus('2026-03-25', '', now)).toBe('upcoming');
    expect(getStatus('2026-03-23', '', now)).toBe('past');
  });

  it('computes same-day status using end time', () => {
    const nowBeforeEnd = new Date('2026-03-24T13:00:00+07:00');
    const nowAfterEnd = new Date('2026-03-24T15:01:00+07:00');
    expect(getStatus('2026-03-24', '10:00 - 15:00', nowBeforeEnd)).toBe('ongoing');
    expect(getStatus('2026-03-24', '10:00 - 15:00', nowAfterEnd)).toBe('past');
  });

  it('returns ongoing for same-day events with empty or unparseable time', () => {
    const now = new Date('2026-03-24T09:00:00+07:00');
    expect(getStatus('2026-03-24', '', now)).toBe('ongoing');
    expect(getStatus('2026-03-24', 'jam bebas', now)).toBe('ongoing');
  });

  it('formats today local ISO', () => {
    const date = new Date('2026-01-08T12:30:00+07:00');
    expect(getTodayIsoLocal(date)).toBe('2026-01-08');
  });

  it('menggunakan zona waktu Asia/Jakarta untuk getTodayIsoLocal (P1-22)', () => {
    // 18:00 UTC = 01:00 WIB hari berikutnya
    expect(getTodayIsoLocal(new Date('2026-07-12T18:00:00Z'))).toBe('2026-07-13');
  });
});
