import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useStudy } from '../context/StudyContext';
import { getFirebaseDb } from '../lib/firebase';
import { loadProgress, saveProgress, subscribeProgress } from '../lib/progressRepo';
import {
  DEFAULT_PERSISTED_STATE,
  isDefaultState,
  mergeStates,
  sanitizePersistedState,
  stableStringify,
  type PersistedState,
} from '../lib/studyState';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';
export interface PendingMerge {
  local: PersistedState;
  cloud: PersistedState;
}
export type MergeChoice = 'merge' | 'cloud';

/** Delay before local edits are written to the account. */
export const SAVE_DEBOUNCE_MS = 1500;

const parseLocal = (json: string): PersistedState =>
  sanitizePersistedState(JSON.parse(json) as Record<string, unknown>, DEFAULT_PERSISTED_STATE.lastContentSync);

/**
 * Mirrors study progress to `users/{uid}/state/progress` for the signed-in user.
 *
 * - On sign-in: no cloud doc -> upload local; local empty or identical -> adopt cloud;
 *   both differ -> `pending` is set and the UI asks the user to merge or use the account.
 * - Afterwards: local edits are debounced to the cloud; remote changes from other
 *   devices are adopted (merged only if there are unsaved local edits, because a
 *   union merge cannot represent deletions).
 * - Nothing is written until the initial load has succeeded, so a failed or offline
 *   load can never overwrite account data with an empty local state.
 */
export function useCloudSync() {
  const { user } = useAuth();
  const { exportStudyData, importStudyData } = useStudy();
  const db = useMemo(() => getFirebaseDb(), []);
  const uid = user?.uid ?? null;

  const [status, setStatus] = useState<SyncStatus>('idle');
  const [pending, setPending] = useState<PendingMerge | null>(null);
  const [readyUid, setReadyUid] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const ready = uid !== null && readyUid === uid;

  const lastSynced = useRef<string | null>(null);
  const inFlightKey = useRef<string | null>(null);
  const sessionRef = useRef(0);
  const study = useRef({ exportStudyData, importStudyData });
  study.current = { exportStudyData, importStudyData };

  const readLocal = () => parseLocal(study.current.exportStudyData());
  const apply = (state: PersistedState) => {
    study.current.importStudyData(JSON.stringify(state));
  };

  // Initial load whenever the signed-in user changes (or retries after an initial load failure).
  useEffect(() => {
    sessionRef.current += 1;
    const session = sessionRef.current;
    setReadyUid(null);
    setPending(null);
    lastSynced.current = null;
    inFlightKey.current = null;
    if (!db || !uid) {
      setStatus('idle');
      return undefined;
    }
    setStatus('syncing');
    (async () => {
      try {
        const cloud = await loadProgress(db, uid);
        if (sessionRef.current !== session) return;
        const local = readLocal();
        if (!cloud) {
          if (!isDefaultState(local)) await saveProgress(db, uid, local);
          if (sessionRef.current !== session) return;
          lastSynced.current = stableStringify(local);
        } else if (isDefaultState(local) || stableStringify(local) === stableStringify(cloud)) {
          apply(cloud);
          lastSynced.current = stableStringify(cloud);
        } else {
          setPending({ local, cloud });
          setStatus('idle');
          return;
        }
        setReadyUid(uid);
        setStatus('synced');
      } catch {
        if (sessionRef.current === session) setStatus('error');
      }
    })();
    return () => {
      sessionRef.current += 1;
    };
  }, [db, uid, loadAttempt]);

  // Debounced upload of local edits.
  useEffect(() => {
    if (!ready || !db || !uid) return undefined;
    const local = readLocal();
    const key = stableStringify(local);
    if (key === lastSynced.current && inFlightKey.current === null) {
      setStatus('synced');
      return undefined;
    }
    let cancelled = false;
    const session = sessionRef.current;
    setStatus('syncing');
    const timer = setTimeout(async () => {
      if (key === lastSynced.current && inFlightKey.current === null) {
        setStatus('synced');
        return;
      }
      inFlightKey.current = key;
      try {
        await saveProgress(db, uid, local);
        if (sessionRef.current !== session) return;
        lastSynced.current = key;
        inFlightKey.current = null;
        if (!cancelled) setStatus('synced');
      } catch {
        if (sessionRef.current !== session) return;
        inFlightKey.current = null;
        if (!cancelled) setStatus('error');
      }
    }, SAVE_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `exportStudyData` changes identity whenever progress changes.
  }, [ready, db, uid, exportStudyData, syncAttempt]);

  // Live updates from other devices.
  useEffect(() => {
    if (!ready || !db || !uid) return undefined;
    return subscribeProgress(
      db,
      uid,
      (remote) => {
        const remoteKey = stableStringify(remote);
        if (remoteKey === lastSynced.current) return;
        const local = readLocal();
        const localKey = stableStringify(local);
        let nextKey = localKey;
        if (localKey !== remoteKey) {
          const next = localKey === lastSynced.current ? remote : mergeStates(local, remote);
          nextKey = stableStringify(next);
          apply(next);
        }
        lastSynced.current = remoteKey;
        setStatus(nextKey === remoteKey ? 'synced' : 'syncing');
      },
      () => setStatus('error')
    );
  }, [ready, db, uid, syncAttempt]);

  const resolveMerge = useCallback(
    async (choice: MergeChoice) => {
      if (!pending || !db || !uid) return;
      const session = sessionRef.current;
      setStatus('syncing');
      try {
        const next =
          choice === 'merge'
            ? mergeStates(mergeStates(pending.local, readLocal()), pending.cloud)
            : pending.cloud;
        if (choice === 'merge') await saveProgress(db, uid, next);
        if (sessionRef.current !== session) return;
        apply(next);
        lastSynced.current = stableStringify(next);
        setPending(null);
        setReadyUid(uid);
        setStatus('synced');
      } catch {
        if (sessionRef.current === session) setStatus('error');
      }
    },
    [pending, db, uid]
  );

  const retry = useCallback(() => {
    if (ready) {
      setSyncAttempt((n) => n + 1);
    } else {
      setLoadAttempt((n) => n + 1);
    }
  }, [ready]);

  return { status, pending, resolveMerge, retry };
}
