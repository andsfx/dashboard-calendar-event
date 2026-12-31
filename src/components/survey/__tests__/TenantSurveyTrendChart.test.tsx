import '@testing-library/jest-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import TenantSurveyTrendChart from '../TenantSurveyTrendChart';

const state = vi.hoisted(() => ({
  trend: [] as unknown[],
  isLoading: false,
  error: null as string | null,
  refreshTrend: vi.fn(),
}));

vi.mock('../../../hooks/useTenantSurveys', () => ({
  useTenantSurveyMonthlyTrend: () => state,
}));

beforeEach(() => {
  state.trend = [];
  state.isLoading = false;
  state.error = null;
  state.refreshTrend.mockReset();
});

describe('TenantSurveyTrendChart — kegagalan muat (O-8)', () => {
  it('menampilkan galat dan tombol Coba lagi alih-alih menghilang', () => {
    state.error = 'Gagal memuat tren bulanan.';
    render(<TenantSurveyTrendChart eventFilter={null} />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Grafik tren bulanan gagal dimuat/i);
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(state.refreshTrend).toHaveBeenCalledTimes(1);
  });

  it('tetap tidak merender apa pun saat kosong tanpa galat', () => {
    const { container } = render(<TenantSurveyTrendChart eventFilter={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
