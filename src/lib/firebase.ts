import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

type EnvLike = Record<string, string | undefined>;

/**
 * Build Firebase web SDK options from `VITE_FIREBASE_*` environment variables.
 * Returns `null` when the required values are missing, in which case the app
 * runs in local-only mode (no sign-in, progress stays in localStorage).
 * Nothing here is hardcoded: configuration is supplied at build time.
 */
export function readFirebaseConfig(env: EnvLike = import.meta.env): FirebaseOptions | null {
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  const appId = env.VITE_FIREBASE_APP_ID;
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
  };
}

/** The Firebase Auth instance, or `null` when Firebase is not configured. */
export function getFirebaseAuth(config: FirebaseOptions | null = readFirebaseConfig()): Auth | null {
  if (!config) return null;
  const app = getApps().length > 0 ? getApp() : initializeApp(config);
  return getAuth(app);
}
