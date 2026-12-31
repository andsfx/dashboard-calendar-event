import { useState, useEffect, useCallback } from 'react';
import {
  Users, UserPlus, Shield, Eye, Building2, Loader2,
  ToggleLeft, ToggleRight, Pencil, Trash2, Mail, Check, X,
  Crown, BarChart3, AlertCircle, RefreshCw,
} from 'lucide-react';
import { useConfirmDialog } from '../modals/useConfirmDialog';
import { createOrInviteAdminUser, fetchAdminUsers, setAdminUserActive, deactivateAdminUser, type AdminUser } from '../../utils/api/usersApi';
import { ROLE_DISPLAY_NAMES } from '../../utils/roleDisplay';
import { Button } from '../shadcn/button';
import { Input } from '../shadcn/input';
import { NativeSelect } from '../shadcn/native-select';
import { UserEditModal } from './UserEditModal';
import { UserEventAssignment, type AssignableEvent } from './UserEventAssignment';
import { Empty, EmptyDescription, EmptyTitle } from '../shadcn/empty';

const ROLE_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  superadmin: { label: ROLE_DISPLAY_NAMES.superadmin, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Crown className="h-3 w-3" /> },
  admin: { label: ROLE_DISPLAY_NAMES.admin, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Shield className="h-3 w-3" /> },
  viewer: { label: ROLE_DISPLAY_NAMES.viewer, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Eye className="h-3 w-3" /> },
  demo: { label: ROLE_DISPLAY_NAMES.demo, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Eye className="h-3 w-3" /> },
  eo_tenant: { label: ROLE_DISPLAY_NAMES.eo_tenant, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Building2 className="h-3 w-3" /> },
  tenant_relation: { label: ROLE_DISPLAY_NAMES.tenant_relation, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <BarChart3 className="h-3 w-3" /> },
};

interface UserManagementProps {
  /** Akun demo: hanya melihat. Tombol mutasi disembunyikan (backend juga menolak). */
  readOnly?: boolean;
  /** Id user yang sedang login — role akun sendiri tidak boleh diubah. */
  currentUserId?: string;
  /** Event yang bisa ditugaskan ke akun `eo_tenant` (`users.assigned_events`). */
  assignableEvents?: AssignableEvent[];
}

