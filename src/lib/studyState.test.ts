import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PERSISTED_STATE,
  MAX_FLASHCARD_SCORES,
  MAX_MAP_ENTRIES,
  MAX_RUBRIC_CASES,
  PersistedState,
  isDefaultState,
  mergeStates,
  sanitizeContentPack,
  sanitizePersistedState,
  stableStringify,
} from './studyState';
import type { ContentPack } from '../types';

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
    const m = mergeStates(
      base({ notes: { a: 'short' } }),
      base({ notes: { a: 'a longer note', b: 'x' } })
    );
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

  it('dedupes quiz history, keeps the newest 50, sorted newest first', () => {
    const mk = (i: number) => ({
      date: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      score: 1,
      total: 2,
      mode: 'm',
    });
    const a = base({ quizHistory: Array.from({ length: 40 }, (_, i) => mk(i)) });
    const b = base({ quizHistory: Array.from({ length: 40 }, (_, i) => mk(i + 20)) });
    const expected = Array.from({ length: 50 }, (_, i) => mk(59 - i).date);
    expect(mergeStates(a, b).quizHistory.map((q) => q.date)).toEqual(expected);
    expect(mergeStates(b, a).quizHistory.map((q) => q.date)).toEqual(expected);
  });

  it('compares dates chronologically across formats', () => {
    const a = base({ flashcardScores: { c: { box: 1, lastReviewed: '2026-01-01T10:00:00+00:00' } } });
    const b = base({ flashcardScores: { c: { box: 3, lastReviewed: '2026-01-01T10:00:00.500Z' } } });
    expect(mergeStates(a, b).flashcardScores.c.box).toBe(3);
    expect(mergeStates(b, a).flashcardScores.c.box).toBe(3);
  });

  it('resolves ties deterministically in both orders', () => {
    const t = '2026-01-01T00:00:00Z';
    const a = base({
      notes: { n: 'aaa' },
      flashcardScores: { c: { box: 2, lastReviewed: t } },
    });
    const b = base({
      notes: { n: 'bbb' },
      flashcardScores: { c: { box: 4, lastReviewed: t } },
    });
    expect(mergeStates(a, b).notes).toEqual(mergeStates(b, a).notes);
    expect(mergeStates(a, b).flashcardScores).toEqual(mergeStates(b, a).flashcardScores);
    expect(mergeStates(a, b).flashcardScores.c.box).toBe(4);
  });

  it('takes the later lastContentSync', () => {
    const m = mergeStates(base({ lastContentSync: '2026-02-01' }), base({ lastContentSync: '2026-03-01' }));
    expect(m.lastContentSync).toBe('2026-03-01');
  });

  it('is commutative up to list ordering', () => {
    const a = base({
      mastery: { x: 'learning' },
      bookmarks: ['a', 'b'],
      rubricChecks: { c: ['r1'] },
      installedPacks: ['p1'],
    });
    const b = base({
      mastery: { x: 'mastered', y: 'learning' },
      bookmarks: ['c', 'a'],
      rubricChecks: { c: ['r2'] },
      installedPacks: ['p2'],
    });
    const norm = (s: PersistedState) => ({
      ...s,
      bookmarks: [...s.bookmarks].sort(),
      installedPacks: [...s.installedPacks].sort(),
      rubricChecks: Object.fromEntries(
        Object.entries(s.rubricChecks).map(([k, v]) => [k, [...v].sort()])
      ),
    });
    expect(norm(mergeStates(a, b))).toEqual(norm(mergeStates(b, a)));
  });

  it('adds flashcard reviews that exist on only one side', () => {
    const review = { box: 3, lastReviewed: '2026-01-01T00:00:00Z' };
    const a = base({ flashcardScores: { only: review } });
    expect(mergeStates(base(), a).flashcardScores).toEqual({ only: review });
    expect(mergeStates(a, base()).flashcardScores).toEqual({ only: review });
  });

  it('falls back to string order for unparseable dates', () => {
    const mk = (d: string, box: number) =>
      base({ flashcardScores: { c: { box, lastReviewed: d } } });
    expect(mergeStates(mk('zzz', 1), mk('aaa', 2)).flashcardScores.c.box).toBe(1);
    expect(mergeStates(mk('aaa', 2), mk('zzz', 1)).flashcardScores.c.box).toBe(1);
    expect(mergeStates(mk('same', 1), mk('same', 1)).flashcardScores.c.box).toBe(1);
  });

  it('does not let unstarted override learning', () => {
    const m = mergeStates(base({ mastery: { x: 'unstarted' } }), base({ mastery: { x: 'learning' } }));
    expect(m.mastery.x).toBe('learning');
  });

  it('unions custom topics and flashcards by id', () => {
    const topic = (id: string) => ({
      id,
      title: id,
      category: 'c',
      summary: 's',
      tags: [],
      createdAt: '2026-01-01',
      domain: 'patterns' as const,
      keyTakeaways: [],
      architecturalNotes: '',
    });
    const card = (id: string) => ({
      id,
      category: 'Core Trade-Offs' as const,
      difficulty: 'Fundamental' as const,
      front: 'f',
      back: 'b',
      keyTakeaway: 'k',
      tags: [],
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
  it('clamps and rounds flashcard boxes and drops invalid reviews', () => {
    const s = sanitizePersistedState(
      {
        flashcardScores: {
          hi: { box: 99, lastReviewed: '2026-01-01' },
          lo: { box: -3, lastReviewed: 7 },
          bad: { box: Number.NaN },
          notRecord: 'x',
        },
      },
      '2030-01-01'
    );
    expect(Object.keys(s.flashcardScores).sort()).toEqual(['hi', 'lo']);
    expect(s.flashcardScores.hi.box).toBe(5);
    expect(s.flashcardScores.lo.box).toBe(1);
    expect(typeof s.flashcardScores.lo.lastReviewed).toBe('string');
  });

  it('filters and dedupes rubric checks and non-string notes', () => {
    const s = sanitizePersistedState(
      { rubricChecks: { c: ['a', 'a', 2], d: 'nope' }, notes: { a: 'ok', b: 3 } },
      '2030-01-01'
    );
    expect(s.rubricChecks).toEqual({ c: ['a'] });
    expect(s.notes).toEqual({ a: 'ok' });
  });

  it('ignores non-array collection fields', () => {
    const s = sanitizePersistedState(
      { bookmarks: null, quizHistory: {}, customTopics: 'x', installedPacks: 5 },
      '2030-01-01'
    );
    expect(s.bookmarks).toEqual([]);
    expect(s.quizHistory).toEqual([]);
    expect(s.customTopics).toEqual([]);
    expect(s.installedPacks).toEqual([]);
  });

  it('drops invalid values and falls back for empty or oversized sync dates', () => {
    const s = sanitizePersistedState(
      {
        mastery: { a: 'bogus', b: 'mastered' },
        bookmarks: ['x', 'x', '', 'y'.repeat(201), 1],
        installedPacks: ['p1', '', 'z'.repeat(201)],
        lastContentSync: '',
      },
      '2030-01-01'
    );
    expect(s.mastery).toEqual({ b: 'mastered' });
    expect(s.bookmarks).toEqual(['x']);
    expect(s.installedPacks).toEqual(['p1']);
    expect(s.lastContentSync).toBe('2030-01-01');
  });

  it('caps mastery, notes, flashcardScores, rubricChecks, and validates nested items to Firestore limits', () => {
    const mastery = Object.fromEntries(
      Array.from({ length: MAX_MAP_ENTRIES + 5 }, (_, i) => [`m${i}`, 'learning'])
    );
    const notes = Object.fromEntries(
      Array.from({ length: MAX_MAP_ENTRIES + 5 }, (_, i) => [`n${i}`, 'note'])
    );
    const flashcardScores = Object.fromEntries(
      Array.from({ length: MAX_FLASHCARD_SCORES + 5 }, (_, i) => [
        `fc${i}`,
        { box: 3, lastReviewed: '2026-01-01' },
      ])
    );
    const rubricChecks = Object.fromEntries(
      Array.from({ length: MAX_RUBRIC_CASES + 5 }, (_, i) => [`case${i}`, ['r1', '']])
    );

    const s = sanitizePersistedState(
      {
        mastery,
        notes,
        flashcardScores,
        rubricChecks,
        quizHistory: [
          { date: '2026-01-01', score: 5, total: 10, mode: 'all', extra: 1 },
          { date: '2026-01-01', score: 11, total: 10, mode: 'gt-total' },
          { date: '2026-01-01', score: -1, total: 10, mode: 'neg' },
          { date: '2026-01-01', score: 1, total: 10001, mode: 'too-big' },
          { date: '', score: 1, total: 1, mode: 'empty-date' },
          null,
        ],
        customTopics: [
          {
            id: 't1',
            title: 'Valid',
            category: 'Cat',
            summary: 'Summary',
            tags: ['tag'],
            difficulty: 'Staff+',
            createdAt: '2026-01-01',
            domain: 'patterns',
            keyTakeaways: ['k1'],
            architecturalNotes: '',
            extraKey: 'stripped',
          },
          {
            id: 't-bad-tags',
            title: 'Bad',
            category: 'Cat',
            summary: 'Summary',
            tags: ['x'.repeat(101)],
            createdAt: '2026-01-01',
            domain: 'patterns',
            keyTakeaways: [],
            architecturalNotes: '',
          },
          null,
        ],
        customFlashcards: [
          {
            id: 'f1',
            category: 'Core Trade-Offs',
            difficulty: 'Fundamental',
            front: 'Q',
            back: 'A',
            keyTakeaway: '',
            tags: ['t'],
            extraKey: 'stripped',
          },
          {
            id: 'f-bad',
            category: 'Core Trade-Offs',
            difficulty: 'Fundamental',
            front: '',
            back: 'A',
            keyTakeaway: '',
            tags: [],
          },
          null,
        ],
        lastContentSync: '2026-05-01',
      },
      '2030-01-01'
    );

    expect(Object.keys(s.mastery)).toHaveLength(MAX_MAP_ENTRIES);
    expect(Object.keys(s.notes)).toHaveLength(MAX_MAP_ENTRIES);
    expect(Object.keys(s.flashcardScores)).toHaveLength(MAX_FLASHCARD_SCORES);
    expect(Object.keys(s.rubricChecks)).toHaveLength(MAX_RUBRIC_CASES);
    expect(s.rubricChecks.case0).toEqual(['r1']);
    expect(s.quizHistory).toEqual([{ date: '2026-01-01', score: 5, total: 10, mode: 'all' }]);
    expect(s.customTopics).toHaveLength(1);
    expect('extraKey' in s.customTopics[0]).toBe(false);
    expect(s.customFlashcards).toHaveLength(1);
    expect('extraKey' in s.customFlashcards[0]).toBe(false);
    expect(s.lastContentSync).toBe('2026-05-01');
  });
});

describe('sanitizeContentPack', () => {
  it('fills omitted optional fields, strips unknown keys, drops invalid items, and normalizes packId', () => {
    const clean = sanitizeContentPack(
      {
        packId: '',
        title: 'External Pack',
        version: '1.0',
        publishedAt: '2026-06-01',
        description: '',
        topics: [
          {
            id: 'tp-1',
            title: 'Pack Topic',
            category: 'Cat',
            summary: 'Sum',
            domain: 'cases',
            author: 'stripped',
          } as never,
          null as never,
          { id: 'incomplete' } as never,
        ],
        flashcards: [
          {
            id: 'fc-1',
            category: 'Case Studies',
            difficulty: 'Staff+',
            front: 'Front?',
            back: 'Back!',
            extra: true,
          } as never,
          null as never,
          { id: 'bad-card' } as never,
        ],
      } as ContentPack,
      '2026-06-01'
    );

    expect(clean.packId).toBe('imported-2026-06-01');
    expect(clean.topics).toEqual([
      {
        id: 'tp-1',
        title: 'Pack Topic',
        category: 'Cat',
        summary: 'Sum',
        tags: [],
        createdAt: '2026-06-01',
        domain: 'cases',
        keyTakeaways: [],
        architecturalNotes: '',
      },
    ]);
    expect(clean.flashcards).toEqual([
      {
        id: 'fc-1',
        category: 'Case Studies',
        difficulty: 'Staff+',
        front: 'Front?',
        back: 'Back!',
        keyTakeaway: '',
        tags: [],
        isCustom: true,
      },
    ]);
  });
});

describe('stableStringify', () => {
  it('ignores object key order but preserves array order', () => {
    expect(stableStringify({ b: 1, a: { d: [2, 1], c: null } })).toBe(
      stableStringify({ a: { c: null, d: [2, 1] }, b: 1 })
    );
    expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]));
  });

  it('serializes primitives like JSON', () => {
    expect(stableStringify('x')).toBe('"x"');
    expect(stableStringify(3)).toBe('3');
    expect(stableStringify(null)).toBe('null');
    expect(stableStringify({ a: 'q"' })).toBe('{"a":"q\\""}');
  });

  it('treats default states with different key order as equal', () => {
    const reordered = Object.fromEntries(Object.entries(DEFAULT_PERSISTED_STATE).reverse());
    expect(stableStringify(reordered)).toBe(stableStringify(DEFAULT_PERSISTED_STATE));
  });

  it('omits undefined object keys, maps undefined array items to null, and treats class instances via JSON.stringify', () => {
    expect(stableStringify({ b: undefined, a: 1 })).toBe('{"a":1}');
    expect(stableStringify([1, undefined, 2])).toBe('[1,null,2]');
    class FakeTimestamp {
      toJSON() {
        return '2026-01-01T00:00:00Z';
      }
    }
    expect(stableStringify(new FakeTimestamp())).toBe('"2026-01-01T00:00:00Z"');
  });
});
