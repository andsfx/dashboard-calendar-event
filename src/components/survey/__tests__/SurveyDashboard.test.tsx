/**
 * @vitest-environment jsdom
 */
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiGetMock = vi.fn();

vi.mock('../../../lib/rest', () => ({
  apiGet: (...args: unknown[]) => apiGetMock(...args),
  apiPost: vi.fn(),
  apiBlob: vi.fn(),
}));

import { SurveyDashboard } from '../SurveyDashboard';

describe('SurveyDashboard — P1-20 stabilitas fetch /survey/config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiGetMock.mockImplementation(async (path: string) => {
      if (path === '/survey/stats') {
        return {
          total_responses: 0,
          organizer_responses: 0,
          public_responses: 0,
          unique_events: 0,
          mall_avg: null,
          eo_avg: null,
          nps_score: null,
          recent: [],
        };
      }
      if (path.startsWith('/survey/config')) {
        return { is_active: true, has_config: true };
      }
      return {};
    });
  });

  it('referensi array events baru dengan ID sama tidak memicu ulang GET /survey/config', async () => {
    const events1 = [
      { id: 'evt_1', acara: 'Event A', status: 'past' },
      { id: 'evt_2', acara: 'Event B', status: 'ongoing' },
    ];
    const { rerender } = render(
      <MemoryRouter>
        <SurveyDashboard events={events1} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      const configCalls = apiGetMock.mock.calls.filter(([p]) => String(p).startsWith('/survey/config'));
      expect(configCalls).toHaveLength(2);
    });

    // Simulasi polling 30s: array reference baru dengan ID yang sama persis
    const events2 = [
      { id: 'evt_1', acara: 'Event A', status: 'past' },
      { id: 'evt_2', acara: 'Event B', status: 'ongoing' },
    ];
    rerender(
      <MemoryRouter>
        <SurveyDashboard events={events2} />
      </MemoryRouter>,
    );

    await new Promise((r) => setTimeout(r, 20));
    const configCallsAfter = apiGetMock.mock.calls.filter(([p]) => String(p).startsWith('/survey/config'));
    expect(configCallsAfter).toHaveLength(2);
  });
});
