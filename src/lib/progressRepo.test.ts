import { describe, it, expect, vi, beforeEach } from 'vitest';

const fs = vi.hoisted(() => ({
  doc: vi.fn((...args: unknown[]) => ({ path: args.slice(1).join('/') })),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  onSnapshot: vi.fn(),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));
const fb = vi.hoisted(() => ({ getFirebaseAuth: vi.fn((): unknown => null) }));
vi.mock('firebase/firestore', () => fs);
vi.mock('./firebase', () => fb);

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

  it('treats a document without a plain state map (or SDK class instance) as empty progress', async () => {
    class FakeTimestamp {}
    fs.getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ state: 'nope' }) });
    await expect(loadProgress(db, 'u1')).resolves.toEqual(DEFAULT_PERSISTED_STATE);
    fs.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ state: new FakeTimestamp() }),
    });
    await expect(loadProgress(db, 'u1')).resolves.toEqual(DEFAULT_PERSISTED_STATE);
  });

  it('filters malformed quizHistory, customTopics, and customFlashcards items', async () => {
    class FakeTimestamp {}
    const validQuiz = { date: '2026-01-01T00:00:00Z', score: 8, total: 10, mode: 'diagnostic' };
    const validTopicWithDiff = {
      id: 't1',
      title: 'Topic 1',
      category: 'Cat',
      summary: 'Sum',
      tags: ['a'],
      difficulty: 'Staff+',
      createdAt: '2026-01-01',
      domain: 'patterns',
      keyTakeaways: ['k1'],
      architecturalNotes: 'notes',
      extraPoison: new FakeTimestamp(),
    };
    const validTopicBadDiff = {
      ...validTopicWithDiff,
      id: 't2',
      difficulty: 'Bogus',
    };
    const validCard = {
      id: 'fc1',
      category: 'Core Trade-Offs',
      difficulty: 'Advanced',
      front: 'Q',
      back: 'A',
      keyTakeaway: 'K',
      tags: ['tag'],
    };

    fs.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        state: {
          quizHistory: [
            validQuiz,
            null,
            new FakeTimestamp(),
            { date: 123, score: 1, total: 1, mode: 'm' },
            { date: 'd', score: Number.NaN, total: 1, mode: 'm' },
            { date: 'd', score: 1, total: Number.POSITIVE_INFINITY, mode: 'm' },
            { date: 'd', score: 1, total: 1, mode: null },
          ],
          customTopics: [
            validTopicWithDiff,
            validTopicBadDiff,
            null,
            { id: 'bad-domain', title: 'T', category: 'C', summary: 'S', tags: [], createdAt: 'd', domain: 'invalid', keyTakeaways: [], architecturalNotes: '' },
            { id: 'bad-tags', title: 'T', category: 'C', summary: 'S', tags: [1], createdAt: 'd', domain: 'patterns', keyTakeaways: [], architecturalNotes: '' },
            { id: 'missing-title' },
          ],
          customFlashcards: [
            validCard,
            null,
            { ...validCard, id: 'bad-cat', category: 'Unknown' },
            { ...validCard, id: 'bad-diff', difficulty: 'Unknown' },
            { ...validCard, id: 'bad-tags', tags: [42] },
            { id: 'missing-fields' },
          ],
        },
      }),
    });

    const state = await loadProgress(db, 'u1');
    expect(state?.quizHistory).toEqual([validQuiz]);
    expect(state?.customTopics).toEqual([
      {
        id: 't1',
        title: 'Topic 1',
        category: 'Cat',
        summary: 'Sum',
        tags: ['a'],
        difficulty: 'Staff+',
        createdAt: '2026-01-01',
        domain: 'patterns',
        keyTakeaways: ['k1'],
        architecturalNotes: 'notes',
      },
      {
        id: 't2',
        title: 'Topic 1',
        category: 'Cat',
        summary: 'Sum',
        tags: ['a'],
        createdAt: '2026-01-01',
        domain: 'patterns',
        keyTakeaways: ['k1'],
        architecturalNotes: 'notes',
      },
    ]);
    expect(state?.customFlashcards).toEqual([{ ...validCard, isCustom: true }]);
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

  it('passes errors to the error callback and formats permission-denied as FirestoreErrorInfo', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    fs.onSnapshot.mockImplementation((_r: unknown, _n: unknown, err: (e: Error) => void) => {
      err(new Error('Missing or insufficient permissions.'));
      return vi.fn();
    });
    fb.getFirebaseAuth.mockReturnValueOnce({
      currentUser: {
        uid: 'u1',
        email: 'ada@example.com',
        emailVerified: true,
        isAnonymous: false,
        tenantId: null,
        providerData: [{ providerId: 'google.com', email: 'ada@example.com' }],
      },
    });
    subscribeProgress(db, 'u1', vi.fn(), onError);
    const parsed = JSON.parse((onError.mock.calls[0][0] as Error).message) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      error: 'Missing or insufficient permissions.',
      operationType: 'get',
      path: 'users/u1/state/progress',
      authInfo: {
        userId: 'u1',
        email: 'ada@example.com',
        emailVerified: true,
        isAnonymous: false,
        tenantId: null,
        providerInfo: [{ providerId: 'google.com', email: 'ada@example.com' }],
      },
    });
    errSpy.mockRestore();
  });
});

describe('FirestoreErrorInfo wrapping on loadProgress and saveProgress', () => {
  it('wraps permission-denied errors with null auth or null currentUser and preserves non-permission errors', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // 1. Permission-denied code with getFirebaseAuth() -> null
    fb.getFirebaseAuth.mockReturnValueOnce(null);
    fs.getDoc.mockRejectedValueOnce({ code: 'permission-denied', message: 'denied' });
    await expect(loadProgress(db, 'u1')).rejects.toThrow(
      /"operationType":"get","path":"users\/u1\/state\/progress"/
    );

    // 2. Permission-denied Error with auth.currentUser -> null on saveProgress
    fb.getFirebaseAuth.mockReturnValueOnce({ currentUser: null });
    fs.setDoc.mockRejectedValueOnce(
      Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' })
    );
    await expect(saveProgress(db, 'u1', DEFAULT_PERSISTED_STATE)).rejects.toThrow(
      /"operationType":"write".*"userId":null/
    );

    // 3. Non-permission Error and non-Error rejection pass through cleanly
    const netErr = new Error('network offline');
    fs.getDoc.mockRejectedValueOnce(netErr);
    await expect(loadProgress(db, 'u1')).rejects.toBe(netErr);

    fs.setDoc.mockRejectedValueOnce('raw string failure');
    await expect(saveProgress(db, 'u1', DEFAULT_PERSISTED_STATE)).rejects.toThrow('raw string failure');

    errSpy.mockRestore();
  });
});
