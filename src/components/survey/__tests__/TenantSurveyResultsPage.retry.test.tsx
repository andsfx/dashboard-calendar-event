import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyResultsPage from '../TenantSurveyResultsPage';

const state = vi.hoisted(() => ({
  surveys: [] as unknown[],
  isLoading: false,
  error: null as string | null,
  refreshSurveys: vi.fn(),
}));
const rosterMock = vi.hoisted(() => vi.fn());

vi.mock('../../../hooks/useTenantSurveys', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../hooks/useTenantSurveys')>();
  return {
    ...actual,
    useTenantSurveys: () => state,
  };
});

vi.mock('../../../utils/domainApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../utils/domainApi')>();
  return {
    ...actual,
    fetchPublicTenantRoster: (...args: unknown[]) => rosterMock(...args),
  };
});

beforeEach(() => {
  state.surveys = [];
  state.isLoading = false;
  state.error = null;
  state.refreshSurveys.mockReset();
  rosterMock.mockReset();
  rosterMock.mockResolvedValue([]);
});

describe('TenantSurveyResultsPage — retry galat (O-12)', () => {
  it('banner galat survei punya tombol Coba lagi yang memanggil refreshSurveys', async () => {
    state.error = 'Gagal memuat survei.';
    render(
      <MemoryRouter>
        <TenantSurveyResultsPage events={[]} publicMode />
      </MemoryRouter>,
    );

    const alert = screen.getByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(state.refreshSurveys).toHaveBeenCalledTimes(1);
    expect(alert).toBeInTheDocument();
  });

  it('galat roster menampilkan tombol Coba lagi yang memuat ulang roster', async () => {
    rosterMock.mockRejectedValueOnce(new Error('Network down'));
    render(
      <MemoryRouter>
        <TenantSurveyResultsPage events={[]} publicMode />
      </MemoryRouter>,
    );

    const checklistTab = await screen.findByRole('tab', { name: /Daftar periksa tenant/i });
    fireEvent.click(checklistTab);

    await waitFor(() => {
      expect(screen.getByText(/Data tenant gagal dimuat/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => {
      expect(rosterMock).toHaveBeenCalledTimes(2);
    });
  });
});
