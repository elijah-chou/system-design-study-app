import { getApp, getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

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

function getFirebaseApp(config: FirebaseOptions) {
  return getApps().length > 0 ? getApp() : initializeApp(config);
}

/** The Firebase Auth instance, or `null` when Firebase is not configured. */
export function getFirebaseAuth(config: FirebaseOptions | null = readFirebaseConfig()): Auth | null {
  return config ? getAuth(getFirebaseApp(config)) : null;
}

/**
 * The Firestore instance (the named database from `VITE_FIREBASE_FIRESTORE_DATABASE_ID`,
 * else the default one), or `null` when Firebase is not configured.
 */
export function getFirebaseDb(
  config: FirebaseOptions | null = readFirebaseConfig(),
  env: EnvLike = import.meta.env
): Firestore | null {
  if (!config) return null;
  const app = getFirebaseApp(config);
  const databaseId = env.VITE_FIREBASE_FIRESTORE_DATABASE_ID;
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}
