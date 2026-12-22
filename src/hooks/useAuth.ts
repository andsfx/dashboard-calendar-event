import { useState, useEffect, useCallback, useMemo } from 'react';
import type { AuthUser, AuthState, LoginResult } from '../types/auth';
import { apiGet, apiPost, setUnauthorizedHandler, ApiError } from '../lib/rest';
import { mapAuthUser, type AuthUserRow } from '../utils/api/authMapper';
import { clearLetterStudioStorage } from '../lib/letterStudio/persistence';
/**
 * useAuth — manages authentication state (Opsi B: REST + cookie HttpOnly).
 *
 * On mount, checks existing session via GET /auth/me (through rest.ts,
 * credentials: 'include', cookie sb-access-token HttpOnly).
 * Provides login (email+password) and logout. Login legacy password-only
 * sudah dihapus total saat migrasi Opsi B.
 */

// ─── Dev mode auto-login bypass ────────────────────────────────
const DEV_AUTO_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_AUTO_LOGIN === 'true';
// Role yang dipakai bypass dev — untuk menguji UI per-role tanpa backend.
// `VITE_DEV_AUTO_LOGIN_ROLE=demo` mis. memverifikasi tampilan read-only.
const DEV_AUTO_LOGIN_ROLE = (import.meta.env.VITE_DEV_AUTO_LOGIN_ROLE || 'superadmin') as AuthUser['role'];
const devUser = (): AuthUser => ({
  id: 'dev-auto-login',
  email: 'dev@localhost',
  displayName: `Dev ${DEV_AUTO_LOGIN_ROLE}`,
  role: DEV_AUTO_LOGIN_ROLE,
});

interface AuthMeResponse {
  success: boolean;
  user: AuthUserRow | null;
}

interface AuthLoginResponse {
  success: boolean;
  user?: AuthUserRow | null;
  error?: string;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // ─── Session check on mount ─────────────────────────────────────
  useEffect(() => {
    if (DEV_AUTO_LOGIN) {
      setUser(devUser());
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    async function checkSession() {
      setSessionError(null);
      try {
        const data = await apiGet<AuthMeResponse>('/auth/me');
        if (cancelled) return;

        // REST /auth/me: user aktif atau null (tanpa session legacy).
        setUser(data.user ? mapAuthUser(data.user) : null);
        setSessionError(null);
      } catch (err) {
        if (!cancelled) {
          // 401 = sesi dicabut → data surat lokal ikut hilang. Gangguan jaringan
          // / 5xx tidak menghapus dokumen yang tersimpan.
          if (err instanceof ApiError && err.code === '401') clearLetterStudioStorage();
          setUser(null);
          // 401 = tanpa sesi (normal → form login biasa). Kegagalan jaringan
          // atau 5xx perlu disampaikan: operator melihat form login tanpa tahu
          // bahwa yang bermasalah adalah server/koneksi.
          if (!(err instanceof ApiError && err.code === '401')) {
            setSessionError(err instanceof Error ? err.message : 'Sesi tidak bisa diperiksa.');
          } else {
            setSessionError(null);
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    checkSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // ─── Sesi kedaluwarsa di tengah pemakaian ───────────────────────
  // `/auth/me` hanya dicek saat mount. Tanpa listener ini, aksi admin yang
  // dibalas 401 (token dicabut `users.token_version`, cookie kedaluwarsa)
  // membiarkan `user` lama hidup: `/dashboard` tetap dirender tanpa data,
  // dan pengguna melihat dashboard kosong, bukan form login.
  useEffect(() => {
    if (DEV_AUTO_LOGIN) return;
    setUnauthorizedHandler(() => {
      clearLetterStudioStorage();
      setUser(null);
      setSessionError(null);
      setIsLoading(false);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // ─── Login with email + password ────────────────────────────────
  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    if (DEV_AUTO_LOGIN) {
      setUser(devUser());
      return { ok: true };
    }

    setSessionError(null);
    try {
      const data = await apiPost<AuthLoginResponse>('/auth/login', { email, password });

      if (data.success && data.user) {
        setUser(mapAuthUser(data.user));
        setSessionError(null);
        return { ok: true };
      }

      return { ok: false, error: data.error || 'Gagal masuk' };
    } catch (err) {
      // ApiError membawa pesan server (mis. "Email atau password salah")
      // atau fallback koneksi.
      return { ok: false, error: err instanceof Error ? err.message : 'Tidak bisa terhubung ke server. Periksa koneksi internetmu, lalu coba lagi.' };
    }
  }, []);

  // ─── Logout ─────────────────────────────────────────────────────
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const logout = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (DEV_AUTO_LOGIN) {
      // Dev mode: re-login as dev user (logout = reset state)
      setUser(devUser());
      return { ok: true };
    }

    setLogoutError(null);
    try {
      // POST /auth/logout — server membersihkan cookie sb-access-token.
      await apiPost('/auth/logout');
      return { ok: true };
    } catch (err) {
      // State lokal tetap di-reset (user mengira sudah keluar), tapi kegagalan
      // permukaan tidak boleh disembunyikan: cookie server bisa jadi masih
      // hidup, dan pemanggil perlu memberi tahu pengguna.
      const message = err instanceof Error ? err.message : 'Gagal keluar dari sesi';
      console.error('Error logging out:', err);
      setLogoutError(message);
      return { ok: false, error: message };
    } finally {
      clearLetterStudioStorage();
      setUser(null);
      setSessionError(null);
    }
  }, []);

  // ─── Derived state ──────────────────────────────────────────────
  const state: AuthState = useMemo(() => ({
    user,
    isLoading,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin' || user?.role === 'superadmin',
    isSuperadmin: user?.role === 'superadmin',
  }), [user, isLoading]);

  return {
    ...state,
    sessionError,
    login,
    logout,
    logoutError,
  };
}
