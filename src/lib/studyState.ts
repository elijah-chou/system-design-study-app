import {
  MasteryStatus,
  FlashcardReview,
  QuizAttempt,
  CustomTopicItem,
  CustomFlashcardItem,
  ContentPack,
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

const VALID_MASTERY_STATUSES = new Set<MasteryStatus>(['unstarted', 'learning', 'mastered']);
export const VALID_DOMAINS = new Set(['patterns', 'tradeoffs', 'matrices', 'cases']);
export const VALID_DIFFICULTIES = new Set(['Fundamental', 'Intermediate', 'Advanced', 'Staff+']);
export const VALID_FC_CATEGORIES = new Set([
  'GoF Patterns',
  'Distributed Patterns',
  'Core Trade-Offs',
  'Databases & Queues',
  'Latency & Scale Math',
  'Case Studies',
]);

export const MAX_BOOKMARKS = 500;
export const MAX_MAP_ENTRIES = 500;
export const MAX_FLASHCARD_SCORES = 1000;
export const MAX_QUIZ_HISTORY = 50;
export const MAX_RUBRIC_CASES = 100;
export const MAX_CUSTOM_TOPICS = 200;
export const MAX_CUSTOM_FLASHCARDS = 500;
export const MAX_INSTALLED_PACKS = 50;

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
  return Boolean(val) && typeof val === 'object' && Object.getPrototypeOf(val) === Object.prototype;
}

const isBoundedString = (v: unknown, min: number, max: number): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max;

const isBoundedStringArray = (v: unknown, maxItems: number, maxElemLen: number): v is string[] =>
  Array.isArray(v) &&
  v.length <= maxItems &&
  v.every((x): x is string => typeof x === 'string' && x.length <= maxElemLen);

export function sanitizeQuizAttempt(v: unknown): QuizAttempt | null {
  if (!isPlainRecord(v)) return null;
  const { date, score, total, mode } = v;
  if (
    !isBoundedString(date, 1, 64) ||
    !isBoundedString(mode, 1, 100) ||
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    typeof total !== 'number' ||
    !Number.isFinite(total) ||
    score < 0 ||
    total < 0 ||
    total > 10000 ||
    score > total
  ) {
    return null;
  }
  return { date, score, total, mode };
}

export function sanitizeCustomTopic(v: unknown): CustomTopicItem | null {
  if (!isPlainRecord(v)) return null;
  const {
    id,
    title,
    category,
    summary,
    tags,
    difficulty,
    createdAt,
    domain,
    keyTakeaways,
    architecturalNotes,
  } = v;
  if (
    !isBoundedString(id, 1, 200) ||
    !isBoundedString(title, 1, 300) ||
    !isBoundedString(category, 1, 200) ||
    !isBoundedString(summary, 1, 5000) ||
    !isBoundedString(createdAt, 1, 64) ||
    !isBoundedString(architecturalNotes, 0, 20000) ||
    typeof domain !== 'string' ||
    !VALID_DOMAINS.has(domain) ||
    !isBoundedStringArray(tags, 50, 100) ||
    !isBoundedStringArray(keyTakeaways, 50, 1000)
  ) {
    return null;
  }
  const clean: CustomTopicItem = {
    id,
    title,
    category,
    summary,
    tags: [...tags],
    createdAt,
    domain: domain as CustomTopicItem['domain'],
    keyTakeaways: [...keyTakeaways],
    architecturalNotes,
  };
  if (typeof difficulty === 'string' && VALID_DIFFICULTIES.has(difficulty)) {
    clean.difficulty = difficulty as CustomTopicItem['difficulty'];
  }
  return clean;
}

export function sanitizeCustomFlashcard(v: unknown): CustomFlashcardItem | null {
  if (!isPlainRecord(v)) return null;
  const { id, category, difficulty, front, back, keyTakeaway, tags } = v;
  if (
    !isBoundedString(id, 1, 200) ||
    typeof category !== 'string' ||
    !VALID_FC_CATEGORIES.has(category) ||
    typeof difficulty !== 'string' ||
    !VALID_DIFFICULTIES.has(difficulty) ||
    !isBoundedString(front, 1, 5000) ||
    !isBoundedString(back, 1, 10000) ||
    !isBoundedString(keyTakeaway, 0, 2000) ||
    !isBoundedStringArray(tags, 50, 100)
  ) {
    return null;
  }
  return {
    id,
    category: category as CustomFlashcardItem['category'],
    difficulty: difficulty as CustomFlashcardItem['difficulty'],
    front,
    back,
    keyTakeaway,
    tags: [...tags],
    isCustom: true,
  };
}

