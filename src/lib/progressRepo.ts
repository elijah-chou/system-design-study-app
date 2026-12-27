import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CustomFlashcardItem, CustomTopicItem, QuizAttempt } from '../types';
import { getFirebaseAuth } from './firebase';
import {
  DEFAULT_PERSISTED_STATE,
  isPlainRecord,
  sanitizePersistedState,
  type PersistedState,
} from './studyState';

/** Bump when the stored document shape changes incompatibly. */
export const PROGRESS_SCHEMA_VERSION = 1;

export type FirestoreOperationType = 'get' | 'write';

export interface FirestoreErrorInfo {
  error: string;
  operationType: FirestoreOperationType;
  path: string;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean | null;
    isAnonymous: boolean | null;
    tenantId: string | null;
    providerInfo: { providerId: string; email: string | null }[];
  };
}

const VALID_DOMAINS = new Set(['patterns', 'tradeoffs', 'matrices', 'cases']);
const VALID_DIFFICULTIES = new Set(['Fundamental', 'Intermediate', 'Advanced', 'Staff+']);
const VALID_FC_CATEGORIES = new Set([
  'GoF Patterns',
  'Distributed Patterns',
  'Core Trade-Offs',
  'Databases & Queues',
  'Latency & Scale Math',
  'Case Studies',
]);

const progressPath = (uid: string) => `users/${uid}/state/progress`;
const progressRef = (db: Firestore, uid: string) => doc(db, 'users', uid, 'state', 'progress');

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

/** Surface structured JSON `FirestoreErrorInfo` on permission-denied errors. */
function wrapFirestoreError(err: unknown, operationType: FirestoreOperationType, path: string): Error {
  const message = err instanceof Error ? err.message : String(err);
  if (!isPermissionDeniedError(err)) {
    return err instanceof Error ? err : new Error(message);
  }
  const auth = getFirebaseAuth();
  const u = auth ? auth.currentUser : null;
  const info: FirestoreErrorInfo = {
    error: message,
    operationType,
    path,
    authInfo: u
      ? {
          userId: u.uid,
          email: u.email,
          emailVerified: u.emailVerified,
          isAnonymous: u.isAnonymous,
          tenantId: u.tenantId,
          providerInfo: u.providerData.map((p) => ({ providerId: p.providerId, email: p.email })),
        }
      : {
          userId: null,
          email: null,
          emailVerified: null,
          isAnonymous: null,
          tenantId: null,
          providerInfo: [],
        },
  };
  const serialized = JSON.stringify(info);
  console.error('Firestore Error:', serialized);
  return new Error(serialized);
}

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

function sanitizeQuizAttempt(v: unknown): QuizAttempt | null {
  if (!isPlainRecord(v)) return null;
  const { date, score, total, mode } = v;
  if (
    typeof date !== 'string' ||
    typeof mode !== 'string' ||
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    typeof total !== 'number' ||
    !Number.isFinite(total)
  ) {
    return null;
  }
  return { date, score, total, mode };
}

function sanitizeCustomTopic(v: unknown): CustomTopicItem | null {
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
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    typeof category !== 'string' ||
    typeof summary !== 'string' ||
    typeof createdAt !== 'string' ||
    typeof architecturalNotes !== 'string' ||
    typeof domain !== 'string' ||
    !VALID_DOMAINS.has(domain) ||
    !isStringArray(tags) ||
    !isStringArray(keyTakeaways)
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

function sanitizeCustomFlashcard(v: unknown): CustomFlashcardItem | null {
  if (!isPlainRecord(v)) return null;
  const { id, category, difficulty, front, back, keyTakeaway, tags } = v;
  if (
    typeof id !== 'string' ||
    typeof category !== 'string' ||
    !VALID_FC_CATEGORIES.has(category) ||
    typeof difficulty !== 'string' ||
    !VALID_DIFFICULTIES.has(difficulty) ||
    typeof front !== 'string' ||
    typeof back !== 'string' ||
    typeof keyTakeaway !== 'string' ||
    !isStringArray(tags)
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

/** Cloud data is untrusted: sanitize top-level maps and every nested collection item. */
function parseCloudState(data: DocumentData): PersistedState {
  const raw: unknown = data.state;
  const base = sanitizePersistedState(
    isPlainRecord(raw) ? raw : {},
    DEFAULT_PERSISTED_STATE.lastContentSync
  );
  return {
    ...base,
    quizHistory: base.quizHistory
      .map((item) => sanitizeQuizAttempt(item))
      .filter((item): item is QuizAttempt => item !== null),
    customTopics: base.customTopics
      .map((item) => sanitizeCustomTopic(item))
      .filter((item): item is CustomTopicItem => item !== null),
    customFlashcards: base.customFlashcards
      .map((item) => sanitizeCustomFlashcard(item))
      .filter((item): item is CustomFlashcardItem => item !== null),
  };
}

/** Load the signed-in user's progress, or `null` if none has been saved yet. */
export async function loadProgress(db: Firestore, uid: string): Promise<PersistedState | null> {
  try {
    const snap = await getDoc(progressRef(db, uid));
    return snap.exists() ? parseCloudState(snap.data()) : null;
  } catch (err) {
    throw wrapFirestoreError(err, 'get', progressPath(uid));
  }
}

/** Overwrite the user's progress document (`users/{uid}/state/progress`). */
export async function saveProgress(db: Firestore, uid: string, state: PersistedState): Promise<void> {
  try {
    await setDoc(progressRef(db, uid), {
      // JSON round-trip drops `undefined`, which Firestore rejects.
      state: JSON.parse(JSON.stringify(state)) as unknown,
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    throw wrapFirestoreError(err, 'write', progressPath(uid));
  }
}

/**
 * Listen for server-confirmed changes. Local echoes (pending writes) and a
 * missing document are ignored.
 */
export function subscribeProgress(
  db: Firestore,
  uid: string,
  onState: (state: PersistedState) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const path = progressPath(uid);
  return onSnapshot(
    progressRef(db, uid),
    (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      onState(parseCloudState(snap.data()));
    },
    (err) => onError(wrapFirestoreError(err, 'get', path))
  );
}
