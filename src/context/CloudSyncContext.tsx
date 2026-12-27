import React, { createContext, useContext } from 'react';
import { useCloudSync, type SyncStatus } from '../hooks/useCloudSync';
import { useAuth } from './AuthContext';

interface CloudSyncContextType {
  status: SyncStatus;
}

const CloudSyncContext = createContext<CloudSyncContextType>({ status: 'idle' });

const STATUS_LABEL: Record<SyncStatus, string | null> = {
  idle: null,
  syncing: 'Syncing…',
  synced: 'Saved to your account',
  error: 'Sync problem – changes are kept on this device',
};

/** Syncs study progress with the signed-in user's account and renders its UI. */
export const CloudSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { status, pending, resolveMerge } = useCloudSync();
  const label = user ? STATUS_LABEL[status] : null;

  return (
    <CloudSyncContext.Provider value={{ status }}>
      {children}
      {label && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-3 lg:bottom-4 z-[60] px-3 py-1.5 rounded-xl bg-slate-900/95 border border-slate-700 text-xs text-slate-300 shadow-lg pointer-events-none"
        >
          {label}
        </div>
      )}
      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="merge-title"
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl"
          >
            <h2 id="merge-title" className="text-base font-semibold text-slate-100">
              Combine your progress?
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              This device and your account both have study progress, and they differ.
            </p>
            <ul className="mt-2 text-sm text-slate-400 list-disc pl-5 space-y-1">
              <li>
                <strong className="text-slate-200">Merge both</strong> keeps the best of each: highest
                mastery, all bookmarks and custom content, the longer note, the latest reviews.
              </li>
              <li>
                <strong className="text-slate-200">Use account only</strong> replaces what is on this device.
              </li>
            </ul>
            <div className="mt-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={status === 'syncing'}
                onClick={() => void resolveMerge('cloud')}
                className="px-3 py-2 rounded-xl border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                Use account only
              </button>
              <button
                type="button"
                autoFocus
                disabled={status === 'syncing'}
                onClick={() => void resolveMerge('merge')}
                className="px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-medium text-white disabled:opacity-50 cursor-pointer"
              >
                Merge both
              </button>
            </div>
          </div>
        </div>
      )}
    </CloudSyncContext.Provider>
  );
};

/** Safe without a provider: reports `idle`. */
export function useSyncStatus(): SyncStatus {
  return useContext(CloudSyncContext).status;
}
