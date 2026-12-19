import {
  adminAction,
  draftItemToDbRow,
} from './_shared';
import { ApiError } from '../../lib/rest';
import type { DraftEventItem } from '../../types';

export async function createDraftEvent(
  draftData: Omit<DraftEventItem, 'id' | 'sheetRow' | 'rowIndex' | 'published' | 'publishedAt' | 'deleted' | 'deletedAt'>,
): Promise<{ row: number; id: string }> {
  // Jalur publik (POST /drafts) dipensiunkan di A-001 — hanya admin yang
  // membuat draft, lewat aksi admin `createDraft`.
  const result = await adminAction<{ success: boolean; error?: string; id?: string }>('createDraft', { data: draftItemToDbRow(draftData) });
  if (!result.success) throw new ApiError(result.error || 'Gagal membuat draf');
  return { row: 0, id: result.id || '' };
}

export async function updateDraftEvent(draftData: Partial<DraftEventItem> & { id: string }): Promise<void> {
  const { id, ...rest } = draftData;
  const result = await adminAction<{ success: boolean; error?: string }>('updateDraft', { id, data: draftItemToDbRow(rest) });
  if (!result.success) throw new ApiError(result.error || 'Gagal memperbarui draf');
}

export async function deleteDraftEvent(id: string): Promise<void> {
  const result = await adminAction<{ success: boolean; error?: string }>('deleteDraft', { id });
  if (!result.success) throw new ApiError(result.error || 'Gagal memindahkan draf ke Riwayat');
}

export async function publishDraftEvent(id: string): Promise<void> {
  const result = await adminAction<{ success: boolean; error?: string }>('publishDraft', { id });
  if (!result.success) throw new ApiError(result.error || 'Gagal menerbitkan draf');
}

export async function restoreDraftEvent(id: string): Promise<void> {
  const result = await adminAction<{ success: boolean; error?: string }>('restoreDraft', { id });
  if (!result.success) throw new ApiError(result.error || 'Gagal memulihkan draf');
}