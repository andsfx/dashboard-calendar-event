import { useEffect, useState } from 'react';
import { X, Check, Loader2, KeyRound, Mail, Shield } from 'lucide-react';
import { ModalWrapper } from '../modals/ModalWrapper';
import { apiPost, ApiError } from '../../lib/rest';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { Label } from '../shadcn/label';
import { NativeSelect } from '../shadcn/native-select';
import { UserEventAssignment, type AssignableEvent } from './UserEventAssignment';

export interface EditableUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  assignedEvents?: string[];
}

interface Props {
  isOpen: boolean;
  user: EditableUser | null;
  /** Id user yang sedang login — role akun sendiri tidak boleh diubah. */
  currentUserId?: string;
  /** Event yang bisa ditugaskan ke akun `eo_tenant` (`users.assigned_events`). */
  assignableEvents?: AssignableEvent[];
  onClose: () => void;
  /** true bila server menerima perubahan (pemanggil me-refresh daftar). */
  onSaved: () => void;
}

const ROLE_OPTIONS: { value: string; label: string }[] = [
  { value: 'superadmin', label: 'Superadmin' },
  { value: 'admin', label: 'Admin' },
  { value: 'demo', label: 'Demo (hanya lihat)' },
  { value: 'viewer', label: 'Viewer' },
  { value: 'eo_tenant', label: 'EO/Tenant' },
  { value: 'tenant_relation', label: 'Tenant Relation' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

/**
 * Edit pengguna: email, nama tampilan, role, dan password.
 *
 * Hanya field yang benar-benar berubah yang dikirim ke `/users-update`, dan
 * password kosong berarti "jangan ubah" — bukan "kosongkan".
 */
export function UserEditModal({ isOpen, user, currentUserId, assignableEvents = [], onClose, onSaved }: Props) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState('viewer');
  const [assignedEvents, setAssignedEvents] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Isi ulang form tiap kali modal dibuka untuk user berbeda.
  useEffect(() => {
    if (!isOpen || !user) return;
    setEmail(user.email);
    setDisplayName(user.displayName);
    setRole(user.role);
    setAssignedEvents(user.assignedEvents ?? []);
    setPassword('');
    setError('');
    setIsSubmitting(false);
  }, [isOpen, user]);

  const isSelf = !!user && user.id === currentUserId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');

    const nextEmail = email.trim().toLowerCase();
    if (!nextEmail) return setError('Email wajib diisi.');
    if (!EMAIL_RE.test(nextEmail)) return setError('Format email tidak valid.');
    if (password && password.length < MIN_PASSWORD) {
      return setError(`Password minimal ${MIN_PASSWORD} karakter.`);
    }

    // Kirim hanya yang berubah — server menolak payload kosong.
    const body: Record<string, string | string[]> = { user_id: user.id };
    if (nextEmail !== user.email.toLowerCase()) body.email = nextEmail;
    if (displayName.trim() !== user.displayName) body.display_name = displayName.trim();
    if (role !== user.role) body.role = role;
    if (password) body.password = password;
    const prevAssigned = user.assignedEvents ?? [];
    const assignedChanged = assignedEvents.length !== prevAssigned.length
      || assignedEvents.some(id => !prevAssigned.includes(id));
    if (role === 'eo_tenant' && assignedChanged) body.assigned_events = assignedEvents;

    if (Object.keys(body).length === 1) {
      setError('Tidak ada perubahan.');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiPost<{ success: boolean }>('/users-update', body);
      onSaved();
      onClose();
    } catch (err) {
      // apiPost melempar ApiError pada 4xx/5xx — pesan server (mis. "Email
      // sudah terdaftar", "Tidak bisa mengubah role sendiri") ditampilkan apa adanya.
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  const labelClass = 'mb-1 block text-xs font-medium text-[var(--wf-ink-muted)]';

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} maxWidth="max-w-md" ariaLabelledBy="user-edit-title">
      <div className="overflow-hidden rounded-[var(--wf-radius-board)] border border-[var(--wf-rule)] bg-[var(--wf-board)]">
        <div className="h-1.5 w-full bg-[var(--wf-accent)]" />

        <div className="flex items-start justify-between p-5 pb-3">
          <div>
            <h3 id="user-edit-title" className="text-base font-bold text-[var(--wf-ink)]">Edit Pengguna</h3>
            <p className="mt-0.5 text-xs text-[var(--wf-ink-muted)]">{user.displayName || user.email}</p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Tutup"
            onClick={onClose}
            disabled={isSubmitting}
            className="touch-target-hit relative active:translate-y-0"
          >
            <X className="size-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 px-5 pb-5">
          <div>
            <Label htmlFor="ue-email" className={labelClass}>
              <Mail className="mr-1 inline h-3 w-3" aria-hidden="true" />Email
            </Label>
            <Input
              id="ue-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full"
            />
          </div>

          <div>
            <Label htmlFor="ue-name" className={labelClass}>Nama Tampilan</Label>
            <Input
              id="ue-name"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              className="w-full"
            />
          </div>

          <div>
            <Label htmlFor="ue-role" className={labelClass}>
              <Shield className="mr-1 inline h-3 w-3" aria-hidden="true" />Role
            </Label>
            <NativeSelect
              id="ue-role"
              value={role}
              onChange={e => setRole(e.target.value)}
              disabled={isSelf}
              className="w-full"
            >
              {ROLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NativeSelect>
            {isSelf && (
              <p className="mt-1 text-[11px] text-[var(--wf-action)]">
                Role akun sendiri tidak bisa diubah.
              </p>
            )}
          </div>

          {role === 'eo_tenant' && (
            <UserEventAssignment
              idPrefix="edit-user-event"
              events={assignableEvents}
              selected={assignedEvents}
              onChange={setAssignedEvents}
            />
          )}

          <div>
            <Label htmlFor="ue-password" className={labelClass}>
              <KeyRound className="mr-1 inline h-3 w-3" aria-hidden="true" />Password Baru
            </Label>
            <Input
              id="ue-password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={`Kosongkan bila tidak diubah (min. ${MIN_PASSWORD})`}
              className="w-full"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-600/10 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1"
            >
              {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {isSubmitting ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </div>
        </form>
      </div>
    </ModalWrapper>
  );
}
