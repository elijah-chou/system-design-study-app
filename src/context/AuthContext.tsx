import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase';
import { useStudy } from './StudyContext';

export interface AuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface AuthContextType {
  user: AuthUser | null;
  /** True while the initial auth state is being resolved. */
  loading: boolean;
  /** False when Firebase env vars are absent (local-only mode). */
  configured: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  /** Signs out and clears progress stored on this device. Never rejects; failures set `error`. */
  signOut: () => Promise<void>;
}

const LOCAL_ONLY: AuthContextType = {
  user: null,
  loading: false,
  configured: false,
  error: null,
  signIn: async () => {},
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextType>(LOCAL_ONLY);

const POPUP_DISMISSED_CODES = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request']);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resetProgress } = useStudy();
  const auth = useMemo(() => getFirebaseAuth(), []);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(auth !== null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) return undefined;
    return onAuthStateChanged(
      auth,
      (fbUser) => {
        setUser(
          fbUser
            ? {
                uid: fbUser.uid,
                displayName: fbUser.displayName,
                email: fbUser.email,
                photoURL: fbUser.photoURL,
              }
            : null
        );
        setLoading(false);
      },
      () => setLoading(false)
    );
  }, [auth]);

  const signIn = useCallback(async () => {
    if (!auth) return;
    setError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      const code = (e as { code?: string } | null | undefined)?.code ?? '';
      if (!POPUP_DISMISSED_CODES.has(code)) {
        setError('Sign-in failed. Please try again.');
      }
    }
  }, [auth]);

  const signOut = useCallback(async () => {
    if (!auth) return;
    setError(null);
    try {
      await firebaseSignOut(auth);
    } catch {
      // Keep local progress: the user is still signed in.
      setError('Sign-out failed. Your progress was kept.');
      return;
    }
    setUser(null);
    resetProgress();
  }, [auth, resetProgress]);

  const value = useMemo<AuthContextType>(
    () => ({ user, loading, configured: auth !== null, error, signIn, signOut }),
    [user, loading, auth, error, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/** Safe to call without a provider: returns a local-only (signed-out) value. */
export function useAuth(): AuthContextType {
  return useContext(AuthContext);
}
