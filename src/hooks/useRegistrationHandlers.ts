import { useState, useCallback, useEffect, useRef } from 'react';
import type { CommunityRegistration, RegistrationStatus, DraftEventItem, ToastMessage } from '../types';
import { fetchCommunityRegistrations, updateRegistrationStatus } from '../utils/domainApi';
import { REGISTRATION_SUPPORT_OPTIONS } from '../constants/registrationSupport';
import { parseDateStrLocal, MONTH_NAMES } from '../utils/eventUtils';

type ShowToast = (type: ToastMessage['type'], title: string, message: string) => void;

export type RegistrationHandlersDeps = {
  showToast: ShowToast;
  canViewRegistrations: boolean;
  dashboardPath: string;
  /**
   * True hanya di route `/dashboard/*`. Data pendaftaran adalah urusan admin
   * (Command Center `/dashboard` + `/dashboard/registrations`); halaman publik
   * `/` memakai `dashboardPath === '/'` yang sama sehingga tanpa pembeda ini
   * kegagalan fetch (mis. API mati) memunculkan toast internal
   * "Data pendaftaran belum berhasil dimuat" di landing page pengunjung.
   */
  isDashboardRoute: boolean;
  setEditingDraft: (v: DraftEventItem | null) => void;
  setShowDraftModal: (v: boolean) => void;
};

export interface RegistrationHandlersResult {
  communityRegistrations: CommunityRegistration[];
  isRegLoading: boolean;
  regError: string | null;
  showRegDetail: boolean;
  setShowRegDetail: (v: boolean) => void;
  selectedRegistration: CommunityRegistration | null;
  setSelectedRegistration: (v: CommunityRegistration | null) => void;
  refreshRegistrations: () => Promise<void>;
  handleRegDetail: (reg: CommunityRegistration) => void;
  handleUpdateRegStatus: (id: string, status: RegistrationStatus, adminNote: string) => Promise<boolean>;
  handleCreateEventFromRegistration: (registration: CommunityRegistration) => void;
}

