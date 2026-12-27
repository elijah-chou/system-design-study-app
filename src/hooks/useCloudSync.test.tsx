import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { SAVE_DEBOUNCE_MS, useCloudSync } from './useCloudSync';
import { StudyProvider, useStudy } from '../context/StudyContext';
import { DEFAULT_PERSISTED_STATE, type PersistedState } from '../lib/studyState';

const repo = vi.hoisted(() => ({
  loadProgress: vi.fn(),
  saveProgress: vi.fn(),
  subscribeProgress: vi.fn(),
}));
const fb = vi.hoisted(() => ({ getFirebaseDb: vi.fn() }));
const authState = vi.hoisted(() => ({ user: null as { uid: string } | null }));

vi.mock('../lib/progressRepo', () => repo);
vi.mock('../lib/firebase', () => fb);
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: authState.user }) }));

const withBookmarks = (...bookmarks: string[]): PersistedState => ({
  ...DEFAULT_PERSISTED_STATE,
  bookmarks,
});

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <StudyProvider>{children}</StudyProvider>
);

const useBoth = () => ({ sync: useCloudSync(), study: useStudy() });

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
const advance = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

let remoteCb: (s: PersistedState) => void;
let remoteErr: (e: Error) => void;
const unsubscribe = vi.fn();

const mount = async (uid: string | null) => {
  authState.user = uid ? { uid } : null;
  const hook = renderHook(useBoth, { wrapper });
  await settle();
  return hook;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  authState.user = null;
  fb.getFirebaseDb.mockReturnValue({ fake: 'db' });
  repo.loadProgress.mockResolvedValue(null);
  repo.saveProgress.mockResolvedValue(undefined);
  repo.subscribeProgress.mockImplementation(
    (_db: unknown, _uid: string, onState: typeof remoteCb, onError: typeof remoteErr) => {
      remoteCb = onState;
      remoteErr = onError;
      return unsubscribe;
    }
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useCloudSync: inactive states', () => {
  it('does nothing when Firebase is not configured', async () => {
    fb.getFirebaseDb.mockReturnValue(null);
    const { result } = await mount('u1');
    expect(result.current.sync.status).toBe('idle');
    expect(repo.loadProgress).not.toHaveBeenCalled();
  });

  it('does nothing when signed out', async () => {
    const { result } = await mount(null);
    expect(result.current.sync.status).toBe('idle');
    expect(repo.loadProgress).not.toHaveBeenCalled();
  });

  it('resolveMerge is a no-op without a pending merge', async () => {
    const { result } = await mount('u1');
    await act(async () => {
      await result.current.sync.resolveMerge('merge');
    });
    expect(repo.saveProgress).not.toHaveBeenCalled();
  });
});

describe('useCloudSync: initial load', () => {
  it('starts syncing with no cloud doc and nothing local: nothing uploaded', async () => {
    const { result } = await mount('u1');
    expect(result.current.sync.status).toBe('synced');
    expect(repo.saveProgress).not.toHaveBeenCalled();
    expect(repo.subscribeProgress).toHaveBeenCalled();
  });

  it('uploads existing local progress when the account has none', async () => {
    authState.user = null;
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    expect(repo.saveProgress).toHaveBeenCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: ['local'] })
    );
    expect(hook.result.current.sync.status).toBe('synced');
  });

  it('adopts the account progress when this device is empty', async () => {
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    const { result } = await mount('u1');
    expect(result.current.study.bookmarks).toEqual(['cloud']);
    expect(result.current.sync.pending).toBeNull();
    expect(result.current.sync.status).toBe('synced');
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).not.toHaveBeenCalled();
  });

  it('does not prompt when local and cloud are identical', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('same'));
    repo.loadProgress.mockResolvedValue(withBookmarks('same'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    expect(hook.result.current.sync.pending).toBeNull();
    expect(hook.result.current.sync.status).toBe('synced');
    expect(repo.saveProgress).not.toHaveBeenCalled();
  });

  it('asks the user when local and cloud differ, and merges on request', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    expect(hook.result.current.sync.pending).toMatchObject({
      local: { bookmarks: ['local'] },
      cloud: { bookmarks: ['cloud'] },
    });
    expect(hook.result.current.sync.status).toBe('idle');
    expect(repo.saveProgress).not.toHaveBeenCalled();

    await act(async () => {
      await hook.result.current.sync.resolveMerge('merge');
    });
    expect(repo.saveProgress).toHaveBeenCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: ['local', 'cloud'] })
    );
    expect(hook.result.current.study.bookmarks).toEqual(['local', 'cloud']);
    expect(hook.result.current.sync.pending).toBeNull();
    expect(hook.result.current.sync.status).toBe('synced');
  });

  it('replaces this device with the account progress when asked', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    await act(async () => {
      await hook.result.current.sync.resolveMerge('cloud');
    });
    expect(hook.result.current.study.bookmarks).toEqual(['cloud']);
    expect(repo.saveProgress).not.toHaveBeenCalled();
    expect(hook.result.current.sync.status).toBe('synced');
  });

  it('reports an error and never writes if the initial load fails', async () => {
    repo.loadProgress.mockRejectedValue(new Error('offline'));
    const { result } = await mount('u1');
    expect(result.current.sync.status).toBe('error');
    act(() => result.current.study.toggleBookmark('x'));
    await advance(SAVE_DEBOUNCE_MS * 2);
    expect(repo.saveProgress).not.toHaveBeenCalled();
    expect(repo.subscribeProgress).not.toHaveBeenCalled();
  });

  it('keeps the prompt open and reports an error if the merge upload fails', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    repo.saveProgress.mockRejectedValueOnce(new Error('denied'));
    await act(async () => {
      await hook.result.current.sync.resolveMerge('merge');
    });
    expect(hook.result.current.sync.status).toBe('error');
    expect(hook.result.current.sync.pending).not.toBeNull();
    expect(hook.result.current.study.bookmarks).toEqual(['local']);
  });
});

