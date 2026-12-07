import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import {
  AdminPermission,
  AdminRole,
  hasAdminPermission,
  isTokenExpired,
  mapFirebaseAuthError,
  normalizeAdminRole,
} from '../utils/adminAuth';
import { recordAdminAuditLog } from '../utils/auditLog';

export type AdminAuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'unauthorized'
  | 'disabled'
  | 'expired'
  | 'unconfigured'
  | 'rate_limited'
  | 'authorized';

export interface VerifiedAdminProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  adminVerifiedOnServer: boolean;
  adminRole: AdminRole | null;
  adminProfile: VerifiedAdminProfile | null;
  authStatus: AdminAuthStatus;
  firebaseReady: boolean;
  ownerConfigured: boolean;
  sessionExpiresAt: number | null;
  activeSessionCount: number;
  csrfToken: string | null;
  authError: string | null;
  clearAuthError: () => void;
  can: (permission: AdminPermission) => boolean;
  unlockWithPassword: (password: string) => Promise<boolean>;
  changeOwnerPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; message: string }>;
  revokeAllSessions: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  signInWithGoogle: () => Promise<boolean>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  getAdminHeaders: () => Promise<Record<string, string>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminVerifiedOnServer, setAdminVerifiedOnServer] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [adminProfile, setAdminProfile] = useState<VerifiedAdminProfile | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus>(
    isFirebaseConfigured ? 'loading' : 'unconfigured'
  );
  const [ownerConfigured, setOwnerConfigured] = useState(true);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [activeSessionCount, setActiveSessionCount] = useState<number>(0);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const resetAdminState = useCallback((nextStatus: AdminAuthStatus) => {
    setIsAdmin(false);
    setAdminVerifiedOnServer(false);
    setAdminRole(null);
    setAdminProfile(null);
    setSessionExpiresAt(null);
    setActiveSessionCount(0);
    setCsrfToken(null);
    setAuthStatus(nextStatus);
  }, []);

  const applyAuthorizedAdmin = useCallback(
    (
      adminData: {
        uid?: string;
        email?: string;
        displayName?: string;
        role?: string;
        active?: boolean;
      },
      meta?: { csrfToken?: string; sessionExpiresAt?: number; activeSessionCount?: number }
    ) => {
      const role = normalizeAdminRole(adminData.role) || 'owner';
      const profile: VerifiedAdminProfile = {
        uid: adminData.uid || 'owner',
        email: adminData.email || '',
        displayName: adminData.displayName || 'Anushka (Gulu)',
        role,
        active: adminData.active !== false,
      };
      setIsAdmin(true);
      setAdminVerifiedOnServer(true);
      setAdminRole(role);
      setAdminProfile(profile);
      if (meta?.csrfToken) setCsrfToken(meta.csrfToken);
      if (meta?.sessionExpiresAt) setSessionExpiresAt(meta.sessionExpiresAt);
      if (typeof meta?.activeSessionCount === 'number') {
        setActiveSessionCount(meta.activeSessionCount);
      }
      setAuthStatus('authorized');
      setAuthError(null);
      return profile;
    },
    []
  );

  const checkCookieSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/session', { credentials: 'include' });
      if (!res.ok) return false;
      const data = (await res.json()) as {
        authorized?: boolean;
        csrfToken?: string;
        sessionExpiresAt?: number;
        activeSessionCount?: number;
        admin?: {
          uid?: string;
          email?: string;
          displayName?: string;
          role?: string;
          active?: boolean;
        };
      };
      if (data.authorized && data.admin) {
        applyAuthorizedAdmin(data.admin, {
          csrfToken: data.csrfToken,
          sessionExpiresAt: data.sessionExpiresAt,
          activeSessionCount: data.activeSessionCount,
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [applyAuthorizedAdmin]);

  const verifyAdminWithServer = useCallback(
    async (firebaseUser: User | null, recordLoginAudit = false): Promise<boolean> => {
      if (!isFirebaseConfigured) {
        resetAdminState('unconfigured');
        return false;
      }
      if (!firebaseUser) {
        const hasCookie = await checkCookieSession();
        if (!hasCookie) {
          resetAdminState('unauthenticated');
        }
        return hasCookie;
      }

      try {
        const tokenResult = await firebaseUser.getIdTokenResult();
        const expUnix = Math.floor(new Date(tokenResult.expirationTime).getTime() / 1000);
        if (isTokenExpired(expUnix)) {
          await firebaseUser.getIdToken(true);
        }

        const freshToken = await firebaseUser.getIdToken();
        const res = await fetch('/api/admin/verify-session', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${freshToken}`,
          },
        });

        const data = (await res.json().catch(() => ({}))) as {
          authorized?: boolean;
          code?: string;
          error?: string;
          admin?: {
            uid?: string;
            email?: string;
            displayName?: string;
            role?: string;
            active?: boolean;
          };
        };

        if (res.ok && data.authorized && data.admin) {
          const profile = applyAuthorizedAdmin({
            uid: data.admin.uid || firebaseUser.uid,
            email: data.admin.email || firebaseUser.email || '',
            displayName: data.admin.displayName || firebaseUser.displayName || 'Anushka (Gulu)',
            role: data.admin.role,
            active: data.admin.active,
          });

          if (recordLoginAudit) {
            void recordAdminAuditLog({
              actor: { uid: profile.uid, email: profile.email, role: profile.role },
              action: 'ADMIN_LOGIN',
              targetType: 'admin_session',
              targetId: profile.uid,
              summary: `Administrator ${profile.email} (${profile.role}) signed in to Studio Admin.`,
            });
          }

          return true;
        }

        if (data.code === 'ACCOUNT_DISABLED') {
          resetAdminState('disabled');
          setAuthError(data.error || 'This administrator account has been disabled.');
        } else if (data.code === 'TOKEN_EXPIRED' || res.status === 401) {
          resetAdminState('expired');
          setAuthError(data.error || 'Your administrator session expired. Please sign in again.');
        } else if (data.code === 'FIREBASE_UNCONFIGURED') {
          resetAdminState('unconfigured');
          setAuthError(data.error || 'Firebase Authentication is not configured.');
        } else {
          resetAdminState('unauthorized');
          setAuthError(
            data.error ||
              `Signed in as ${firebaseUser.email || 'user'}, which is not authorized as a studio administrator.`
          );
        }
        return false;
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        if (mapped.expired) resetAdminState('expired');
        else if (mapped.disabled) resetAdminState('disabled');
        else resetAdminState('unauthorized');
        setAuthError(mapped.message);
        return false;
      }
    },
    [resetAdminState, checkCookieSession, applyAuthorizedAdmin]
  );

  // Check server-side ADMIN_SECRET_PASSWORD configuration status on mount
  useEffect(() => {
    fetch('/api/admin/owner-status')
      .then((r) => r.json())
      .then((data: { passwordConfigured?: boolean; ownerConfigured?: boolean }) => {
        if (typeof data.passwordConfigured === 'boolean') {
          setOwnerConfigured(data.passwordConfigured);
        } else if (typeof data.ownerConfigured === 'boolean') {
          setOwnerConfigured(data.ownerConfigured);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setLoading(false);
      resetAdminState('unconfigured');
      return;
    }

    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await verifyAdminWithServer(nextUser, false);
      } else {
        const hasCookie = await checkCookieSession();
        if (!hasCookie) {
          resetAdminState('unauthenticated');
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [verifyAdminWithServer, checkCookieSession, resetAdminState]);

  const unlockWithPassword = useCallback(
    async (password: string): Promise<boolean> => {
      setAuthError(null);

      try {
        const res = await fetch('/api/admin/owner-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ password }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          authorized?: boolean;
          code?: string;
          error?: string;
          csrfToken?: string;
          sessionExpiresAt?: number;
          admin?: {
            uid?: string;
            email?: string;
            displayName?: string;
            role?: string;
            active?: boolean;
          };
        };

        if (res.ok && data.authorized && data.admin) {
          applyAuthorizedAdmin(data.admin, {
            csrfToken: data.csrfToken,
            sessionExpiresAt: data.sessionExpiresAt,
            activeSessionCount: 1,
          });
          return true;
        }

        if (data.code === 'ADMIN_PASSWORD_NOT_CONFIGURED' || data.code === 'OWNER_NOT_CONFIGURED') {
          setOwnerConfigured(false);
          resetAdminState('unconfigured');
        } else if (res.status === 429 || data.code === 'RATE_LIMITED') {
          setAuthStatus('rate_limited');
        } else if (data.code === 'ACCOUNT_DISABLED') {
          resetAdminState('disabled');
        } else {
          setAuthStatus('unauthenticated');
        }
        setAuthError(data.error || 'Incorrect password. Access denied.');
        return false;
      } catch {
        setAuthError('Unable to reach authentication server. Please try again.');
        return false;
      }
    },
    [resetAdminState, applyAuthorizedAdmin]
  );

  const changeOwnerPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; message: string }> => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
        if (auth?.currentUser) {
          const token = await auth.currentUser.getIdToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch('/api/admin/change-password', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          csrfToken?: string;
          message?: string;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          return { ok: false, message: data.error || 'Unable to update studio password.' };
        }
        if (data.csrfToken) {
          setCsrfToken(data.csrfToken);
        }
        return {
          ok: true,
          message: data.message || 'Studio password updated successfully.',
        };
      } catch {
        return { ok: false, message: 'Unable to reach authentication server.' };
      }
    },
    [csrfToken]
  );

  const revokeAllSessions = useCallback(async (): Promise<boolean> => {
    try {
      const headers: Record<string, string> = {};
      if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
      if (auth?.currentUser) {
        const token = await auth.currentUser.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      await fetch('/api/admin/revoke-sessions', {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      if (auth) {
        await signOut(auth);
      }
      setUser(null);
      resetAdminState('unauthenticated');
      return true;
    } catch {
      return false;
    }
  }, [csrfToken, resetAdminState]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      if (!auth || !isFirebaseConfigured) {
        resetAdminState('unconfigured');
        setAuthError('Firebase Authentication is not configured. Administrative access is denied.');
        return false;
      }
      try {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        return await verifyAdminWithServer(result.user, true);
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        if (mapped.disabled) setAuthStatus('disabled');
        else if (mapped.expired) setAuthStatus('expired');
        setAuthError(mapped.message);
        return false;
      }
    },
    [verifyAdminWithServer, resetAdminState]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, message: 'Enter a valid administrator email address first.' };
      }
      if (!auth || !isFirebaseConfigured) {
        return {
          ok: false,
          message: 'Firebase Authentication is not configured. Password reset is unavailable.',
        };
      }
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return {
          ok: true,
          message:
            'If an administrator account exists for that email, a Firebase password reset link has been sent.',
        };
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        return { ok: false, message: mapped.message };
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    if (!auth || !isFirebaseConfigured) {
      resetAdminState('unconfigured');
      setAuthError('Firebase Authentication is not configured. Administrative access is denied.');
      return false;
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return await verifyAdminWithServer(result.user, true);
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      return false;
    }
  }, [verifyAdminWithServer, resetAdminState]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (auth?.currentUser) {
      return await verifyAdminWithServer(auth.currentUser, false);
    }
    const ok = await checkCookieSession();
    if (!ok) resetAdminState('expired');
    return ok;
  }, [verifyAdminWithServer, checkCookieSession, resetAdminState]);

  const logout = useCallback(async () => {
    setAuthError(null);
    if (adminProfile && auth?.currentUser) {
      await recordAdminAuditLog({
        actor: {
          uid: adminProfile.uid,
          email: adminProfile.email,
          role: adminProfile.role,
        },
        action: 'ADMIN_LOGOUT',
        targetType: 'admin_session',
        targetId: adminProfile.uid,
        summary: `Administrator ${adminProfile.email} signed out of Studio Admin.`,
      });
    }
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
        credentials: 'include',
      });
    } catch {
      // ignore network error on logout
    }
    if (auth) {
      await signOut(auth);
    }
    setUser(null);
    resetAdminState('unauthenticated');
  }, [adminProfile, csrfToken, resetAdminState]);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth?.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const getAdminHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
    const token = await getIdToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [csrfToken, getIdToken]);

  const can = useCallback(
    (permission: AdminPermission) => hasAdminPermission(adminRole, permission),
    [adminRole]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        adminVerifiedOnServer,
        adminRole,
        adminProfile,
        authStatus,
        firebaseReady: isFirebaseConfigured,
        ownerConfigured,
        sessionExpiresAt,
        activeSessionCount,
        csrfToken,
        authError,
        clearAuthError,
        can,
        unlockWithPassword,
        changeOwnerPassword,
        revokeAllSessions,
        signInWithEmail,
        sendPasswordReset,
        signInWithGoogle,
        refreshSession,
        logout,
        getIdToken,
        getAdminHeaders,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
