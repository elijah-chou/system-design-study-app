import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AuthButton } from '../AuthButton';
import type { AuthContextType } from '../../../context/AuthContext';

const state = vi.hoisted(() => ({ value: {} as unknown, sync: 'idle' as string }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => state.value }));
vi.mock('../../../context/CloudSyncContext', () => ({ useSyncStatus: () => state.sync }));

const signIn = vi.fn();
const signOut = vi.fn();
const set = (over: Partial<AuthContextType>) => {
  state.value = {
    user: null,
    loading: false,
    configured: true,
    error: null,
    signIn,
    signOut,
    ...over,
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  state.sync = 'idle';
});

describe('AuthButton', () => {
  it('renders nothing when Firebase is not configured or still loading', () => {
    set({ configured: false });
    const { container, rerender } = render(<AuthButton />);
    expect(container).toBeEmptyDOMElement();
    set({ loading: true });
    rerender(<AuthButton />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers Google sign-in when signed out', () => {
    set({});
    render(<AuthButton />);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('shows a sign-in error', () => {
    set({ error: 'Sign-in failed. Please try again.' });
    render(<AuthButton />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sign-in failed');
  });

  it('shows a sign-out error alongside the signed-in controls', () => {
    set({
      user: { uid: 'u', displayName: 'Ada', email: null, photoURL: null },
      error: 'Sign-out failed. Your progress was kept.',
    });
    render(<AuthButton />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sign-out failed');
  });

  it.each([
    ['idle', 'have not been saved'],
    ['synced', 'is saved to your account'],
    ['syncing', 'have not been saved'],
    ['error', 'have not been saved'],
  ])('sign-out confirmation reflects sync status %s', (sync, text) => {
    state.sync = sync;
    set({ user: { uid: 'u', displayName: 'Ada', email: null, photoURL: null } });
    render(<AuthButton />);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out (Ada)' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining(text));
    confirm.mockRestore();
  });

  it.each([
    [{ displayName: 'Ada', email: 'a@x.dev' }, 'Ada'],
    [{ displayName: null, email: 'a@x.dev' }, 'a@x.dev'],
    [{ displayName: null, email: null }, 'Account'],
  ])('shows the signed-in label for %j', (partial, label) => {
    set({ user: { uid: 'u', photoURL: null, ...partial } });
    render(<AuthButton />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('signs out only after confirmation', () => {
    set({ user: { uid: 'u', displayName: 'Ada', email: null, photoURL: null } });
    render(<AuthButton />);
    const confirm = vi.spyOn(window, 'confirm');

    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: /^Sign out/ }));
    expect(signOut).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: /^Sign out/ }));
    expect(signOut).toHaveBeenCalledTimes(1);
    confirm.mockRestore();
  });
});
