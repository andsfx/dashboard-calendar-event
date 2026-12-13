import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TenantSurveyResultsPage from '../TenantSurveyResultsPage';

const fetchMock = vi.fn();

vi.mock('../../../utils/domainApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../utils/domainApi')>();
  return {
    ...actual,
    fetchPublicTenantRoster: (...args: unknown[]) => fetchMock(...args),
  };
});

describe('TenantSurveyResultsPage — error handling fetchPublicTenantRoster (P1-26)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: [] }),
      text: async () => JSON.stringify({ success: true, data: [] }),
    })));
  });

  it('menghentikan loading dan menampilkan pesan gagal saat fetchPublicTenantRoster reject', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Network down'));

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
  });
});
