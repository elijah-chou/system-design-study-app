import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { StudyProvider, useStudy } from './StudyContext';
import type { ContentPack } from '../types';

const STORAGE_KEY = 'sysdesign_study_state_v1';
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <StudyProvider>{children}</StudyProvider>
);

const pack: ContentPack = {
  packId: 'p1',
  title: 'Pack',
  version: '1.0.0',
  publishedAt: '2026-01-01',
  description: 'd',
  topics: [
    {
      id: 't1',
      title: 'T',
      category: 'c',
      summary: 's',
      tags: [],
      createdAt: '2026-01-01',
      domain: 'patterns',
      keyTakeaways: [],
      architecturalNotes: '',
    },
  ],
  flashcards: [
    {
      id: 'f1',
      category: 'GoF Patterns',
      difficulty: 'Fundamental',
      front: 'q',
      back: 'a',
      keyTakeaway: 'k',
      tags: [],
    },
  ],
};

describe('StudyContext', () => {
  it('throws outside provider', () => {
    expect(() => renderHook(() => useStudy())).toThrow();
  });

  it('persists mastery, bookmarks and notes to localStorage', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => {
      result.current.setItemMastery('x', 'mastered');
      result.current.toggleBookmark('x');
      result.current.setItemNote('x', 'hello');
    });
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.mastery.x).toBe('mastered');
    expect(saved.bookmarks).toEqual(['x']);
    expect(saved.notes.x).toBe('hello');
    act(() => result.current.toggleBookmark('x'));
    expect(result.current.bookmarks).toEqual([]);
  });

  it('hydrates from localStorage and tolerates corrupt data', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ bookmarks: ['a'], mastery: 5 }));
    const { result, unmount } = renderHook(() => useStudy(), { wrapper });
    expect(result.current.bookmarks).toEqual(['a']);
    expect(result.current.mastery).toEqual({});
    unmount();
    localStorage.setItem(STORAGE_KEY, '{not json');
    const again = renderHook(() => useStudy(), { wrapper });
    expect(again.result.current.bookmarks).toEqual([]);
  });

  it('navigates and records reviews and quizzes', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => result.current.navigateToItem('dashboard'));
    expect(result.current.selectedItemId).toBeNull();
    act(() => result.current.navigateToItem('patterns', 'abc'));
    expect(result.current.activeView).toBe('patterns');
    expect(result.current.selectedItemId).toBe('abc');
    act(() => {
      result.current.recordFlashcardReview('c1', 'good');
      result.current.recordFlashcardReview('c1', 'easy');
      result.current.recordFlashcardReview('c1', 'hard');
      result.current.recordFlashcardReview('c1', 'again');
      result.current.recordQuizResult(3, 5, 'mixed');
    });
    expect(result.current.flashcardScores.c1).toBeDefined();
    expect(result.current.quizHistory).toHaveLength(1);
  });

  it('installContentPack adds items once and is idempotent', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    let r!: { addedTopics: number; addedCards: number };
    act(() => {
      r = result.current.installContentPack(pack);
    });
    expect(r).toEqual({ addedTopics: 1, addedCards: 1 });
    expect(result.current.customTopics).toHaveLength(1);
    expect(result.current.customFlashcards[0].isCustom).toBe(true);
    act(() => {
      r = result.current.installContentPack(pack);
    });
    expect(r).toEqual({ addedTopics: 0, addedCards: 0 });
    expect(result.current.customTopics).toHaveLength(1);
  });

  it('adds/deletes custom topics and cards', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => {
      result.current.addCustomTopic({ ...pack.topics[0] });
      result.current.addCustomFlashcard({ ...pack.flashcards[0] });
    });
    expect(result.current.customTopics).toHaveLength(1);
    expect(result.current.customFlashcards).toHaveLength(1);
    act(() => {
      result.current.deleteCustomTopic(result.current.customTopics[0].id);
      result.current.deleteCustomFlashcard(result.current.customFlashcards[0].id);
    });
    expect(result.current.customTopics).toHaveLength(0);
    expect(result.current.customFlashcards).toHaveLength(0);
  });

  it('exports, imports and resets', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => result.current.setItemMastery('z', 'learning'));
    const json = result.current.exportStudyData();
    act(() => result.current.resetProgress());
    expect(result.current.mastery).toEqual({});
    let ok = false;
    act(() => {
      ok = result.current.importStudyData(json);
    });
    expect(ok).toBe(true);
    expect(result.current.mastery.z).toBe('learning');
    act(() => {
      ok = result.current.importStudyData('nope');
    });
    expect(ok).toBe(false);
  });

  it('cleans up orphaned mastery, bookmarks, notes, and flashcard scores on custom item deletion', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => {
      result.current.installContentPack(pack);
    });
    const topicId = result.current.customTopics[0].id;
    const cardId = result.current.customFlashcards[0].id;

    act(() => {
      result.current.navigateToItem('studio', topicId);
      result.current.setItemMastery(topicId, 'mastered');
      result.current.toggleBookmark(topicId);
      result.current.setItemNote(topicId, 'custom note');
      result.current.recordFlashcardReview(cardId, 'good');
    });

    expect(result.current.bookmarks).toContain(topicId);
    expect(result.current.mastery[topicId]).toBe('mastered');
    expect(result.current.notes[topicId]).toBe('custom note');
    expect(result.current.flashcardScores[cardId]).toBeDefined();

    act(() => {
      result.current.deleteCustomTopic(topicId);
      result.current.deleteCustomFlashcard(cardId);
    });

    expect(result.current.bookmarks).not.toContain(topicId);
    expect(result.current.mastery[topicId]).toBeUndefined();
    expect(result.current.notes[topicId]).toBeUndefined();
    expect(result.current.selectedItemId).toBeNull();
    expect(result.current.flashcardScores[cardId]).toBeUndefined();
  });

  it('persists rubricChecks to localStorage and supports clearing per case', () => {
    const { result, unmount } = renderHook(() => useStudy(), { wrapper });
    act(() => {
      result.current.toggleRubricCheck('url-shortener', 'rubric-1');
      result.current.toggleRubricCheck('url-shortener', 'rubric-2');
    });
    expect(result.current.rubricChecks['url-shortener']).toEqual(['rubric-1', 'rubric-2']);
    unmount();

    const rehydrated = renderHook(() => useStudy(), { wrapper });
    expect(rehydrated.result.current.rubricChecks['url-shortener']).toEqual(['rubric-1', 'rubric-2']);

    act(() => {
      rehydrated.result.current.toggleRubricCheck('url-shortener', 'rubric-1');
    });
    expect(rehydrated.result.current.rubricChecks['url-shortener']).toEqual(['rubric-2']);

    act(() => {
      rehydrated.result.current.clearRubricChecks('url-shortener');
    });
    expect(rehydrated.result.current.rubricChecks['url-shortener']).toEqual([]);
  });

  it('rejects non-backup JSON payloads and sanitizes imported values', () => {
    const { result } = renderHook(() => useStudy(), { wrapper });
    act(() => result.current.setItemMastery('keep-me', 'mastered'));

    let ok = true;
    act(() => {
      ok = result.current.importStudyData('[1, 2, 3]');
    });
    expect(ok).toBe(false);
    expect(result.current.mastery['keep-me']).toBe('mastered');

    act(() => {
      ok = result.current.importStudyData(JSON.stringify({ unrelated: true }));
    });
    expect(ok).toBe(false);
    expect(result.current.mastery['keep-me']).toBe('mastered');

    act(() => {
      ok = result.current.importStudyData(
        JSON.stringify({
          mastery: { good: 'mastered', invalid: 'bogus-status' },
          bookmarks: ['a', 42, 'a'],
          notes: { good: 'valid note', bad: 123 },
          flashcardScores: {
            c1: { box: 99, lastReviewed: '2026-01-01T00:00:00.000Z' },
            c2: { box: -5 },
            c3: { box: 'invalid' },
          },
          rubricChecks: {
            'url-shortener': ['r1', 99, 'r1'],
            badCase: 'not-an-array',
          },
          installedPacks: ['pack-1', 123, 'pack-1'],
        })
      );
    });
    expect(ok).toBe(true);
    expect(result.current.mastery).toEqual({ good: 'mastered' });
    expect(result.current.bookmarks).toEqual(['a']);
    expect(result.current.notes).toEqual({ good: 'valid note' });
    expect(result.current.flashcardScores.c1.box).toBe(5);
    expect(result.current.flashcardScores.c2.box).toBe(1);
    expect(result.current.flashcardScores.c3).toBeUndefined();
    expect(result.current.rubricChecks).toEqual({ 'url-shortener': ['r1'] });
    expect(result.current.installedPacks).toEqual(['pack-1']);

    // Non-array bookmarks in imported backup defaults cleanly to []
    act(() => {
      ok = result.current.importStudyData(JSON.stringify({ mastery: {}, bookmarks: 'invalid' }));
    });
    expect(ok).toBe(true);
    expect(result.current.bookmarks).toEqual([]);
  });

  it('handles non-object localStorage JSON and content packs with missing optional arrays', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([1, 2, 3]));
    const { result } = renderHook(() => useStudy(), { wrapper });
    expect(result.current.mastery).toEqual({});

    let res!: { addedTopics: number; addedCards: number };
    act(() => {
      res = result.current.installContentPack({
        packId: 'empty-pack',
        title: 'Empty',
        version: '1.0.0',
        publishedAt: '2026-01-01',
        description: 'Empty arrays omitted',
      } as unknown as ContentPack);
    });
    expect(res).toEqual({ addedTopics: 0, addedCards: 0 });
    expect(result.current.installedPacks).toContain('empty-pack');
  });
});
