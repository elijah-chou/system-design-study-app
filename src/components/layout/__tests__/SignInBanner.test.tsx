import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SIGNIN_BANNER_DISMISSED_KEY, SignInBanner } from '../SignInBanner';
import type { AuthContextType } from '../../../context/AuthContext';

const state = vi.hoisted(() => ({ value: {} as unknown }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => state.value }));

const signIn = vi.fn();
const signOut = vi.fn();
const set = (over: Partial<AuthContextType> = {}) => {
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
  localStorage.clear();
});

describe('SignInBanner', () => {
  it('hides when Firebase is unconfigured, still loading, or already signed in', () => {
    set({ configured: false });
    const { container, rerender } = render(<SignInBanner />);
    expect(container).toBeEmptyDOMElement();

    set({ loading: true });
    rerender(<SignInBanner />);
    expect(container).toBeEmptyDOMElement();

    set({ user: { uid: 'u1', displayName: 'Ada', email: null, photoURL: null } });
    rerender(<SignInBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('invites anonymous users to sign in, renders sign-in errors, and triggers Google sign-in', () => {
    set();
    const { rerender } = render(<SignInBanner />);
    expect(screen.getByText('Sign in to save progress across devices')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(signIn).toHaveBeenCalledTimes(1);

    set({ error: 'Sign-in failed. Please try again.' });
    rerender(<SignInBanner />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sign-in failed');
  });

  it('persists dismissal across remounts', () => {
    set();
    const { unmount } = render(<SignInBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss sign-in prompt' }));
    expect(screen.queryByText('Sign in to save progress across devices')).toBeNull();
    expect(localStorage.getItem(SIGNIN_BANNER_DISMISSED_KEY)).toBe('1');
    unmount();

    const second = render(<SignInBanner />);
    expect(second.container).toBeEmptyDOMElement();
  });

  it('tolerates localStorage read and write failures gracefully', () => {
    set();
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota');
    });

    render(<SignInBanner />);
    expect(screen.getByText('Sign in to save progress across devices')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss sign-in prompt' }));
    expect(screen.queryByText('Sign in to save progress across devices')).toBeNull();

    getSpy.mockRestore();
    setSpy.mockRestore();
  });
});
