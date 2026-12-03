import type { RegistrationSupportNeed } from '../types';

export const REGISTRATION_SUPPORT_OPTIONS: { value: RegistrationSupportNeed; label: string }[] = [
  { value: 'promotion', label: 'Promosi acara' },
  { value: 'tenant_collaboration', label: 'Kolaborasi tenant' },
  { value: 'sponsor_connection', label: 'Koneksi sponsor' },
];