/** Normalize an external or built-in ContentPack so every installed item satisfies Firestore rules. */
export function sanitizeContentPack(
  pack: ContentPack,
  fallbackDate: string
): { packId: string; topics: CustomTopicItem[]; flashcards: CustomFlashcardItem[] } {
  const packId = isBoundedString(pack.packId, 1, 200) ? pack.packId : `imported-${fallbackDate}`;
  const rawTopics: unknown[] = Array.isArray(pack.topics) ? pack.topics : [];
  const rawCards: unknown[] = Array.isArray(pack.flashcards) ? pack.flashcards : [];

  const topics = rawTopics
    .map((item) =>
      isPlainRecord(item)
        ? sanitizeCustomTopic({
            createdAt: fallbackDate,
            architecturalNotes: '',
            tags: [],
            keyTakeaways: [],
            ...item,
          })
        : null
    )
    .filter((item): item is CustomTopicItem => item !== null);

  const flashcards = rawCards
    .map((item) =>
      isPlainRecord(item)
        ? sanitizeCustomFlashcard({
            keyTakeaway: '',
            tags: [],
            ...item,
          })
        : null
    )
    .filter((item): item is CustomFlashcardItem => item !== null);

  return { packId, topics, flashcards };
}

export function sanitizePersistedState(
  parsed: Record<string, unknown>,
  fallbackSyncDate: string
): PersistedState {
  const mastery: Record<string, MasteryStatus> = {};
  if (isPlainRecord(parsed.mastery)) {
    for (const [k, v] of Object.entries(parsed.mastery)) {
      if (typeof v === 'string' && VALID_MASTERY_STATUSES.has(v as MasteryStatus)) {
        if (Object.keys(mastery).length < MAX_MAP_ENTRIES) {
          mastery[k] = v as MasteryStatus;
        }
      }
    }
  }

  const bookmarks = Array.isArray(parsed.bookmarks)
    ? Array.from(new Set(parsed.bookmarks.filter((b): b is string => isBoundedString(b, 1, 200)))).slice(
        0,
        MAX_BOOKMARKS
      )
    : [];

  const notes: Record<string, string> = {};
  if (isPlainRecord(parsed.notes)) {
    for (const [k, v] of Object.entries(parsed.notes)) {
      if (typeof v === 'string' && Object.keys(notes).length < MAX_MAP_ENTRIES) {
        notes[k] = v;
      }
    }
  }

  const flashcardScores: Record<string, FlashcardReview> = {};
  if (isPlainRecord(parsed.flashcardScores)) {
    for (const [k, v] of Object.entries(parsed.flashcardScores)) {
      if (
        isPlainRecord(v) &&
        typeof v.box === 'number' &&
        Number.isFinite(v.box) &&
        Object.keys(flashcardScores).length < MAX_FLASHCARD_SCORES
      ) {
        flashcardScores[k] = {
          box: Math.max(1, Math.min(5, Math.round(v.box))),
          lastReviewed: isBoundedString(v.lastReviewed, 1, 64)
            ? v.lastReviewed
            : new Date().toISOString(),
        };
      }
    }
  }

  const rubricChecks: Record<string, string[]> = {};
  if (isPlainRecord(parsed.rubricChecks)) {
    for (const [caseId, ids] of Object.entries(parsed.rubricChecks)) {
      if (Array.isArray(ids) && Object.keys(rubricChecks).length < MAX_RUBRIC_CASES) {
        rubricChecks[caseId] = Array.from(
          new Set(ids.filter((item): item is string => isBoundedString(item, 1, 200)))
        );
      }
    }
  }

  const quizHistory = Array.isArray(parsed.quizHistory)
    ? parsed.quizHistory
        .map((item) => sanitizeQuizAttempt(item))
        .filter((item): item is QuizAttempt => item !== null)
        .slice(0, MAX_QUIZ_HISTORY)
    : [];

  const customTopics = Array.isArray(parsed.customTopics)
    ? unionBy(
        parsed.customTopics
          .map((item) => sanitizeCustomTopic(item))
          .filter((item): item is CustomTopicItem => item !== null),
        [],
        (t) => t.id
      ).slice(0, MAX_CUSTOM_TOPICS)
    : [];

  const customFlashcards = Array.isArray(parsed.customFlashcards)
    ? unionBy(
        parsed.customFlashcards
          .map((item) => sanitizeCustomFlashcard(item))
          .filter((item): item is CustomFlashcardItem => item !== null),
        [],
        (c) => c.id
      ).slice(0, MAX_CUSTOM_FLASHCARDS)
    : [];

  const installedPacks = Array.isArray(parsed.installedPacks)
    ? Array.from(
        new Set(parsed.installedPacks.filter((p): p is string => isBoundedString(p, 1, 200)))
      ).slice(0, MAX_INSTALLED_PACKS)
    : [];

  return {
    mastery,
    bookmarks,
    notes,
    flashcardScores,
    quizHistory,
    rubricChecks,
    customTopics,
    customFlashcards,
    installedPacks,
    lastContentSync: isBoundedString(parsed.lastContentSync, 1, 40)
      ? parsed.lastContentSync
      : fallbackSyncDate,
  };
}

