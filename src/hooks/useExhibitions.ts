import { useCallback, useEffect, useState } from 'react';
import {
  fetchExhibitions, createExhibition, updateExhibition, deleteExhibition, setExhibitionPublication,
  fetchExhibitionLeads, updateExhibitionLead, fetchExhibitionActivations,
  fetchExhibitionSlots, createExhibitionSlot, updateExhibitionSlot, deleteExhibitionSlot,
  generateExhibitionSlots, publishCollaborationToEvent,
  linkExhibitionActivation, unlinkExhibitionActivation,
  type AdminExhibition, type CollaborationReviewPatch, type ExhibitionSlotInput,
} from '../utils/api/exhibitionsApi';
import type { ExhibitionActivation, ExhibitionInput, ExhibitionLead, ExhibitionSlot } from '../types';

/**
 * State pameran/kolaborasi untuk dashboard admin.
 *
 * Mutasi tidak optimistic: create/link membutuhkan ID + validasi server
 * (periode aktivasi, kapasitas slot), jadi UI hanya menampilkan hasil setelah
 * server sukses.
 */
export function useExhibitions(enabled: boolean) {
  const [exhibitions, setExhibitions] = useState<AdminExhibition[]>([]);
  const [leads, setLeads] = useState<ExhibitionLead[]>([]);
  const [activations, setActivations] = useState<ExhibitionActivation[]>([]);
  const [slots, setSlots] = useState<ExhibitionSlot[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  /** Galat muat daftar saja; `error` tetap dipakai untuk umpan balik mutasi. */
  const [loadError, setLoadError] = useState('');

  const reload = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    setLoadError('');
    try {
      const [nextExhibitions, nextLeads, nextActivations, nextSlots] = await Promise.all([
        fetchExhibitions(), fetchExhibitionLeads(), fetchExhibitionActivations(), fetchExhibitionSlots(),
      ]);
      setExhibitions(nextExhibitions);
      setLeads(nextLeads);
      setActivations(nextActivations);
      setSlots(nextSlots);
      setError('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pameran');
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data pameran');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      // Sesi berubah/role dicabut: jangan tinggalkan data pameran/lead lama
      // di state yang dipakai ulang oleh role berikutnya (mis. demo).
      setExhibitions([]);
      setLeads([]);
      setActivations([]);
      setSlots([]);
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

  const saveExhibition = useCallback(
    (input: ExhibitionInput, id?: string) => runMutation(async () => {
      if (id) await updateExhibition(id, input);
      else await createExhibition(input);
    }),
    [runMutation],
  );

  const removeExhibition = useCallback(
    (id: string) => runMutation(() => deleteExhibition(id)),
    [runMutation],
  );

  const togglePublication = useCallback(
    (id: string, published: boolean) => runMutation(() => setExhibitionPublication(id, published)),
    [runMutation],
  );

  const reviewLead = useCallback(
    (id: string, patch: CollaborationReviewPatch) =>
      runMutation(() => updateExhibitionLead(id, patch)),
    [runMutation],
  );

  const publishLead = useCallback(
    (id: string) => runMutation(async () => { await publishCollaborationToEvent(id); }),
    [runMutation],
  );

  const saveSlot = useCallback(
    (exhibitionId: string, input: ExhibitionSlotInput, id?: string) => runMutation(async () => {
      if (id) await updateExhibitionSlot(id, input);
      else await createExhibitionSlot(exhibitionId, input);
    }),
    [runMutation],
  );

  const removeSlot = useCallback(
    (id: string) => runMutation(() => deleteExhibitionSlot(id)),
    [runMutation],
  );

  const generateSlots = useCallback(
    (exhibitionId: string, options: Pick<ExhibitionSlotInput, 'startTime' | 'endTime' | 'zoneName' | 'capacity'>) =>
      runMutation(async () => { await generateExhibitionSlots(exhibitionId, options); }),
    [runMutation],
  );

  const linkActivation = useCallback(
    (exhibitionId: string, eventId: string) => runMutation(() => linkExhibitionActivation(exhibitionId, eventId)),
    [runMutation],
  );

  const unlinkActivation = useCallback(
    (eventId: string) => runMutation(() => unlinkExhibitionActivation(eventId)),
    [runMutation],
  );

  return {
    exhibitions, leads, activations, slots, isLoading, error, loadError,
    reload, saveExhibition, removeExhibition, togglePublication, reviewLead, publishLead,
    saveSlot, removeSlot, generateSlots, linkActivation, unlinkActivation,
  };
}
