/**
 * Regresi F-16 (audit 2026-11-28): `handleSaveTheme` memakai `sheetRow` sebagai
 * penanda "sudah ada", padahal `fetchThemesAndHolidays` tidak pernah mengisi
 * `sheetRow` (annual_themes dibaca lewat `id`). Akibatnya edit tema selalu
 * jatuh ke `addTheme` dan membuat duplikat.
 */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useThemeHandlers } from '../useThemeHandlers';
import type { AnnualTheme } from '../../types';

function theme(overrides: Partial<AnnualTheme> = {}): AnnualTheme {
  return { id: 'thm_1', name: 'Ramadan', dateStart: '2026-03-01', dateEnd: '2026-03-30', color: '#00918e', ...overrides };
}

function deps() {
  return {
    showToast: vi.fn(),
    addTheme: vi.fn(async () => true),
    updateTheme: vi.fn(async () => true),
    deleteTheme: vi.fn(async () => true),
    confirm: vi.fn(async () => true),
  };
}

describe('useThemeHandlers — percabangan simpan (F-16)', () => {
  it('tema yang punya id memanggil updateTheme, bukan addTheme', async () => {
    const d = deps();
    const { result } = renderHook(() => useThemeHandlers(d));

    await act(async () => {
      await result.current.handleSaveTheme(theme({ sheetRow: 3 }));
    });

    expect(d.updateTheme).toHaveBeenCalledTimes(1);
    expect(d.addTheme).not.toHaveBeenCalled();
  });

  it('tema tanpa id memanggil addTheme', async () => {
    const d = deps();
    const { result } = renderHook(() => useThemeHandlers(d));

    await act(async () => {
      await result.current.handleSaveTheme(theme({ id: '' }));
    });

    expect(d.addTheme).toHaveBeenCalledTimes(1);
    expect(d.updateTheme).not.toHaveBeenCalled();
  });
});
