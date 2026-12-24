import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PERSISTED_STATE,
  PersistedState,
  isDefaultState,
  mergeStates,
  sanitizePersistedState,
} from './studyState';

const base = (over: Partial<PersistedState> = {}): PersistedState => ({
  ...DEFAULT_PERSISTED_STATE,
  ...over,
});

describe('mergeStates', () => {
  it('keeps the highest mastery status per item', () => {
    const a = base({ mastery: { x: 'learning', y: 'mastered' } });
    const b = base({ mastery: { x: 'mastered', y: 'unstarted', z: 'learning' } });
    expect(mergeStates(a, b).mastery).toEqual({ x: 'mastered', y: 'mastered', z: 'learning' });
  });

  it('unions bookmarks and installed packs without duplicates', () => {
    const a = base({ bookmarks: ['a', 'b'], installedPacks: ['p1'] });
    const b = base({ bookmarks: ['b', 'c'], installedPacks: ['p1', 'p2'] });
    const m = mergeStates(a, b);
    expect(m.bookmarks).toEqual(['a', 'b', 'c']);
    expect(m.installedPacks).toEqual(['p1', 'p2']);
  });

  it('prefers the longer note', () => {
    const m = mergeStates(base({ notes: { a: 'short' } }), base({ notes: { a: 'a longer note', b: 'x' } }));
    expect(m.notes).toEqual({ a: 'a longer note', b: 'x' });
  });

  it('prefers the most recently reviewed flashcard', () => {
    const a = base({ flashcardScores: { c: { box: 2, lastReviewed: '2026-01-02T00:00:00Z' } } });
    const b = base({ flashcardScores: { c: { box: 4, lastReviewed: '2026-01-01T00:00:00Z' } } });
    expect(mergeStates(a, b).flashcardScores.c.box).toBe(2);
    expect(mergeStates(b, a).flashcardScores.c.box).toBe(2);
  });

  it('unions rubric checks per case', () => {
    const m = mergeStates(
      base({ rubricChecks: { c1: ['a'], c2: [] } }),
      base({ rubricChecks: { c1: ['a', 'b'], c3: ['z'] } })
    );
    expect(m.rubricChecks).toEqual({ c1: ['a', 'b'], c2: [], c3: ['z'] });
  });

  it('dedupes quiz history, sorts newest first and caps at 50', () => {
    const mk = (i: number) => ({
      date: `2026-01-01T00:${String(i % 60).padStart(2, '0')}:${String(Math.floor(i / 60)).padStart(2, '0')}Z`,
      score: 1,
      total: 2,
      mode: 'm',
    });
    const a = base({ quizHistory: Array.from({ length: 40 }, (_, i) => mk(i)) });
    const b = base({ quizHistory: Array.from({ length: 40 }, (_, i) => mk(i + 20)) });
    const m = mergeStates(a, b);
    expect(m.quizHistory).toHaveLength(50);
    expect(new Set(m.quizHistory.map((q) => q.date)).size).toBe(50);
    expect(m.quizHistory[0].date >= m.quizHistory[49].date).toBe(true);
  });

  it('unions custom topics and flashcards by id', () => {
    const topic = (id: string) => ({
      id, title: id, category: 'c', summary: 's', tags: [], createdAt: '2026-01-01',
      domain: 'patterns' as const, keyTakeaways: [], architecturalNotes: '',
    });
    const card = (id: string) => ({
      id, category: 'Core Trade-Offs' as const, difficulty: 'Fundamental' as const,
      front: 'f', back: 'b', keyTakeaway: 'k', tags: [],
    });
    const m = mergeStates(
      base({ customTopics: [topic('t1')], customFlashcards: [card('f1')] }),
      base({ customTopics: [topic('t1'), topic('t2')], customFlashcards: [card('f2')] })
    );
    expect(m.customTopics.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(m.customFlashcards.map((c) => c.id)).toEqual(['f1', 'f2']);
  });

  it('is idempotent and treats defaults as identity', () => {
    const a = base({ mastery: { x: 'learning' }, bookmarks: ['a'], notes: { x: 'n' } });
    expect(mergeStates(a, a)).toEqual(a);
    expect(mergeStates(a, DEFAULT_PERSISTED_STATE)).toEqual(a);
    expect(mergeStates(DEFAULT_PERSISTED_STATE, a)).toEqual(a);
  });

  it('does not mutate its inputs', () => {
    const a = base({ mastery: { x: 'learning' }, rubricChecks: { c: ['a'] } });
    const b = base({ mastery: { x: 'mastered' }, rubricChecks: { c: ['b'] } });
    const snapA = JSON.stringify(a);
    const snapB = JSON.stringify(b);
    mergeStates(a, b);
    expect(JSON.stringify(a)).toBe(snapA);
    expect(JSON.stringify(b)).toBe(snapB);
  });
});

describe('isDefaultState', () => {
  it('is true for defaults and false once there is progress', () => {
    expect(isDefaultState(DEFAULT_PERSISTED_STATE)).toBe(true);
    expect(isDefaultState(base({ rubricChecks: { c: [] } }))).toBe(true);
    expect(isDefaultState(base({ bookmarks: ['a'] }))).toBe(false);
    expect(isDefaultState(base({ mastery: { a: 'learning' } }))).toBe(false);
  });
});

describe('sanitizePersistedState', () => {
  it('drops invalid values and falls back for the sync date', () => {
    const s = sanitizePersistedState(
      { mastery: { a: 'bogus', b: 'mastered' }, bookmarks: ['x', 'x', 1], lastContentSync: 5 },
      '2030-01-01'
    );
    expect(s.mastery).toEqual({ b: 'mastered' });
    expect(s.bookmarks).toEqual(['x']);
    expect(s.lastContentSync).toBe('2030-01-01');
  });
});