describe('useCloudSync: sign-out races', () => {
  it('ignores a load that finishes after sign-out', async () => {
    const d = deferred<PersistedState | null>();
    repo.loadProgress.mockReturnValue(d.promise);
    const hook = await mount('u1');
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d.resolve(withBookmarks('cloud'));
    });
    await settle();
    expect(hook.result.current.study.bookmarks).toEqual([]);
    expect(repo.subscribeProgress).not.toHaveBeenCalled();
  });

  it('ignores an upload that finishes after sign-out', async () => {
    const d = deferred<void>();
    repo.saveProgress.mockReturnValue(d.promise);
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d.resolve();
    });
    await settle();
    expect(repo.subscribeProgress).not.toHaveBeenCalled();
    expect(hook.result.current.sync.status).toBe('idle');
  });

  it('does not apply a merge that finishes after sign-out', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    const d = deferred<void>();
    repo.saveProgress.mockReturnValue(d.promise);
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sync.resolveMerge('merge');
    });
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d.resolve();
      await done;
    });
    expect(hook.result.current.study.bookmarks).toEqual(['local']);
    expect(hook.result.current.sync.pending).toBeNull();
  });

  it('ignores a load rejection that settles after sign-out', async () => {
    const d = deferred<PersistedState | null>();
    repo.loadProgress.mockReturnValue(d.promise);
    const hook = await mount('u1');
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d.reject(new Error('revoked'));
    });
    await settle();
    expect(hook.result.current.sync.status).toBe('idle');
  });

  it('ignores a merge rejection that settles after sign-out', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    const d = deferred<void>();
    repo.saveProgress.mockReturnValue(d.promise);
    let done!: Promise<void>;
    act(() => {
      done = hook.result.current.sync.resolveMerge('merge');
    });
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d.reject(new Error('revoked'));
      await done;
    });
    expect(hook.result.current.sync.status).toBe('idle');
  });

  it('ignores an in-flight autosave resolution or rejection after sign-out', async () => {
    const d1 = deferred<void>();
    const hook = await mount('u1');
    repo.saveProgress.mockReturnValueOnce(d1.promise);
    act(() => hook.result.current.study.toggleBookmark('a'));
    await advance(SAVE_DEBOUNCE_MS);
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d1.resolve();
    });
    await settle();
    expect(hook.result.current.sync.status).toBe('idle');

    // Now test rejection after sign-out
    const d2 = deferred<void>();
    repo.loadProgress.mockResolvedValue(withBookmarks('a'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    repo.saveProgress.mockReturnValueOnce(d2.promise);
    act(() => hook.result.current.study.toggleBookmark('b'));
    await advance(SAVE_DEBOUNCE_MS);
    authState.user = null;
    hook.rerender();
    await act(async () => {
      d2.reject(new Error('revoked'));
    });
    await settle();
    expect(hook.result.current.sync.status).toBe('idle');
  });
});

