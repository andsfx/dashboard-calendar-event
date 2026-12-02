import { useEffect } from 'react';

/**
 * Konfirmasi keluar halaman saat isian belum terkirim.
 *
 * Browser hanya menyediakan dialog bawaan untuk `beforeunload`; teks kustom
 * tidak ditampilkan Chrome/Firefox modern, jadi kalimat di bawah hanya dipakai
 * browser yang masih menghormatinya. Semua kanal formulir publik memakai hook
 * yang sama supaya perilakunya konsisten.
 */
export function useUnsavedChangesGuard(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = 'Isian formulir belum terkirim. Yakin ingin meninggalkan halaman ini?';
      return event.returnValue;
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [enabled]);
}
