import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const appMocks = vi.hoisted(() => ({
  initializeApp: vi.fn(() => ({ name: 'new-app' })),
  getApp: vi.fn(() => ({ name: 'existing-app' })),
  getApps: vi.fn((): unknown[] => []),
}));
const authMocks = vi.hoisted(() => ({ getAuth: vi.fn((app: unknown) => ({ app })) }));

vi.mock('firebase/app', () => appMocks);
vi.mock('firebase/auth', () => authMocks);

import { getFirebaseAuth, readFirebaseConfig } from './firebase';

const FULL = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'x.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'proj',
  VITE_FIREBASE_APP_ID: 'app',
  VITE_FIREBASE_STORAGE_BUCKET: 'bucket',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
};

// Vite loads .env.local during tests; blank the real values so tests are hermetic.
const REQUIRED_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
];
const OPTIONAL_KEYS = ['VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID'];
beforeEach(() => {
  for (const key of [...REQUIRED_KEYS, ...OPTIONAL_KEYS]) vi.stubEnv(key, '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('readFirebaseConfig', () => {
  it('returns options when all values are present', () => {
    expect(readFirebaseConfig(FULL)).toEqual({
      apiKey: 'key',
      authDomain: 'x.firebaseapp.com',
      projectId: 'proj',
      appId: 'app',
      storageBucket: 'bucket',
      messagingSenderId: '123',
    });
  });

  it('treats optional values as undefined when absent', () => {
    const cfg = readFirebaseConfig({
      ...FULL,
      VITE_FIREBASE_STORAGE_BUCKET: '',
      VITE_FIREBASE_MESSAGING_SENDER_ID: undefined,
    });
    expect(cfg?.storageBucket).toBeUndefined();
    expect(cfg?.messagingSenderId).toBeUndefined();
  });

  it.each(REQUIRED_KEYS)('returns null when %s is missing', (key) => {
    expect(readFirebaseConfig({ ...FULL, [key]: undefined })).toBeNull();
  });

  it('defaults to import.meta.env (stubbed empty here) and so is unconfigured', () => {
    expect(readFirebaseConfig()).toBeNull();
  });
});

describe('getFirebaseAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appMocks.getApps.mockReturnValue([]);
  });

  it('returns null without config (including the default)', () => {
    expect(getFirebaseAuth(null)).toBeNull();
    expect(getFirebaseAuth()).toBeNull();
    expect(appMocks.initializeApp).not.toHaveBeenCalled();
  });

  it('initializes the app once and reuses an existing one', () => {
    const cfg = readFirebaseConfig(FULL)!;
    getFirebaseAuth(cfg);
    expect(appMocks.initializeApp).toHaveBeenCalledWith(cfg);
    expect(authMocks.getAuth).toHaveBeenCalledWith({ name: 'new-app' });

    appMocks.getApps.mockReturnValue([{}]);
    getFirebaseAuth(cfg);
    expect(appMocks.initializeApp).toHaveBeenCalledTimes(1);
    expect(authMocks.getAuth).toHaveBeenLastCalledWith({ name: 'existing-app' });
  });
});
