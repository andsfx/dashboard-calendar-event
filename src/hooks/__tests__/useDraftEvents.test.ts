/**
 * @vitest-environment jsdom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftEventItem } from '../../types';

vi.mock('../../utils/domainApi', () => ({
  fetchDraftEvents: vi.fn(),
  createDraftEvent: vi.fn(),
  updateDraftEvent: vi.fn(),
  deleteDraftEvent: vi.fn(),
  publishDraftEvent: vi.fn(),
  restoreDraftEvent: vi.fn(),
}));

import { useDraftEvents } from '../useDraftEvents';
import { fetchDraftEvents, createDraftEvent, updateDraftEvent } from '../../utils/domainApi';

const BASE_DRAFT: DraftEventItem = {
  id: 'temp-d1',
  rowIndex: 0,
  dateStr: '2026-10-10',
  day: 'Sabtu',
  tanggal: '10 Oktober 2026',
  jam: '10:00 - 12:00',
  acara: 'Draf Optimistik',
  lokasi: 'Atrium',
  eo: 'EO',
  pic: 'Budi',
  phone: '081234567890',
  keterangan: '',
  internalNote: '',
  month: 'Oktober',
  category: 'Umum',
  categories: ['Umum'],
  priority: 'medium',
  eventModel: '',
  eventNominal: '',
  eventModelNotes: '',
  progress: 'draft',
  published: false,
  publishedAt: '',
  deleted: false,
  deletedAt: '',
  isMultiDay: false,
  eventType: 'single',
  recurrenceGroupId: '',
  isRecurring: false,
};

describe('useDraftEvents — P1-20 polling & mutation guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('poll silent yang sedang berjalan tidak menimpa mutasi optimistik addDraft', async () => {
    vi.mocked(fetchDraftEvents).mockResolvedValueOnce([]);
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resolvePoll!: (v: DraftEventItem[]) => void;
    vi.mocked(fetchDraftEvents).mockImplementationOnce(() => new Promise((r) => { resolvePoll = r; }));

    let resolveCreate!: (v: { row: number; id: string }) => void;
    vi.mocked(createDraftEvent).mockImplementationOnce(() => new Promise((r) => { resolveCreate = r; }));

    let pollPromise!: Promise<void>;
    act(() => { pollPromise = result.current.refreshDrafts({ silent: true }); });

    let addPromise!: Promise<boolean>;
    act(() => { addPromise = result.current.addDraft(BASE_DRAFT); });
    expect(result.current.draftEvents.some(d => d.id === 'temp-d1')).toBe(true);

    await act(async () => {
      resolvePoll([]);
      await pollPromise;
    });
    expect(result.current.draftEvents.some(d => d.id === 'temp-d1')).toBe(true);

    await act(async () => {
      resolveCreate({ row: 1, id: 'real-d1' });
      await addPromise;
    });
    expect(result.current.draftEvents.some(d => d.id === 'real-d1')).toBe(true);
  });

  it('refreshDrafts({ silent: true }) tidak menghapus mutationError', async () => {
    vi.mocked(fetchDraftEvents).mockResolvedValue([BASE_DRAFT]);
    vi.mocked(updateDraftEvent).mockRejectedValueOnce(new Error('Gagal update'));

    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.updateDraft({ ...BASE_DRAFT, acara: 'Ubah' });
    });
    expect(result.current.mutationError).toBe('Gagal update');

    await act(async () => {
      await result.current.refreshDrafts({ silent: true });
    });
    expect(result.current.mutationError).toBe('Gagal update');
  });
});
