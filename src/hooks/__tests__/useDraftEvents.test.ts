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
import {
  fetchDraftEvents, createDraftEvent, updateDraftEvent,
  deleteDraftEvent, publishDraftEvent, restoreDraftEvent,
} from '../../utils/domainApi';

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

describe('useDraftEvents — lifecycle draft & derivasi daftar', () => {
  const CONFIRM_DRAFT: DraftEventItem = { ...BASE_DRAFT, id: 'd-confirm', progress: 'confirm' };
  const PLAIN_DRAFT: DraftEventItem = { ...BASE_DRAFT, id: 'd-plain', progress: 'draft' };
  const PUBLISHED_DRAFT: DraftEventItem = { ...BASE_DRAFT, id: 'd-pub', progress: 'confirm', published: true, publishedAt: '2026-10-01T00:00:00Z' };
  const DELETED_DRAFT: DraftEventItem = { ...BASE_DRAFT, id: 'd-del', progress: 'cancel', deleted: true, deletedAt: '2026-10-02T00:00:00Z' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchDraftEvents).mockResolvedValue([CONFIRM_DRAFT, PLAIN_DRAFT, PUBLISHED_DRAFT, DELETED_DRAFT]);
  });

  it('activeDrafts hanya draft belum terbit/terhapus, draftHistory memuat sisanya', async () => {
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.activeDrafts.map(d => d.id)).toEqual(['d-confirm', 'd-plain']);
    expect(result.current.draftHistory.map(d => d.id).sort()).toEqual(['d-del', 'd-pub']);
  });

  it('publishDraft menandai draft terbit dan tidak tersentuh lagi oleh poll silent', async () => {
    vi.mocked(publishDraftEvent).mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = false;
    await act(async () => { ok = await result.current.publishDraft('d-confirm'); });
    expect(ok).toBe(true);
    expect(publishDraftEvent).toHaveBeenCalledWith('d-confirm');
    expect(result.current.draftHistory.some(d => d.id === 'd-confirm')).toBe(true);
    expect(result.current.activeDrafts.some(d => d.id === 'd-confirm')).toBe(false);
  });

  it('publishDraft menolak draft yang belum siap (progress bukan confirm)', async () => {
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = true;
    await act(async () => { ok = await result.current.publishDraft('d-plain'); });
    expect(ok).toBe(false);
    expect(publishDraftEvent).not.toHaveBeenCalled();
  });

  it('deleteDraft optimistis pindah ke Riwayat, rollback + pesan bila API gagal', async () => {
    vi.mocked(deleteDraftEvent).mockRejectedValueOnce(new Error('Gagal hapus'));
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = true;
    await act(async () => { ok = await result.current.deleteDraft('d-plain'); });
    expect(ok).toBe(false);
    expect(result.current.mutationError).toBe('Gagal hapus');
    // Rollback: draft kembali ke antrean aktif.
    expect(result.current.activeDrafts.some(d => d.id === 'd-plain')).toBe(true);
  });

  it('restoreDraft menghapus flag terhapus dan mengembalikan ke antrean aktif', async () => {
    vi.mocked(restoreDraftEvent).mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = false;
    await act(async () => { ok = await result.current.restoreDraft('d-del'); });
    expect(ok).toBe(true);
    expect(restoreDraftEvent).toHaveBeenCalledWith('d-del');
    expect(result.current.activeDrafts.some(d => d.id === 'd-del')).toBe(true);
    expect(result.current.draftHistory.some(d => d.id === 'd-del')).toBe(false);
  });

  it('restoreDraft menolak draft yang sudah terbit', async () => {
    const { result } = renderHook(() => useDraftEvents(true));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok = true;
    await act(async () => { ok = await result.current.restoreDraft('d-pub'); });
    expect(ok).toBe(false);
    expect(restoreDraftEvent).not.toHaveBeenCalled();
  });
});
