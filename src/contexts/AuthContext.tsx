import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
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
  signInWithGoogle: () => Promise<void>;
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

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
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
        } catch (err) {
          console.error('Failed to load profile:', err);
          setAuthError(formatUserFriendlyDbError(err));
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setAuthError(formatUserFriendlyDbError(err));
      }
      throw err;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setFirebaseUser(null);
    } catch (err) {
      setAuthError(formatUserFriendlyDbError(err));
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

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        authLoading,
        authError,
        signInWithGoogle,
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
