import { describe, expect, it } from 'vitest';
import { isSurveyPromoted } from '../api/surveysApi';

describe('isSurveyPromoted — aturan legacy-safe', () => {
  it('menampilkan CTA saat status belum terbaca (null)', () => {
    expect(isSurveyPromoted(null)).toBe(true);
  });

  it('menampilkan CTA saat event belum pernah diatur admin', () => {
    expect(isSurveyPromoted({ isActive: false, hasConfig: false })).toBe(true);
  });

  it('menampilkan CTA saat admin menandai aktif', () => {
    expect(isSurveyPromoted({ isActive: true, hasConfig: true })).toBe(true);
  });

  it('menyembunyikan CTA hanya saat admin menonaktifkan', () => {
    expect(isSurveyPromoted({ isActive: false, hasConfig: true })).toBe(false);
  });
});
