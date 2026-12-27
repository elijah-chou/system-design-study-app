import type { SyncStatus } from '../hooks/useCloudSync';

export const resetConfirmMessage = (signedIn: boolean): string =>
  signedIn
    ? 'Reset all progress? This also erases the progress saved to your account.'
    : 'Reset all local mastery progress, bookmarks, notes, and quiz scores?';

/** Sign-out clears this device; only claim saved when sync has confirmed `synced`. */
export const signOutConfirmMessage = (status: SyncStatus): string =>
  status === 'synced'
    ? 'Sign out? Your progress is saved to your account. Progress stored on this device will be cleared.'
    : 'Sign out? Some changes on this device have not been saved to your account yet and will be lost. ' +
      'Progress stored on this device will be cleared.';
