import React, { useState } from 'react';
import { Cloud, LogIn, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const SIGNIN_BANNER_DISMISSED_KEY = 'sysdesign_signin_banner_dismissed_v1';

function readDismissed(): boolean {
  try {
    return localStorage.getItem(SIGNIN_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Dismissible prompt inviting anonymous users to sign in when Firebase is configured. */
export const SignInBanner: React.FC = () => {
  const { user, loading, configured, error, signIn } = useAuth();
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());

  if (!configured || loading || user || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(SIGNIN_BANNER_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage quota / private-browsing errors
    }
  };

  return (
    <div
      role="region"
      aria-label="Account cloud sync prompt"
      className="rounded-2xl bg-indigo-950/35 border border-indigo-500/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 shrink-0">
          <Cloud aria-hidden="true" className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-100">
            Sign in to save progress across devices
          </p>
          <p className="text-xs text-slate-400">
            Sync your mastery ratings, bookmarks, notes, and flashcard boxes to your Google account.
          </p>
          {error && (
            <p role="alert" className="text-xs text-rose-300 mt-1">
              {error}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void signIn()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-medium text-white transition-colors cursor-pointer"
        >
          <LogIn aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Sign in with Google</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss sign-in prompt"
          title="Dismiss"
          className="inline-flex p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 transition-colors cursor-pointer"
        >
          <X aria-hidden="true" className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
