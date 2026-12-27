import { describe, it, expect, vi, beforeEach } from 'vitest';

const fs = vi.hoisted(() => ({
  doc: vi.fn((...args: unknown[]) => ({ path: args.slice(1).join('/') })),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  onSnapshot: vi.fn(),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));
vi.mock('firebase/firestore', () => fs);

import {
  loadProgress,
  PROGRESS_SCHEMA_VERSION,
  saveProgress,
  subscribeProgress,
} from './progressRepo';
import { DEFAULT_PERSISTED_STATE } from './studyState';

const db = { fake: 'db' } as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('loadProgress', () => {
  it('reads users/{uid}/state/progress and returns null when absent', async () => {
    fs.getDoc.mockResolvedValue({ exists: () => false });
    await expect(loadProgress(db, 'u1')).resolves.toBeNull();
    expect(fs.doc).toHaveBeenCalledWith(db, 'users', 'u1', 'state', 'progress');
  });

  it('sanitizes untrusted cloud data', async () => {
    fs.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ state: { mastery: { a: 'mastered', b: 'bogus' }, bookmarks: ['x', 7] } }),
    });
    const state = await loadProgress(db, 'u1');
    expect(state?.mastery).toEqual({ a: 'mastered' });
    expect(state?.bookmarks).toEqual(['x']);
  });

  it('treats a document without a state map as empty progress', async () => {
    fs.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ state: 'nope' }) });
    await expect(loadProgress(db, 'u1')).resolves.toEqual(DEFAULT_PERSISTED_STATE);
  });
});

describe('saveProgress', () => {
  it('writes the state with schema version and server timestamp, dropping undefined', async () => {
    fs.setDoc.mockResolvedValue(undefined);
    const state = {
      ...DEFAULT_PERSISTED_STATE,
      customTopics: [{ id: 't', difficulty: undefined }] as never,
    };
    await saveProgress(db, 'u1', state);
    expect(fs.setDoc).toHaveBeenCalledWith(
      { path: 'users/u1/state/progress' },
      {
        state: { ...DEFAULT_PERSISTED_STATE, customTopics: [{ id: 't' }] },
        schemaVersion: PROGRESS_SCHEMA_VERSION,
        updatedAt: 'SERVER_TS',
      }
    );
  });
});

describe('subscribeProgress', () => {
  it('forwards confirmed snapshots only and returns the unsubscribe function', () => {
    const unsub = vi.fn();
    let handler!: (snap: unknown) => void;
    fs.onSnapshot.mockImplementation((_ref: unknown, next: (s: unknown) => void) => {
      handler = next;
      return unsub;
    });
    const onState = vi.fn();
    const onError = vi.fn();
    expect(subscribeProgress(db, 'u1', onState, onError)).toBe(unsub);

    handler({ metadata: { hasPendingWrites: true }, exists: () => true, data: () => ({}) });
    handler({ metadata: { hasPendingWrites: false }, exists: () => false });
    expect(onState).not.toHaveBeenCalled();

    handler({
      metadata: { hasPendingWrites: false },
      exists: () => true,
      data: () => ({ state: { bookmarks: ['a'] } }),
    });
    expect(onState).toHaveBeenCalledWith(expect.objectContaining({ bookmarks: ['a'] }));
  });

  it('passes errors to the error callback', () => {
    const onError = vi.fn();
    fs.onSnapshot.mockImplementation((_r: unknown, _n: unknown, err: (e: Error) => void) => {
      err(new Error('denied'));
      return vi.fn();
    });
    subscribeProgress(db, 'u1', vi.fn(), onError);
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });
});