export function useRegistrationHandlers(deps: RegistrationHandlersDeps): RegistrationHandlersResult {
  const { showToast, canViewRegistrations, dashboardPath, isDashboardRoute, setEditingDraft, setShowDraftModal } = deps;

  const [communityRegistrations, setCommunityRegistrations] = useState<CommunityRegistration[]>([]);
  const [loadState, setLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const requestId = useRef(0);
  const [showRegDetail, setShowRegDetail] = useState(false);
  const [selectedRegistration, setSelectedRegistration] = useState<CommunityRegistration | null>(null);

  const shouldLoadRegistrations = isDashboardRoute && canViewRegistrations
    && (dashboardPath === '/registrations' || dashboardPath === '/');

  const refreshRegistrations = useCallback(async () => {
    if (!shouldLoadRegistrations) return;
    const id = ++requestId.current;
    setLoadState('loading');
    try {
      const regs = await fetchCommunityRegistrations();
      if (id !== requestId.current) return;
      setCommunityRegistrations(regs);
      setSelectedRegistration(prev => (prev ? (regs.find(r => r.id === prev.id) ?? prev) : null));
      setLoadState('ready');
    } catch {
      if (id === requestId.current) setLoadState('error');
    }
  }, [shouldLoadRegistrations]);

  useEffect(() => {
    // Pusat Komando (`/dashboard`) juga menampilkan antrian pendaftaran
    // (baris di register "Perlu tindakan"), jadi data ini harus dimuat di sana
    // juga — bukan hanya di `/dashboard/registrations`. Tanpa ini angkanya
    // selalu 0.
    //
    // `isDashboardRoute` wajib: dashboardPath untuk halaman publik `/` juga
    // bernilai `/`, sehingga tanpa pembeda ini fetch ikut jalan di landing page
    // pengunjung dan kegagalannya memunculkan toast admin di halaman publik.
    if (shouldLoadRegistrations) {
      void refreshRegistrations();
      return () => { requestId.current += 1; };
    }
    // Role/sesi/route berubah: data pendaftaran (PII) tidak boleh tertinggal
    // untuk role berikutnya di SPA yang sama. Pakai functional update agar
    // state yang sudah bersih tidak memicu render (dan efek) berulang saat
    // identity dependency berubah.
    setCommunityRegistrations(prev => (prev.length === 0 ? prev : []));
    setSelectedRegistration(prev => (prev === null ? prev : null));
    setShowRegDetail(prev => (prev ? false : prev));
    setLoadState('idle');
    return undefined;
  }, [shouldLoadRegistrations, refreshRegistrations]);

  const handleRegDetail = useCallback((reg: CommunityRegistration) => {
    setSelectedRegistration(reg);
    setShowRegDetail(true);
  }, []);

  const handleUpdateRegStatus = useCallback(async (id: string, status: RegistrationStatus, adminNote: string) => {
    try {
      await updateRegistrationStatus(id, status, adminNote);
      await refreshRegistrations();
      const statusLabel: Record<RegistrationStatus, string> = { pending: 'Menunggu', reviewed: 'Ditinjau', approved: 'Disetujui', rejected: 'Ditolak' };
      showToast('success', 'Status diperbarui', `Pendaftaran berhasil diubah ke ${statusLabel[status]}.`);
      return true;
    } catch (err) {
      showToast(
        'error',
        'Gagal memperbarui',
        err instanceof Error && err.message ? err.message : 'Status pendaftaran belum berubah.',
      );
      return false;
    }
  }, [refreshRegistrations, showToast]);

  const handleCreateEventFromRegistration = useCallback((registration: CommunityRegistration) => {
    const dateStr = registration.preferredDate || '';
    const dateMeta = dateStr ? (() => {
      const DAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const d = parseDateStrLocal(dateStr);
      if (!d) return { day: '', tanggal: '', month: '' };
      return {
        day: DAY_ID[d.getDay()] || '',
        tanggal: `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`,
        month: MONTH_NAMES[d.getMonth()] || '',
      };
    })() : { day: '', tanggal: '', month: '' };

    const orgName = registration.organizationName || registration.communityName;
    const supportNeeds = registration.supportNeeds?.map(need =>
      REGISTRATION_SUPPORT_OPTIONS.find(option => option.value === need)?.label || need,
    ) || [];
    const internalNote = [
      `Dari pendaftaran: ${orgName} (${registration.id})`,
      ...(supportNeeds.length ? [`Kebutuhan dukungan yang diajukan: ${supportNeeds.join(', ')}`] : []),
    ].join('\n');
    const prefillData: Partial<DraftEventItem> = {
      acara: orgName, lokasi: registration.preferredAreaName || '', eo: orgName,
      pic: registration.pic, phone: registration.phone,
      keterangan: registration.description || '',
      dateStr, day: dateMeta.day, tanggal: dateMeta.tanggal, month: dateMeta.month,
      jam: '', categories: [], category: 'Umum', priority: 'medium',
      eventModel: 'free', progress: 'draft',
      internalNote,
      ...(registration.preferredAreaId ? { areaId: registration.preferredAreaId } : {}),
    };

    setEditingDraft({
      id: '', rowIndex: 0,
      tanggal: prefillData.tanggal || '', dateStr: prefillData.dateStr || '',
      day: prefillData.day || '', jam: '',
      acara: prefillData.acara || '', lokasi: prefillData.lokasi || '',
      eo: prefillData.eo || '', pic: prefillData.pic || '',
      phone: prefillData.phone || '', keterangan: prefillData.keterangan || '',
      internalNote: prefillData.internalNote || '',
      month: prefillData.month || '', category: 'Umum', categories: [],
      priority: 'medium', eventModel: 'free', eventNominal: '', eventModelNotes: '',
      progress: 'draft', published: false, deleted: false,
      ...(prefillData.areaId ? { areaId: prefillData.areaId } : {}),
      // Relasi asal disimpan sebagai kolom, bukan hanya teks internalNote:
      // publishDraft menyalinnya ke events.organization_id sehingga registrasi
      // langsung tampil "Sudah dijadwalkan" tanpa penautan manual.
      organizationId: registration.id,
    });
    setShowDraftModal(true);
    showToast('info', 'Buat Draft dari pendaftaran', 'Form Draft diisi dari data pendaftaran. Lengkapi lalu simpan. Approve tidak membuat Draft otomatis.');
  }, [setEditingDraft, setShowDraftModal, showToast]);

  return {
    communityRegistrations,
    isRegLoading: shouldLoadRegistrations && (loadState === 'idle' || loadState === 'loading'),
    regError: shouldLoadRegistrations && loadState === 'error' ? 'Pendaftaran belum bisa dimuat' : null,
    showRegDetail, setShowRegDetail,
    selectedRegistration, setSelectedRegistration,
    refreshRegistrations,
    handleRegDetail, handleUpdateRegStatus, handleCreateEventFromRegistration,
  };
}