export function UserManagement({ readOnly = false, currentUserId, assignableEvents = [] }: UserManagementProps = {}) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const { confirm, dialog: confirmDialogEl } = useConfirmDialog();
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState<'invite' | 'create' | null>(null);
  const [formData, setFormData] = useState({ email: '', password: '', role: 'viewer', displayName: '', eoOrganization: '', assignedEvents: [] as string[] });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      // GET /api/v1/users → mapper usersApi (snake_case → AdminUser camelCase).
      setUsers(await fetchAdminUsers());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  }, []);

  // Ambil daftar user saat mount (dulu absen — spinner berputar selamanya).
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleToggleActive = useCallback(async (userId: string, currentActive: boolean) => {
    const target = users.find(u => u.id === userId);
    const ok = await confirm({
      title: currentActive ? 'Nonaktifkan user ini?' : 'Aktifkan user ini?',
      message: currentActive ? 'User tidak akan bisa login sampai diaktifkan kembali.' : 'User akan bisa login kembali.',
      subject: target?.displayName || target?.email,
      confirmLabel: currentActive ? 'Nonaktifkan' : 'Aktifkan',
    });
    if (!ok) return;
    try {
      await setAdminUserActive(userId, !currentActive);
      fetchUsers();
    } catch (err) {
      // Sebelumnya body `success:false` diabaikan diam-diam untuk kegagalan
      // jaringan (apiPost melempar) — operator tidak tahu status belum berubah.
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status user');
    }
  }, [confirm, fetchUsers, users]);
  const handleDelete = useCallback(async (userId: string) => {
    const ok = await confirm({
      title: 'Nonaktifkan user ini?',
      message: 'User tidak akan bisa login sampai diaktifkan kembali.',
      confirmLabel: 'Nonaktifkan',
    });
    if (!ok) return;
    try {
      await deactivateAdminUser(userId);
      fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menonaktifkan user');
    }
  }, [confirm, fetchUsers]);


  const handleSubmitForm = useCallback(async () => {
    setFormLoading(true);
    setFormError('');
    setFormSuccess('');

    try {
      await createOrInviteAdminUser(showForm === 'invite' ? 'invite' : 'create', {
        email: formData.email,
        password: formData.password,
        role: formData.role,
        displayName: formData.displayName,
        eoOrganization: formData.eoOrganization,
        assignedEvents: formData.role === 'eo_tenant' ? formData.assignedEvents : [],
      });
      setFormSuccess(showForm === 'invite' ? 'Undangan terkirim!' : 'User berhasil dibuat!');
      setFormData({ email: '', password: '', role: 'viewer', displayName: '', eoOrganization: '', assignedEvents: [] });
      fetchUsers();
      setTimeout(() => { setShowForm(null); setFormSuccess(''); }, 2000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal terhubung ke server');
    } finally {
      setFormLoading(false);
    }
  }, [showForm, formData, fetchUsers]);

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-[var(--wf-accent)]" /></div>;
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-[var(--wf-ink-muted)]">{users.length} user terdaftar</p>
        </div>
        <div className="flex gap-2">
          {!readOnly && (<>
          <Button onClick={() => setShowForm('invite')}>
            <Mail className="size-3.5" /> Undang
          </Button>
          <Button variant="outline" onClick={() => setShowForm('create')}>
            <UserPlus className="size-3.5" /> Buat Manual
          </Button>
          </>)}
        </div>
      </div>

      {/* Error */}
      {loadError && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p>{loadError}</p>
            <Button variant="ghost" type="button" onClick={() => { void fetchUsers(); }} className="mt-2 h-auto! underline underline-offset-2 active:translate-y-0">
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Coba lagi
            </Button>
          </div>
        </div>
      )}
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">{error}</div>}

      {/* Create/Invite Form */}
      {showForm && !readOnly && (
        <div className="rounded-2xl border border-[var(--wf-rule)] bg-[var(--wf-accent-soft)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--wf-ink)]">
              {showForm === 'invite' ? 'Undang User Baru' : 'Buat User Manual'}
            </h3>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Tutup form"
              onClick={() => { setShowForm(null); setFormError(''); setFormSuccess(''); }}
              className="active:translate-y-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input type="email" aria-label="Alamat email" placeholder="Alamat email" value={formData.email} onChange={e => setFormData(p => ({ ...p, email: e.target.value }))} className="w-full" />
            {showForm === 'create' && (
              <Input type="password" aria-label="Password (minimal 6 karakter)" placeholder="Password (minimal 6)" value={formData.password} onChange={e => setFormData(p => ({ ...p, password: e.target.value }))} className="w-full" />
            )}
            <Input type="text" aria-label="Nama tampilan" placeholder="Nama Tampilan" value={formData.displayName} onChange={e => setFormData(p => ({ ...p, displayName: e.target.value }))} className="w-full" />
            <NativeSelect
              aria-label="Peran pengguna"
              value={formData.role}
              onChange={e => setFormData(p => ({ ...p, role: e.target.value }))}
              className="w-full"
            >
              <option value="admin">Admin</option>
              <option value="viewer">Viewer</option>
              <option value="demo">Demo (hanya lihat)</option>
              <option value="eo_tenant">EO/Tenant</option>
              <option value="tenant_relation">Tenant Relation</option>
            </NativeSelect>
            {formData.role === 'eo_tenant' && (
              <Input type="text" aria-label="Nama organisasi EO" placeholder="Nama Organisasi EO" value={formData.eoOrganization} onChange={e => setFormData(p => ({ ...p, eoOrganization: e.target.value }))} className="w-full sm:col-span-2" />
            )}
            {formData.role === 'eo_tenant' && (
              <UserEventAssignment
                idPrefix="new-user-event"
                events={assignableEvents}
                selected={formData.assignedEvents}
                onChange={assignedEvents => setFormData(p => ({ ...p, assignedEvents }))}
              />
            )}
          </div>
          {formError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{formError}</p>}
          {formSuccess && <p className="mt-2 text-xs text-[var(--wf-live)]">{formSuccess}</p>}
          <Button className="mt-3" onClick={handleSubmitForm} disabled={formLoading || !formData.email || !formData.role}>
            {formLoading ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
            {showForm === 'invite' ? 'Kirim Undangan' : 'Buat User'}
          </Button>
        </div>
      )}

      {/* Users table */}
      <div className="ui-dashboard-surface">
        <div className="divide-y divide-[var(--wf-rule)]">
          {users.length === 0 && !loadError && (
            <div className="p-6">
              <Empty className="border-0 bg-transparent p-0">
                <EmptyTitle className="text-sm font-semibold text-[var(--wf-ink)]">Belum ada pengguna</EmptyTitle>
                <EmptyDescription className="text-sm text-[var(--wf-ink-muted)]">
                  Undang staf pertama lewat tombol di atas untuk memberi akses dashboard.
                </EmptyDescription>
              </Empty>
            </div>
          )}
          {users.map((u) => {
            const roleInfo = ROLE_LABELS[u.role] || { label: u.role, color: 'bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)] border border-[var(--wf-rule)]', icon: <Shield className="h-3 w-3" /> };
            // Label aksesibel harus unik: displayName boleh sama (dua user
            // bernama "demo"), email tidak — jadi email disertakan.
            const userLabel = u.displayName ? `${u.displayName} (${u.email})` : u.email;
            return (
              <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                {/* Avatar */}
<div className="flex size-9 shrink-0 items-center justify-center rounded-[var(--wf-radius-control)] bg-[var(--wf-board-2)] text-[var(--wf-ink-muted)]" aria-hidden="true">
                  <Users className="h-4 w-4" />
                </div>
                {/* Info */}
                <div className="min-w-0 flex-1">
                  {/* `flex-wrap`: badge peran + "Nonaktif" tidak menyusut, jadi
                      tanpa wrap keduanya memakan seluruh baris dan nama user
                      ter-squeeze sampai ~14px di layar 375px (hanya "…"). */}
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-[var(--wf-ink)]">{u.displayName}</p>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleInfo.color}`}>
                      {roleInfo.icon} {roleInfo.label}
                    </span>
                    {!u.isActive && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-800 dark:bg-red-900/30 dark:text-red-400">Nonaktif</span>
                    )}
                  </div>
                  <p className="truncate text-xs text-[var(--wf-ink-muted)]">{u.email}</p>
                </div>
                {!readOnly && (
                  <div className="flex shrink-0 items-center gap-1">
                    {/* Edit tersedia untuk semua baris — superadmin pun perlu
                        bisa mengganti email/password miliknya sendiri. */}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditingUser(u)}
                      title="Edit user"
                      aria-label={`Edit ${userLabel}`}
                      className="active:translate-y-0"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    {/* Toggle/delete sengaja tidak tersedia untuk superadmin:
                        mencegah akun superadmin terakhir terkunci. */}
                    {u.role !== 'superadmin' && (<>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleToggleActive(u.id, u.isActive)}
                      title={u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      aria-label={`${u.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${userLabel}`}
                      aria-pressed={u.isActive}
                      className="active:translate-y-0"
                    >
                      {u.isActive ? <ToggleRight className="size-5" /> : <ToggleLeft className="size-5" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleDelete(u.id)}
                      title="Nonaktifkan user"
                      aria-label={`Nonaktifkan ${userLabel}`}
                      className="active:translate-y-0"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                    </>)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <UserEditModal
        isOpen={!!editingUser}
        user={editingUser}
        currentUserId={currentUserId}
        assignableEvents={assignableEvents}
        onClose={() => setEditingUser(null)}
        onSaved={fetchUsers}
      />
      {confirmDialogEl}
    </div>
  );
}

