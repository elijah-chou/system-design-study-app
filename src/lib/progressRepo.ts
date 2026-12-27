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
import {
  DEFAULT_PERSISTED_STATE,
  isPlainRecord,
  sanitizePersistedState,
  type PersistedState,
} from './studyState';

/** Bump when the stored document shape changes incompatibly. */
export const PROGRESS_SCHEMA_VERSION = 1;

const progressRef = (db: Firestore, uid: string) => doc(db, 'users', uid, 'state', 'progress');

/** Cloud data is untrusted: always run it through the same sanitizer as local data. */
function parseCloudState(data: DocumentData): PersistedState {
  const raw: unknown = data.state;
  return sanitizePersistedState(
    isPlainRecord(raw) ? raw : {},
    DEFAULT_PERSISTED_STATE.lastContentSync
  );
}

/** Load the signed-in user's progress, or `null` if none has been saved yet. */
export async function loadProgress(db: Firestore, uid: string): Promise<PersistedState | null> {
  const snap = await getDoc(progressRef(db, uid));
  return snap.exists() ? parseCloudState(snap.data()) : null;
}

/** Overwrite the user's progress document (`users/{uid}/state/progress`). */
export async function saveProgress(db: Firestore, uid: string, state: PersistedState): Promise<void> {
  await setDoc(progressRef(db, uid), {
    // JSON round-trip drops `undefined`, which Firestore rejects.
    state: JSON.parse(JSON.stringify(state)) as unknown,
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    updatedAt: serverTimestamp(),
  });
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
  return onSnapshot(
    progressRef(db, uid),
    (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      onState(parseCloudState(snap.data()));
    },
    onError
  );
}
