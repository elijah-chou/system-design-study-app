import { describe, it, expect } from 'vitest';
import { resetConfirmMessage, signOutConfirmMessage } from './confirmMessages';

describe('confirm messages', () => {
  it('warns that reset also erases account progress when signed in', () => {
    expect(resetConfirmMessage(true)).toContain('saved to your account');
    expect(resetConfirmMessage(false)).toContain('local');
  });

  it('warns about unsaved changes unless sync is confirmed synced', () => {
    expect(signOutConfirmMessage('idle')).toContain('have not been saved');
    expect(signOutConfirmMessage('syncing')).toContain('have not been saved');
    expect(signOutConfirmMessage('error')).toContain('have not been saved');
    expect(signOutConfirmMessage('synced')).toContain('is saved to your account');
  });
});