describe('useCloudSync: autosave', () => {
  it('debounces local edits into a single upload', async () => {
    const { result } = await mount('u1');
    act(() => result.current.study.toggleBookmark('a'));
    expect(result.current.sync.status).toBe('syncing');
    await advance(SAVE_DEBOUNCE_MS - 1);
    act(() => result.current.study.toggleBookmark('b'));
    await advance(SAVE_DEBOUNCE_MS - 1);
    expect(repo.saveProgress).not.toHaveBeenCalled();
    await advance(1);
    expect(repo.saveProgress).toHaveBeenCalledTimes(1);
    expect(repo.saveProgress).toHaveBeenCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: ['a', 'b'] })
    );
    expect(result.current.sync.status).toBe('synced');
  });

  it('propagates deletions (unlike a merge) and an empty reset', async () => {
    repo.loadProgress.mockResolvedValue(withBookmarks('a'));
    const { result } = await mount('u1');
    act(() => result.current.study.toggleBookmark('a'));
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenLastCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: [] })
    );
  });

  it('reports an error when saving fails and retries on the next edit', async () => {
    const { result } = await mount('u1');
    repo.saveProgress.mockRejectedValueOnce(new Error('denied'));
    act(() => result.current.study.toggleBookmark('a'));
    await advance(SAVE_DEBOUNCE_MS);
    expect(result.current.sync.status).toBe('error');
    act(() => result.current.study.toggleBookmark('b'));
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenCalledTimes(2);
    expect(result.current.sync.status).toBe('synced');
  });

  it('cancels a pending upload on unmount', async () => {
    const hook = await mount('u1');
    act(() => hook.result.current.study.toggleBookmark('a'));
    hook.unmount();
    await advance(SAVE_DEBOUNCE_MS * 2);
    expect(repo.saveProgress).not.toHaveBeenCalled();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('returns status to synced without saving when an edit is undone within the debounce window', async () => {
    const { result } = await mount('u1');
    act(() => result.current.study.toggleBookmark('a'));
    expect(result.current.sync.status).toBe('syncing');
    await advance(SAVE_DEBOUNCE_MS - 100);
    act(() => result.current.study.toggleBookmark('a'));
    expect(result.current.sync.status).toBe('synced');
    await advance(SAVE_DEBOUNCE_MS * 2);
    expect(repo.saveProgress).not.toHaveBeenCalled();
  });

  it('uploads the reverted state and ignores the stale echo when an edit is undone while save is in flight', async () => {
    const firstSave = deferred<void>();
    const { result } = await mount('u1');
    repo.saveProgress.mockReturnValueOnce(firstSave.promise);

    // 1. Add 'a' and let debounce fire so saveProgress(['a']) is in flight.
    act(() => result.current.study.toggleBookmark('a'));
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenCalledTimes(1);

    // 2. While saveProgress(['a']) is still in flight, undo 'a' back to [].
    act(() => result.current.study.toggleBookmark('a'));
    expect(result.current.study.bookmarks).toEqual([]);
    expect(result.current.sync.status).toBe('syncing');

    // 3. First save resolves and Firestore echoes ['a'] via onSnapshot — must NOT resurrect 'a'!
    repo.saveProgress.mockResolvedValueOnce(undefined);
    await act(async () => {
      firstSave.resolve();
    });
    await settle();
    expect(result.current.sync.status).toBe('syncing');
    act(() => remoteCb(withBookmarks('a')));
    expect(result.current.study.bookmarks).toEqual([]);

    // 4. Follow-up debounce finishes and uploads [].
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenCalledTimes(2);
    expect(repo.saveProgress).toHaveBeenLastCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: [] })
    );
    expect(result.current.sync.status).toBe('synced');
  });

  it('keeps syncing when a superseded in-flight save rejects while a newer edit is pending', async () => {
    const firstSave = deferred<void>();
    const { result } = await mount('u1');
    repo.saveProgress.mockReturnValueOnce(firstSave.promise);

    act(() => result.current.study.toggleBookmark('a'));
    await advance(SAVE_DEBOUNCE_MS);
    // Newer edit arrives while first save is still in flight (same session, cancelled = true).
    act(() => result.current.study.toggleBookmark('b'));
    repo.saveProgress.mockResolvedValueOnce(undefined);
    await act(async () => {
      firstSave.reject(new Error('transient'));
    });
    await settle();
    expect(result.current.sync.status).toBe('syncing');

    await advance(SAVE_DEBOUNCE_MS);
    expect(result.current.sync.status).toBe('synced');
  });

  it('recovers via retry() after an initial load failure or post-ready save/listener failure', async () => {
    // 1. Initial load fails -> retry() re-runs initial load and reaches synced.
    repo.loadProgress.mockRejectedValueOnce(new Error('offline'));
    const { result } = await mount('u1');
    expect(result.current.sync.status).toBe('error');
    repo.loadProgress.mockResolvedValueOnce(withBookmarks('cloud'));
    act(() => result.current.sync.retry());
    await settle();
    expect(result.current.study.bookmarks).toEqual(['cloud']);
    expect(result.current.sync.status).toBe('synced');

    // 2. Post-ready autosave fails -> retry() re-uploads unsaved local edit and re-subscribes.
    repo.saveProgress.mockRejectedValueOnce(new Error('network'));
    act(() => result.current.study.toggleBookmark('local'));
    await advance(SAVE_DEBOUNCE_MS);
    expect(result.current.sync.status).toBe('error');

    act(() => result.current.sync.retry());
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenLastCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: ['cloud', 'local'] })
    );
    expect(result.current.sync.status).toBe('synced');

    // 3. Listener errors with no unsaved edits -> retry() re-subscribes and restores synced.
    act(() => remoteErr(new Error('disconnected')));
    expect(result.current.sync.status).toBe('error');
    act(() => result.current.sync.retry());
    await settle();
    expect(result.current.sync.status).toBe('synced');
  });

  it('preserves local edits made while the merge prompt was open', async () => {
    const hook = renderHook(useBoth, { wrapper });
    act(() => hook.result.current.study.toggleBookmark('local-1'));
    repo.loadProgress.mockResolvedValue(withBookmarks('cloud-1'));
    authState.user = { uid: 'u1' };
    hook.rerender();
    await settle();
    expect(hook.result.current.sync.pending).not.toBeNull();

    // Edit occurs before resolveMerge('merge') is invoked
    act(() => hook.result.current.study.toggleBookmark('local-2'));
    await act(async () => {
      await hook.result.current.sync.resolveMerge('merge');
    });
    expect(hook.result.current.study.bookmarks).toEqual(['local-1', 'local-2', 'cloud-1']);
  });
});

