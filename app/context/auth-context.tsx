'use client';

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from 'react';
import {
  PublicClientApplication,
  EventType,
  AuthenticationResult,
  RedirectRequest,
} from '@azure/msal-browser';
import { MsalProvider, useMsal, useIsAuthenticated } from '@azure/msal-react';
import {
  msalConfig,
  loginRequest,
  isAzureADConfigured,
  isAllowedDomain,
  ALLOWED_DOMAIN,
  PRIMARY_ADMIN_EMAIL,
} from '@/config/authConfig';

// ── Types ──
interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
}

interface DashboardUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  lastActiveAt: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (email?: string) => Promise<boolean>;
  logout: () => void;
  error: string | null;
  authMode: 'azure' | 'demo';
}

const AuthContext = createContext<AuthContextType | null>(null);

// ── Storage keys ──
const DEMO_USER_KEY = 'smartscan-demo-user';
const USERS_STORAGE_KEY = 'smartscan-users';
const ADMIN_LIST_KEY = 'smartscan-admins';

// ── MSAL Instance (singleton) ──
let msalInstance: PublicClientApplication | null = null;

function getMsalInstance(): PublicClientApplication | null {
  if (typeof window === 'undefined') return null;
  if (!isAzureADConfigured()) return null;

  if (!msalInstance) {
    msalInstance = new PublicClientApplication(msalConfig);
  }
  return msalInstance;
}