const MASTERY_RANK: Record<MasteryStatus, number> = { unstarted: 0, learning: 1, mastered: 2 };

/** Millisecond timestamp for a date string, or NaN when it cannot be parsed. */
function toTime(value: string): number {
  return Date.parse(value);
}

/**
 * Compare two date strings chronologically (positive when `a` is later).
 * Falls back to lexicographic order when either side is not a parseable date.
 */
function compareDates(a: string, b: string): number {
  const ta = toTime(a);
  const tb = toTime(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a < b ? -1 : a > b ? 1 : 0;
  return ta - tb;
}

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
 *
 * Properties: pure (inputs are never mutated) and commutative up to the order of
 * unioned lists. Ties resolve deterministically for notes (by text) and
 * flashcards (by box); same-id custom topics/flashcards keep the version from
 * `a`. Idempotent once a state has been merged (the first merge also dedupes,
 * sorts and caps quiz history).
 *
 * Inputs must be complete states, e.g. produced by `sanitizePersistedState`.
 * Because mastery only ever moves up, a deliberate reset to `unstarted` on one
 * side cannot propagate through a merge.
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
    if (
      current === undefined ||
      note.length > current.length ||
      (note.length === current.length && note > current)
    ) {
      notes[id] = note;
    }
  }

  const flashcardScores: Record<string, FlashcardReview> = { ...a.flashcardScores };
  for (const [id, review] of Object.entries(b.flashcardScores)) {
    const current = flashcardScores[id];
    if (!current) {
      flashcardScores[id] = review;
      continue;
    }
    const cmp = compareDates(review.lastReviewed, current.lastReviewed);
    if (cmp > 0 || (cmp === 0 && review.box > current.box)) {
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
    .sort((x, y) => compareDates(y.date, x.date))
    .slice(0, MAX_QUIZ_HISTORY);

  return {
    mastery,
    bookmarks: unionBy(a.bookmarks, b.bookmarks, (x) => x).slice(0, MAX_BOOKMARKS),
    notes,
    flashcardScores,
    quizHistory,
    rubricChecks,
    customTopics: unionBy(a.customTopics, b.customTopics, (t) => t.id).slice(0, MAX_CUSTOM_TOPICS),
    customFlashcards: unionBy(a.customFlashcards, b.customFlashcards, (c) => c.id).slice(
      0,
      MAX_CUSTOM_FLASHCARDS
    ),
    installedPacks: unionBy(a.installedPacks, b.installedPacks, (x) => x).slice(
      0,
      MAX_INSTALLED_PACKS
    ),
    lastContentSync:
      compareDates(a.lastContentSync, b.lastContentSync) >= 0
        ? a.lastContentSync
        : b.lastContentSync,
  };
}

/**
 * True when a snapshot carries no user progress. `lastContentSync` is ignored
 * and empty rubric-check lists count as no progress.
 */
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

/**
 * JSON.stringify with object keys sorted recursively, so two structurally equal
 * states compare equal regardless of key order (Firestore returns map keys sorted).
 * Array order is preserved. Input must be JSON-compatible.
 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined ? 'null' : stableStringify(v))).join(',')}]`;
  }
  if (isPlainRecord(value)) {
    const body = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
      .join(',');
    return `{${body}}`;
  }
  return JSON.stringify(value);
}