describe('useCloudSync: remote changes', () => {
  it('ignores snapshots identical to what was last synced', async () => {
    const { result } = await mount('u1');
    act(() => remoteCb(DEFAULT_PERSISTED_STATE));
    expect(result.current.study.bookmarks).toEqual([]);
  });

  it('adopts remote changes wholesale when there are no unsaved local edits', async () => {
    repo.loadProgress.mockResolvedValue(withBookmarks('a', 'b'));
    const { result } = await mount('u1');
    // Another device removed 'b': a union merge would wrongly resurrect it.
    act(() => remoteCb(withBookmarks('a')));
    expect(result.current.study.bookmarks).toEqual(['a']);
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).not.toHaveBeenCalled();
    expect(result.current.sync.status).toBe('synced');
  });

  it('merges remote changes with unsaved local edits without flashing synced before upload', async () => {
    const { result } = await mount('u1');
    act(() => result.current.study.toggleBookmark('local'));
    act(() => remoteCb(withBookmarks('remote')));
    expect(result.current.study.bookmarks).toEqual(['local', 'remote']);
    expect(result.current.sync.status).toBe('syncing');
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).toHaveBeenLastCalledWith(
      expect.anything(),
      'u1',
      expect.objectContaining({ bookmarks: ['local', 'remote'] })
    );
    expect(result.current.sync.status).toBe('synced');
  });

  it('records a remote snapshot that already equals the local edits without a redundant save', async () => {
    const { result } = await mount('u1');
    act(() => result.current.study.toggleBookmark('x'));
    act(() => remoteCb(withBookmarks('x')));
    expect(result.current.study.bookmarks).toEqual(['x']);
    expect(result.current.sync.status).toBe('synced');
    await advance(SAVE_DEBOUNCE_MS);
    expect(repo.saveProgress).not.toHaveBeenCalled();
  });

  it('reports listener errors', async () => {
    const { result } = await mount('u1');
    act(() => remoteErr(new Error('permission-denied')));
    expect(result.current.sync.status).toBe('error');
  });
});
