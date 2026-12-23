import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Factor, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/services/supabase';
import type { Profile } from '@/types/domain';
import { useTheme } from './ThemeContext';

export type AssuranceLevel = 'aal1' | 'aal2';

export interface MfaEnrollmentResult {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  university?: string;
  major?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  aal: AssuranceLevel;
  mfaFactors: Factor[];
  loading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: SignUpParams) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  enrollMfa: (friendlyName?: string) => Promise<MfaEnrollmentResult>;
  verifyMfa: (factorId: string, code: string) => Promise<void>;
  unenrollMfa: (factorId: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshAal: () => Promise<AssuranceLevel>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { syncThemeFromUserSettings } = useTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [aal, setAal] = useState<AssuranceLevel>('aal1');
  const [mfaFactors, setMfaFactors] = useState<Factor[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadMfaState = useCallback(async (): Promise<AssuranceLevel> => {
    if (!isSupabaseConfigured) {
      setAal('aal1');
      setMfaFactors([]);
      return 'aal1';
    }

    const [aalRes, factorsRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);

    const level: AssuranceLevel = aalRes.data?.currentLevel === 'aal2' ? 'aal2' : 'aal1';
    setAal(level);
    setMfaFactors(factorsRes.data?.totp ?? []);
    return level;
  }, []);

  const loadProfile = useCallback(
    async (userId: string) => {
      if (!isSupabaseConfigured || !userId) {
        setProfile(null);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Lỗi tải hồ sơ người dùng:', error.message);
        return;
      }

      setProfile(data ?? null);
      if (data) {
        void syncThemeFromUserSettings(userId);
      }
    },
    [syncThemeFromUserSettings]
  );

  const hydrateFromSession = useCallback(
    async (nextSession: Session | null) => {
      setSession(nextSession);
      const nextUser = nextSession?.user ?? null;
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setAal('aal1');
        setMfaFactors([]);
        return;
      }

      await Promise.all([loadProfile(nextUser.id), loadMfaState()]);
    },
    [loadMfaState, loadProfile]
  );

  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    void supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        await hydrateFromSession(data.session);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      void hydrateFromSession(nextSession);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateFromSession]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase chưa được cấu hình biến môi trường.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    await hydrateFromSession(data.session);
  }, [hydrateFromSession]);

  const signUp = useCallback(
    async ({ email, password, fullName, university, major }: SignUpParams) => {
      if (!isSupabaseConfigured) {
        throw new Error('Supabase chưa được cấu hình biến môi trường.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            university: university?.trim() || null,
            major: major?.trim() || null,
          },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });
      if (error) throw error;
      if (data.session) {
        await hydrateFromSession(data.session);
      }
      return {
        needsEmailConfirmation: !data.session,
      };
    },
    [hydrateFromSession]
  );

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    await hydrateFromSession(null);
  }, [hydrateFromSession]);

  const resetPassword = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase chưa được cấu hình biến môi trường.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase chưa được cấu hình biến môi trường.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  }, []);

  const enrollMfa = useCallback(
    async (friendlyName = 'ECON STUDY Authenticator'): Promise<MfaEnrollmentResult> => {
      if (!isSupabaseConfigured) {
        throw new Error('Supabase chưa được cấu hình biến môi trường.');
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName,
      });
      if (error || !data) {
        throw error ?? new Error('Không thể khởi tạo xác thực 2 bước TOTP.');
      }
      await loadMfaState();
      return {
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
        uri: data.totp.uri,
      };
    },
    [loadMfaState]
  );

  const verifyMfa = useCallback(
    async (factorId: string, code: string) => {
      if (!isSupabaseConfigured) {
        throw new Error('Supabase chưa được cấu hình biến môi trường.');
      }
      const cleanCode = code.replace(/\s+/g, '');
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code: cleanCode,
      });
      if (error) throw error;
      await loadMfaState();
    },
    [loadMfaState]
  );

  const unenrollMfa = useCallback(
    async (factorId: string) => {
      if (!isSupabaseConfigured) {
        throw new Error('Supabase chưa được cấu hình biến môi trường.');
      }
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      await loadMfaState();
    },
    [loadMfaState]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    await loadProfile(user.id);
  }, [loadProfile, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      aal,
      mfaFactors,
      loading,
      isConfigured: isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      enrollMfa,
      verifyMfa,
      unenrollMfa,
      refreshProfile,
      refreshAal: loadMfaState,
    }),
    [
      session,
      user,
      profile,
      aal,
      mfaFactors,
      loading,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
      enrollMfa,
      verifyMfa,
      unenrollMfa,
      refreshProfile,
      loadMfaState,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.');
  }
  return ctx;
}