// ── Inner provider (has access to MSAL hooks) ──
function AuthProviderInner({ children }: { children: ReactNode }) {
  const useAzureAuth = isAzureADConfigured();
  const { instance, accounts, inProgress } = useMsal();
  const isAzureAuthenticated = useIsAuthenticated();

  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ── Admin check ──
  const checkIsAdmin = useCallback((email: string): boolean => {
    if (email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) return true;
    try {
      const stored = localStorage.getItem(ADMIN_LIST_KEY);
      const admins: string[] = stored ? JSON.parse(stored) : [];
      return admins.includes(email.toLowerCase());
    } catch {
      return false;
    }
  }, []);

  // ── User tracking ──
  const trackUser = useCallback((email: string, name: string) => {
    try {
      const stored = localStorage.getItem(USERS_STORAGE_KEY);
      const users: DashboardUser[] = stored ? JSON.parse(stored) : [];
      const existing = users.find(
        (u) => u.email.toLowerCase() === email.toLowerCase()
      );
      if (existing) {
        existing.lastActiveAt = new Date().toISOString();
        existing.name = name;
      } else {
        users.push({
          id: `user-${Date.now()}`,
          email,
          name,
          isAdmin: email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase(),
          lastActiveAt: new Date().toISOString(),
        });
      }
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Ignore storage errors
    }
  }, []);

  // ── Layer 2: Handle Azure AD redirect response ──
  useEffect(() => {
    if (!useAzureAuth) {
      // Demo mode — restore from sessionStorage
      try {
        const stored = sessionStorage.getItem(DEMO_USER_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          setUser(parsed);
          trackUser(parsed.email, parsed.name);
        }
      } catch {
        // Ignore
      }
      setIsLoading(false);
      return;
    }

    instance
      .handleRedirectPromise()
      .then((response: AuthenticationResult | null) => {
        if (response && response.account) {
          const email = response.account.username;
          const name = response.account.name || email.split('@')[0];

          if (isAllowedDomain(email)) {
            const u: User = {
              id: response.account.localAccountId,
              email,
              name,
            };
            setUser(u);
            trackUser(email, name);
            instance.setActiveAccount(response.account);
          } else {
            setError(
              `Access Restricted: Only ${ALLOWED_DOMAIN} accounts are allowed.`
            );
            instance.logoutRedirect().catch(console.error);
          }
        }
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, [instance, useAzureAuth, trackUser]);

  // ── Layer 3: Watch active Azure account ──
  useEffect(() => {
    if (!useAzureAuth || !isAzureAuthenticated || accounts.length === 0) return;

    const account = accounts[0];
    const email = account.username;
    const name = account.name || email.split('@')[0];

    if (isAllowedDomain(email)) {
      setUser((prev) => {
        if (prev?.email === email) return prev;
        trackUser(email, name);
        return {
          id: account.localAccountId,
          email,
          name,
        };
      });
    } else {
      setError(
        `Access Restricted: Only ${ALLOWED_DOMAIN} accounts are allowed.`
      );
      instance.logoutRedirect().catch(console.error);
    }
  }, [accounts, isAzureAuthenticated, inProgress, instance, useAzureAuth, trackUser]);

  // ── Login ──
  const login = useCallback(
    async (email?: string): Promise<boolean> => {
      setError(null);

      if (useAzureAuth) {
        try {
          await instance.loginRedirect({
            ...loginRequest,
            prompt: 'select_account',
          } as RedirectRequest);
          return true;
        } catch (err: unknown) {
          const e = err as { errorCode?: string };
          if (e.errorCode === 'user_cancelled') {
            setError('Login was cancelled.');
          } else if (e.errorCode === 'interaction_in_progress') {
            setError('A login is already in progress.');
          } else {
            setError('Authentication failed. Please try again.');
          }
          return false;
        }
      }

      // Demo/email fallback
      if (!email) {
        setError('Please enter your email address.');
        return false;
      }

      if (!isAllowedDomain(email)) {
        setError(`Only ${ALLOWED_DOMAIN} accounts are allowed.`);
        return false;
      }

      const name = email.split('@')[0].replace(/[._]/g, ' ');
      const u: User = {
        id: `demo-${Date.now()}`,
        email,
        name: name.charAt(0).toUpperCase() + name.slice(1),
      };

      sessionStorage.setItem(DEMO_USER_KEY, JSON.stringify(u));
      setUser(u);
      trackUser(u.email, u.name);
      return true;
    },
    [instance, useAzureAuth, trackUser]
  );

  // ── Logout ──
  const logout = useCallback(() => {
    if (useAzureAuth && isAzureAuthenticated) {
      instance
        .logoutRedirect({
          postLogoutRedirectUri: window.location.origin + '/login',
        })
        .catch(console.error);
    } else {
      sessionStorage.removeItem(DEMO_USER_KEY);
      setUser(null);
    }
  }, [instance, isAzureAuthenticated, useAzureAuth]);

  const isAdmin = user ? checkIsAdmin(user.email) : false;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAdmin,
        isLoading,
        login,
        logout,
        error,
        authMode: useAzureAuth ? 'azure' : 'demo',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ── Outer provider: wraps with MsalProvider if Azure is configured ──
export function AuthProvider({ children }: { children: ReactNode }) {
  const instance = getMsalInstance();

  if (instance) {
    return (
      <MsalProvider instance={instance}>
        <AuthProviderInner>{children}</AuthProviderInner>
      </MsalProvider>
    );
  }

  // No Azure — render inner provider directly (demo mode)
  // We need a MsalProvider-less version
  return <AuthProviderFallback>{children}</AuthProviderFallback>;
}

// ── Fallback provider for demo mode (no MSAL dependency) ──
function AuthProviderFallback({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Restore from sessionStorage
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(DEMO_USER_KEY);
      if (stored) setUser(JSON.parse(stored));
    } catch {
      // Ignore
    }
    setIsLoading(false);
  }, []);

  const checkIsAdmin = (email: string): boolean => {
    if (email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) return true;
    try {
      const stored = localStorage.getItem(ADMIN_LIST_KEY);
      const admins: string[] = stored ? JSON.parse(stored) : [];
      return admins.includes(email.toLowerCase());
    } catch {
      return false;
    }
  };

  const login = useCallback(async (email?: string): Promise<boolean> => {
    setError(null);
    if (!email) {
      setError('Please enter your email address.');
      return false;
    }
    if (!isAllowedDomain(email)) {
      setError(`Only ${ALLOWED_DOMAIN} accounts are allowed.`);
      return false;
    }

    const name = email.split('@')[0].replace(/[._]/g, ' ');
    const u: User = {
      id: `demo-${Date.now()}`,
      email,
      name: name.charAt(0).toUpperCase() + name.slice(1),
    };
    sessionStorage.setItem(DEMO_USER_KEY, JSON.stringify(u));
    setUser(u);
    return true;
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(DEMO_USER_KEY);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAdmin: user ? checkIsAdmin(user.email) : false,
        isLoading,
        login,
        logout,
        error,
        authMode: 'demo',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ── Hook ──
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
