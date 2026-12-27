import React from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const AuthButton: React.FC = () => {
  const { user, loading, configured, error, signIn, signOut } = useAuth();

  if (!configured || loading) return null;

  const errorAlert = error && (
    // Always exposed to assistive tech; visually shown from the md breakpoint up.
    <span role="alert" className="sr-only md:not-sr-only text-xs text-rose-300">
      {error}
    </span>
  );

  if (!user) {
    return (
      <div className="flex items-center gap-2 shrink-0">
        {errorAlert}
        <button
          type="button"
          onClick={() => void signIn()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          aria-label="Sign in with Google"
          title={error ?? 'Sign in with Google'}
        >
          <LogIn className="w-3.5 h-3.5 text-indigo-400" />
          <span className="hidden sm:inline">Sign in</span>
        </button>
      </div>
    );
  }

  const label = user.displayName || user.email || 'Account';

  return (
    <div className="flex items-center gap-2 shrink-0">
      {errorAlert}
      <span className="hidden lg:inline max-w-[10rem] truncate text-xs text-slate-300" title={label}>
        {label}
      </span>
      <button
        type="button"
        onClick={() => {
          if (
            window.confirm(
              'Sign out? Your progress is not synced to your account yet, so notes, bookmarks, ' +
                'custom content and quiz scores stored on this device will be permanently cleared. ' +
                'Export your data first if you want a backup.'
            )
          ) {
            void signOut();
          }
        }}
        className="inline-flex p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
        aria-label={`Sign out (${label})`}
        title={`Sign out (${label})`}
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
