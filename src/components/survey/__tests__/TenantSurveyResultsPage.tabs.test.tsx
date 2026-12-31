import '@testing-library/jest-dom';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyResultsPage from '../TenantSurveyResultsPage';

vi.mock('../../../hooks/useTenantSurveys', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../hooks/useTenantSurveys')>(),
  useTenantSurveys: () => ({ surveys: [], isLoading: false, error: null, refreshSurveys: vi.fn() }),
}));
vi.mock('../../../utils/domainApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../utils/domainApi')>(),
  fetchPublicTenantRoster: vi.fn().mockResolvedValue([]),
}));

describe('TenantSurveyResultsPage — tab aksesibel (O-11)', () => {
  it('tombol reset filter memiliki nama aksesibel dan mengosongkan filter', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><TenantSurveyResultsPage events={[]} publicMode /></MemoryRouter>);
    const dateFrom = screen.getByLabelText('Dari tanggal');
    fireEvent.change(dateFrom, { target: { value: '2026-12-01' } });
    const toolbar = screen.getByRole('region', { name: 'Filter' });
    await user.click(within(toolbar).getByRole('button', { name: 'Reset filter' }));
    expect(dateFrom).toHaveValue('');
    expect(within(toolbar).queryByRole('button', { name: 'Reset filter' })).not.toBeInTheDocument();
  });

  it('menghubungkan setiap tab ke panel dan memilih tab dengan keyboard', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><TenantSurveyResultsPage events={[]} publicMode /></MemoryRouter>);
    const summary = await screen.findByRole('tab', { name: /Ringkasan/i });
    const checklist = screen.getByRole('tab', { name: /Daftar periksa tenant/i });
    const share = screen.getByRole('tab', { name: /Bagikan/i });
    const detail = screen.getByRole('tab', { name: /Detail/i });
    for (const tab of [summary, checklist, share, detail]) {
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      const panel = document.getElementById(panelId!);
      expect(panel).toHaveAttribute('role', 'tabpanel');
      expect(panel).toHaveAttribute('aria-labelledby', tab.id);
    }
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    act(() => summary.focus());
    await user.keyboard('{ArrowRight}');
    expect(checklist).toHaveFocus();
    expect(checklist).toHaveAttribute('aria-selected', 'true');
    expect(checklist).toHaveAttribute('tabindex', '0');
    expect(summary).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', checklist.getAttribute('aria-controls'));
    await user.keyboard('{End}');
    expect(detail).toHaveFocus();
    expect(detail).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(summary).toHaveFocus();
    expect(summary).toHaveAttribute('aria-selected', 'true');
  });
});
