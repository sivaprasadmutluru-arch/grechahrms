import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {api, getApiRefreshToken, LoginResponse, setApiSession, setAuthHandlers} from '../api/client';
import {clearRefreshToken, clearSession, loadRefreshToken, loadSession, saveRefreshToken, saveSession} from '../utils/storage';
import {clearLeaveAttachmentCache} from '../native/LeaveAttachmentFiles';

type AuthValue = {
  booting: boolean;
  token: string | null;
  user: LoginResponse | null;
  profile: any;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  signIn: (usernameOrEmail: string, password: string, remember?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<any>;
};

const AuthContext = createContext<AuthValue | null>(null);

function stripRefreshToken(login: LoginResponse): LoginResponse {
  const {refreshToken: _ignored, ...safe} = login;
  return safe;
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<LoginResponse | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [persistSession, setPersistSession] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const persistRef = useRef(false);
  const profileRef = useRef<any>(null);
  const tokenRef = useRef<string | null>(null);
  const userRef = useRef<LoginResponse | null>(null);

  useEffect(() => {
    persistRef.current = persistSession;
  }, [persistSession]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearLocalSession = useCallback(async (notice: string | null = null) => {
    setApiSession({token: null, refreshToken: null, companyId: null});
    setToken(null);
    setUser(null);
    setProfile(null);
    tokenRef.current = null;
    userRef.current = null;
    profileRef.current = null;
    setPersistSession(false);
    persistRef.current = false;
    setSessionNotice(notice);
    await clearSession();
    await clearRefreshToken();
    await clearLeaveAttachmentCache().catch(() => {});
  }, []);

  useEffect(() => {
    setAuthHandlers({
      onTokenRefreshed: async (refreshed: LoginResponse) => {
        const safeUser = stripRefreshToken(refreshed);
        tokenRef.current = refreshed.token;
        userRef.current = safeUser;
        setToken(refreshed.token);
        setUser(safeUser);
        setSessionNotice(null);
        if (persistRef.current) {
          await saveSession({token: refreshed.token, user: safeUser, profile: profileRef.current});
          if (refreshed.refreshToken) {
            await saveRefreshToken(refreshed.refreshToken);
          }
        }
      },
      onSessionExpired: async (message: string) => {
        await clearLocalSession(message || 'Please sign in to continue.');
      },
    });
    return () => {
      setAuthHandlers({});
    };
  }, [clearLocalSession]);

  useEffect(() => {
    async function restore() {
      try {
        const [session, storedRefreshToken] = await Promise.all([loadSession(), loadRefreshToken()]);
        if (session?.token) {
          setApiSession({
            token: session.token,
            refreshToken: storedRefreshToken,
            companyId: session.user?.companyId,
          });
          tokenRef.current = session.token;
          userRef.current = session.user;
          profileRef.current = session.profile || null;
          setToken(session.token);
          setUser(session.user);
          setProfile(session.profile || null);
          setPersistSession(true);
          persistRef.current = true;
          // Refresh server-derived manager capabilities and roles on app restart.
          // If the access token expired, client.ts silently rotates using storedRefreshToken.
          // If both tokens are rejected (401), onSessionExpired cleanly returns to Login.
          try {
            const freshProfile = await api.me();
            profileRef.current = freshProfile;
            setProfile(freshProfile);
            await saveSession({
              token: tokenRef.current || session.token,
              user: userRef.current || session.user,
              profile: freshProfile,
            });
          } catch (err: any) {
            if (err?.status === 401) {
              await clearLocalSession('Please sign in to continue.');
            }
            // Keep the remembered session available when temporarily offline.
          }
        }
      } finally {
        setBooting(false);
      }
    }
    restore();
  }, [clearLocalSession]);

  const signIn = useCallback(async (usernameOrEmail: string, password: string, remember = true) => {
    const login = await api.login(usernameOrEmail, password);
    const safeUser = stripRefreshToken(login);
    setApiSession({
      token: login.token,
      refreshToken: login.refreshToken || null,
      companyId: login.companyId,
    });
    const employeeProfile = await api.me();
    setToken(login.token);
    setUser(safeUser);
    setProfile(employeeProfile);
    setPersistSession(remember);
    persistRef.current = remember;
    setSessionNotice(null);
    if (remember) {
      await saveSession({token: login.token, user: safeUser, profile: employeeProfile});
      await saveRefreshToken(login.refreshToken || null);
    } else {
      // A visible "Remember me" control must match the actual session behaviour.
      // The user remains signed in only until the app is closed.
      await clearSession();
      await clearRefreshToken();
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const employeeProfile = await api.me();
    setProfile(employeeProfile);
    if (persistSession && token && user) {
      await saveSession({token, user, profile: employeeProfile});
    }
    return employeeProfile;
  }, [persistSession, token, user]);

  const signOut = useCallback(async () => {
    const activeRefreshToken = getApiRefreshToken() || (await loadRefreshToken());
    if (activeRefreshToken) {
      await api.logout(activeRefreshToken).catch(() => {});
    }
    await clearLocalSession(null);
  }, [clearLocalSession]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo(
    () => ({booting, token, user, profile, sessionNotice, clearSessionNotice, signIn, signOut, refreshProfile}),
    [booting, token, user, profile, sessionNotice, clearSessionNotice, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
