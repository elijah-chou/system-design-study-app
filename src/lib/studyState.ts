import {
  MasteryStatus,
  FlashcardReview,
  QuizAttempt,
  CustomTopicItem,
  CustomFlashcardItem,
} from '../types';

export const STORAGE_KEY = 'sysdesign_study_state_v1';

export interface PersistedState {
  mastery: Record<string, MasteryStatus>;
  bookmarks: string[];
  notes: Record<string, string>;
  flashcardScores: Record<string, FlashcardReview>;
  quizHistory: QuizAttempt[];
  rubricChecks: Record<string, string[]>;
  customTopics: CustomTopicItem[];
  customFlashcards: CustomFlashcardItem[];
  installedPacks: string[];
  lastContentSync: string;
}

export const VALID_MASTERY_STATUSES = new Set<MasteryStatus>(['unstarted', 'learning', 'mastered']);
export const RECOGNIZED_PERSISTED_KEYS: (keyof PersistedState)[] = [
  'mastery',
  'bookmarks',
  'notes',
  'flashcardScores',
  'quizHistory',
  'rubricChecks',
  'customTopics',
  'customFlashcards',
  'installedPacks',
  'lastContentSync',
];

export const DEFAULT_PERSISTED_STATE: PersistedState = {
  mastery: {},
  bookmarks: [],
  notes: {},
  flashcardScores: {},
  quizHistory: [],
  rubricChecks: {},
  customTopics: [],
  customFlashcards: [],
  installedPacks: [],
  lastContentSync: '2026-11-11',
};

export function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function sanitizePersistedState(
  parsed: Record<string, unknown>,
  fallbackSyncDate: string
): PersistedState {
  const mastery: Record<string, MasteryStatus> = {};
  if (isPlainRecord(parsed.mastery)) {
    for (const [k, v] of Object.entries(parsed.mastery)) {
      if (typeof v === 'string' && VALID_MASTERY_STATUSES.has(v as MasteryStatus)) {
        mastery[k] = v as MasteryStatus;
      }
    }
  }

  const bookmarks = Array.isArray(parsed.bookmarks)
    ? Array.from(new Set(parsed.bookmarks.filter((b): b is string => typeof b === 'string')))
    : [];

  const notes: Record<string, string> = {};
  if (isPlainRecord(parsed.notes)) {
    for (const [k, v] of Object.entries(parsed.notes)) {
      if (typeof v === 'string') {
        notes[k] = v;
      }
    }
  }

  const flashcardScores: Record<string, FlashcardReview> = {};
  if (isPlainRecord(parsed.flashcardScores)) {
    for (const [k, v] of Object.entries(parsed.flashcardScores)) {
      if (isPlainRecord(v) && typeof v.box === 'number' && Number.isFinite(v.box)) {
        flashcardScores[k] = {
          box: Math.max(1, Math.min(5, Math.round(v.box))),
          lastReviewed:
            typeof v.lastReviewed === 'string' ? v.lastReviewed : new Date().toISOString(),
        };
      }
    }
  }

  const rubricChecks: Record<string, string[]> = {};
  if (isPlainRecord(parsed.rubricChecks)) {
    for (const [caseId, ids] of Object.entries(parsed.rubricChecks)) {
      if (Array.isArray(ids)) {
        rubricChecks[caseId] = Array.from(
          new Set(ids.filter((item): item is string => typeof item === 'string'))
        );
      }
    }
  }

  return {
    mastery,
    bookmarks,
    notes,
    flashcardScores,
    quizHistory: Array.isArray(parsed.quizHistory) ? (parsed.quizHistory as QuizAttempt[]) : [],
    rubricChecks,
    customTopics: Array.isArray(parsed.customTopics)
      ? (parsed.customTopics as CustomTopicItem[])
      : [],
    customFlashcards: Array.isArray(parsed.customFlashcards)
      ? (parsed.customFlashcards as CustomFlashcardItem[])
      : [],
    installedPacks: Array.isArray(parsed.installedPacks)
      ? Array.from(new Set(parsed.installedPacks.filter((p): p is string => typeof p === 'string')))
      : [],
    lastContentSync:
      typeof parsed.lastContentSync === 'string' ? parsed.lastContentSync : fallbackSyncDate,
  };
}

const MASTERY_RANK: Record<MasteryStatus, number> = { unstarted: 0, learning: 1, mastered: 2 };
const MAX_QUIZ_HISTORY = 50;

function unionBy<T>(a: T[], b: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...a, ...b]) {
    const k = key(item);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(item);
    }
  }
  return out;
}

/**
 * Merge two progress snapshots (e.g. local and cloud) without losing data.
 * Rules: highest mastery wins; bookmarks/packs/rubric checks/custom content are
 * unioned; the longer note wins; the most recently reviewed flashcard wins;
 * quiz history is unioned, sorted newest-first and capped.
 * The function is pure, commutative for the fields above, and idempotent.
 */
export function mergeStates(a: PersistedState, b: PersistedState): PersistedState {
  const mastery: Record<string, MasteryStatus> = { ...a.mastery };
  for (const [id, status] of Object.entries(b.mastery)) {
    const current = mastery[id];
    if (current === undefined || MASTERY_RANK[status] > MASTERY_RANK[current]) {
      mastery[id] = status;
    }
  }

  const notes: Record<string, string> = { ...a.notes };
  for (const [id, note] of Object.entries(b.notes)) {
    const current = notes[id];
    if (current === undefined || note.length > current.length) {
      notes[id] = note;
    }
  }

  const flashcardScores: Record<string, FlashcardReview> = { ...a.flashcardScores };
  for (const [id, review] of Object.entries(b.flashcardScores)) {
    const current = flashcardScores[id];
    if (!current || review.lastReviewed > current.lastReviewed) {
      flashcardScores[id] = review;
    }
  }

  const rubricChecks: Record<string, string[]> = {};
  for (const caseId of new Set([...Object.keys(a.rubricChecks), ...Object.keys(b.rubricChecks)])) {
    rubricChecks[caseId] = Array.from(
      new Set([...(a.rubricChecks[caseId] ?? []), ...(b.rubricChecks[caseId] ?? [])])
    );
  }

  const quizHistory = unionBy(
    a.quizHistory,
    b.quizHistory,
    (q) => `${q.date}|${q.mode}|${q.score}|${q.total}`
  )
    .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))
    .slice(0, MAX_QUIZ_HISTORY);

  return {
    mastery,
    bookmarks: unionBy(a.bookmarks, b.bookmarks, (x) => x),
    notes,
    flashcardScores,
    quizHistory,
    rubricChecks,
    customTopics: unionBy(a.customTopics, b.customTopics, (t) => t.id),
    customFlashcards: unionBy(a.customFlashcards, b.customFlashcards, (c) => c.id),
    installedPacks: unionBy(a.installedPacks, b.installedPacks, (x) => x),
    lastContentSync: a.lastContentSync > b.lastContentSync ? a.lastContentSync : b.lastContentSync,
  };
}

/** True when a snapshot carries no user progress (equal to the defaults). */
export function isDefaultState(state: PersistedState): boolean {
  return (
    Object.keys(state.mastery).length === 0 &&
    state.bookmarks.length === 0 &&
    Object.keys(state.notes).length === 0 &&
    Object.keys(state.flashcardScores).length === 0 &&
    state.quizHistory.length === 0 &&
    Object.values(state.rubricChecks).every((ids) => ids.length === 0) &&
    state.customTopics.length === 0 &&
    state.customFlashcards.length === 0 &&
    state.installedPacks.length === 0
  );
}
