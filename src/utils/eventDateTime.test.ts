import { describe, expect, it } from 'vitest';
import { getStatus, getTodayIsoLocal, getTomorrowIsoLocal, getWeekendWindow, countdownLabel, parseIsoDateLocal, parseTimeRange, toWibWallClock } from './eventDateTime';

/**
 * Bangun instan dari jam dinding WIB secara eksplisit (UTC+7, tanpa DST), supaya
 * hasil getStatus tidak bergantung pada zona waktu mesin yang menjalankan tes.
 */
function wib(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m - 1, d, h - 7, min));
}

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
    const now = wib(2026, 3, 24, 10, 0); // 24 Mar 2026 10:00 WIB
    expect(getStatus('2026-03-25', '', now)).toBe('upcoming');
    expect(getStatus('2026-03-23', '', now)).toBe('past');
  });

  it('computes same-day status using end time', () => {
    const nowBeforeEnd = wib(2026, 3, 24, 13, 0);
    const nowAfterEnd = wib(2026, 3, 24, 15, 1);
    expect(getStatus('2026-03-24', '10:00 - 15:00', nowBeforeEnd)).toBe('ongoing');
    expect(getStatus('2026-03-24', '10:00 - 15:00', nowAfterEnd)).toBe('past');
  });

  it('returns ongoing for same-day events with empty or unparseable time', () => {
    const now = wib(2026, 3, 24, 9, 0);
    expect(getStatus('2026-03-24', '', now)).toBe('ongoing');
    expect(getStatus('2026-03-24', 'jam bebas', now)).toBe('ongoing');
  });

  it('menilai status memakai jam dinding WIB, bukan zona mesin', () => {
    // 2026-03-25 00:30 WIB = 2026-03-24 17:30 UTC: di mesin UTC masih tanggal 24,
    // tapi bagi pengguna WIB event tanggal 24 sudah lewat tengah malam.
    const now = wib(2026, 3, 25, 0, 30);
    expect(toWibWallClock(now).getDate()).toBe(25);
    expect(getStatus('2026-03-24', '10:00 - 15:00', now)).toBe('past');
    expect(getStatus('2026-03-25', '', now)).toBe('ongoing');
  });

  it('formats today ISO in WIB regardless of machine timezone', () => {
    // 2026-01-08 05:30 UTC = 12:30 WIB (masih tanggal 8); 2026-01-07 17:30 UTC = 00:30 WIB tanggal 8.
    expect(getTodayIsoLocal(new Date(Date.UTC(2026, 0, 8, 5, 30)))).toBe('2026-01-08');
    expect(getTodayIsoLocal(new Date(Date.UTC(2026, 0, 7, 17, 30)))).toBe('2026-01-08');
    expect(getTomorrowIsoLocal(new Date(Date.UTC(2026, 0, 7, 17, 30)))).toBe('2026-01-09');
    // 2025-12-31 17:00 UTC = 2026-01-01 00:00 WIB: weekend window ikut tahun WIB.
    const ww = getWeekendWindow(new Date(Date.UTC(2026, 0, 1, 0, 0)));
    expect(ww.start).toBe('2026-01-03');
    expect(ww.end).toBe('2026-01-04');
  });

  it('countdown dihitung dari jam WIB, bukan jam mesin', () => {
    // Event 8 jam lagi menurut WIB harus tetap "jam lagi" di TZ mesin mana pun.
    const now = wib(2026, 3, 24, 8, 0);
    expect(countdownLabel('2026-03-24', '16:00 - 17:00', now)).toBe('8 jam lagi');
  });
});
