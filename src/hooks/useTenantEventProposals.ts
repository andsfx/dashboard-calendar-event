import { useCallback, useEffect, useState } from 'react';
import {
  fetchTenantEventProposals, updateTenantEventProposal, deleteTenantEventProposal,
} from '../utils/api/tenantEventProposalsApi';
import type { TenantEventProposal, TenantEventProposalStatus } from '../types';

/**
 * State pengajuan kolaborasi tenant untuk dashboard admin.
 *
 * Mutasi tidak optimistic: ubah status dan hapus keduanya bergantung pada
 * keputusan server (baris bisa saja sudah hilang), jadi UI menampilkan hasil
 * setelah server sukses — pola yang sama dengan useExhibitions.
 */
export function useTenantEventProposals(enabled: boolean) {
  const [proposals, setProposals] = useState<TenantEventProposal[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  /** Galat muat daftar saja; `error` tetap dipakai untuk umpan balik mutasi. */
  const [loadError, setLoadError] = useState('');

  const reload = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    setLoadError('');
    try {
      setProposals(await fetchTenantEventProposals());
      setError('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengajuan kolaborasi tenant');
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat pengajuan kolaborasi tenant');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setProposals([]);
      setError('');
      setLoadError('');
      setIsLoading(false);
      return;
    }
    void reload();
  }, [enabled, reload]);

  const runMutation = useCallback(async (mutate: () => Promise<void>): Promise<boolean> => {
    try {
      await mutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan');
      return false;
    }
    // Mutasi berhasil tapi reload gagal → pemanggil harus tahu agar draft
    // lokal tidak dibuang sementara layar masih menampilkan data lama.
    return reload();
  }, [reload]);

  const reviewProposal = useCallback(
    (id: string, status: TenantEventProposalStatus, internalNotes?: string) =>
      runMutation(() => updateTenantEventProposal(id, {
        status,
        ...(internalNotes !== undefined ? { internalNotes } : {}),
      })),
    [runMutation],
  );

  const saveNotes = useCallback(
    (id: string, internalNotes: string) => runMutation(() => updateTenantEventProposal(id, { internalNotes })),
    [runMutation],
  );

  const removeProposal = useCallback(
    (id: string) => runMutation(() => deleteTenantEventProposal(id)),
    [runMutation],
  );

  return { proposals, isLoading, error, loadError, reload, reviewProposal, saveNotes, removeProposal };
}
