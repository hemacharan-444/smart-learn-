import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth, formatUserFriendlyDbError, googleProvider } from '../lib/firebase';
import { ensureUserProfile, updateUserProfile } from '../lib/db';
import type { AcademicLevel, UserProfile } from '../lib/types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  authErrorCode: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (updates: {
    displayName: string;
    academicLevel: AcademicLevel;
    studyGoalMinutesPerDay: number;
    targetRetentionPercent: number;
    examDate?: string;
    bio?: string;
    photoURL?: string;
  }) => Promise<void>;
  clearAuthError: () => void;
}

function getFriendlyAuthError(err: unknown): { code: string; message: string } {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'The Google sign-in window was closed before finishing. Please try again.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Another sign-in popup was already opening. Please click Continue with Google once.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Your browser blocked the Google sign-in popup. Allow popups for this site or use the redirect sign-in option below.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `This domain (${host || 'current domain'}) is not yet listed under Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings → Authorized domains, then retry.`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Google sign-in is not enabled for this Firebase project yet. Enable the Google provider in Firebase Console → Authentication → Sign-in method.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error during Google sign-in. Check your connection and try again.',
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Browser storage or third-party cookies are blocked in this view. Try opening Smart Learn in a new browser tab.',
      };
    case 'auth/internal-error':
      return {
        code,
        message:
          'Google sign-in encountered a temporary browser error. Try the redirect sign-in option below or open the app in a new tab.',
      };
    default:
      return {
        code,
        message: formatUserFriendlyDbError(err),
      };
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  useEffect(() => {
    // Handle redirect sign-in result if user used redirect fallback
    void getRedirectResult(auth).catch((err) => {
      const info = getFriendlyAuthError(err);
      if (info.code && info.code !== 'auth/null-user') {
        console.error('Redirect sign-in error:', info.code, err);
        setAuthErrorCode(info.code);
        setAuthError(info.message);
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const loaded = await ensureUserProfile({
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Student',
            email: user.email || '',
            photoURL: user.photoURL || undefined,
          });
          setProfile(loaded);
          setAuthError(null);
          setAuthErrorCode(null);
        } catch (err) {
          console.error('Failed to load profile:', err);
          setAuthError(formatUserFriendlyDbError(err));
          setAuthErrorCode('profile-load-failed');
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const info = getFriendlyAuthError(err);
      console.error('Google popup sign-in error:', info.code, err);
      setAuthErrorCode(info.code);
      setAuthError(info.message);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  }, [authLoading]);

  const signInWithGoogleRedirect = useCallback(async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const info = getFriendlyAuthError(err);
      console.error('Google redirect sign-in error:', info.code, err);
      setAuthErrorCode(info.code);
      setAuthError(info.message);
      setAuthLoading(false);
      throw err;
    }
  }, [authLoading]);

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setFirebaseUser(null);
      setAuthError(null);
      setAuthErrorCode(null);
    } catch (err) {
      const info = getFriendlyAuthError(err);
      setAuthErrorCode(info.code);
      setAuthError(info.message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const saveProfile = useCallback(
    async (updates: {
      displayName: string;
      academicLevel: AcademicLevel;
      studyGoalMinutesPerDay: number;
      targetRetentionPercent: number;
      examDate?: string;
      bio?: string;
      photoURL?: string;
    }) => {
      if (!firebaseUser) return;
      await updateUserProfile(firebaseUser.uid, updates);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    [firebaseUser]
  );

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        authLoading,
        authError,
        authErrorCode,
        signInWithGoogle,
        signInWithGoogleRedirect,
        signOut,
        saveProfile,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
