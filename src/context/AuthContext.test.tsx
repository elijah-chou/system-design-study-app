import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth, type AuthContextType } from './AuthContext';
import { StudyProvider, useStudy } from './StudyContext';

const fb = vi.hoisted(() => ({
  getFirebaseAuth: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('../lib/firebase', () => ({ getFirebaseAuth: fb.getFirebaseAuth }));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  onAuthStateChanged: fb.onAuthStateChanged,
  signInWithPopup: fb.signInWithPopup,
  signOut: fb.signOut,
}));

const FAKE_AUTH = { fake: true };
let emit: (u: unknown) => void;
const unsubscribe = vi.fn();

let auth!: AuthContextType;
let study!: ReturnType<typeof useStudy>;
const Probe: React.FC = () => {
  auth = useAuth();
  study = useStudy();
  return <div data-testid="state">{auth.loading ? 'loading' : auth.user ? auth.user.uid : 'anon'}</div>;
};

const renderTree = () =>
  render(
    <StudyProvider>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </StudyProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  fb.getFirebaseAuth.mockReturnValue(FAKE_AUTH);
  fb.onAuthStateChanged.mockImplementation((_a: unknown, cb: (u: unknown) => void) => {
    emit = cb;
    return unsubscribe;
  });
  fb.signInWithPopup.mockResolvedValue({});
  fb.signOut.mockResolvedValue(undefined);
});

describe('useAuth without a provider', () => {
  it('is local-only with no-op actions', async () => {
    let ctx!: AuthContextType;
    const Bare: React.FC = () => {
      ctx = useAuth();
      return null;
    };
    render(<Bare />);
    expect(ctx).toMatchObject({ user: null, loading: false, configured: false, error: null });
    await expect(ctx.signIn()).resolves.toBeUndefined();
    await expect(ctx.signOut()).resolves.toBeUndefined();
  });
});

describe('AuthProvider (Firebase not configured)', () => {
  it('stays local-only and ignores sign in/out', async () => {
    fb.getFirebaseAuth.mockReturnValue(null);
    renderTree();
    expect(auth.configured).toBe(false);
    expect(screen.getByTestId('state')).toHaveTextContent('anon');
    await act(async () => {
      await auth.signIn();
      await auth.signOut();
    });
    expect(fb.signInWithPopup).not.toHaveBeenCalled();
    expect(fb.signOut).not.toHaveBeenCalled();
    expect(fb.onAuthStateChanged).not.toHaveBeenCalled();
  });
});

describe('AuthProvider (configured)', () => {
  it('resolves auth state, maps the user and unsubscribes on unmount', () => {
    const { unmount } = renderTree();
    expect(auth.configured).toBe(true);
    expect(screen.getByTestId('state')).toHaveTextContent('loading');

    act(() =>
      emit({ uid: 'u1', displayName: 'Ada', email: 'a@x.dev', photoURL: null, extra: 'dropped' })
    );
    expect(auth.user).toEqual({ uid: 'u1', displayName: 'Ada', email: 'a@x.dev', photoURL: null });
    expect(screen.getByTestId('state')).toHaveTextContent('u1');

    act(() => emit(null));
    expect(auth.user).toBeNull();
    expect(screen.getByTestId('state')).toHaveTextContent('anon');

    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('signs in with a Google popup', async () => {
    renderTree();
    act(() => emit(null));
    await act(async () => {
      await auth.signIn();
    });
    expect(fb.signInWithPopup).toHaveBeenCalledWith(FAKE_AUTH, expect.anything());
    expect(auth.error).toBeNull();
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])(
    'ignores a dismissed popup (%s)',
    async (code) => {
      fb.signInWithPopup.mockRejectedValue({ code });
      renderTree();
      await act(async () => {
        await auth.signIn();
      });
      expect(auth.error).toBeNull();
    }
  );

  it('surfaces other sign-in failures and clears the error on retry', async () => {
    fb.signInWithPopup.mockRejectedValueOnce({ code: 'auth/network-request-failed' });
    renderTree();
    await act(async () => {
      await auth.signIn();
    });
    expect(auth.error).toBe('Sign-in failed. Please try again.');

    await act(async () => {
      await auth.signIn();
    });
    expect(auth.error).toBeNull();
  });

  it('handles errors without a code', async () => {
    fb.signInWithPopup.mockRejectedValueOnce(new Error('boom'));
    renderTree();
    await act(async () => {
      await auth.signIn();
    });
    expect(auth.error).toBe('Sign-in failed. Please try again.');
  });

  it('signs out and clears local progress', async () => {
    renderTree();
    act(() => study.toggleBookmark('some-topic'));
    expect(study.bookmarks).toEqual(['some-topic']);

    await act(async () => {
      await auth.signOut();
    });
    expect(fb.signOut).toHaveBeenCalledWith(FAKE_AUTH);
    await waitFor(() => expect(study.bookmarks).toEqual([]));
  });

  it('keeps local progress and reports an error if Firebase sign-out fails', async () => {
    fb.signOut.mockRejectedValueOnce(new Error('offline'));
    renderTree();
    act(() => study.toggleBookmark('some-topic'));
    await act(async () => {
      await auth.signOut();
    });
    expect(study.bookmarks).toEqual(['some-topic']);
    expect(auth.error).toBe('Sign-out failed. Your progress was kept.');

    await act(async () => {
      await auth.signOut();
    });
    expect(auth.error).toBeNull();
  });

  it('handles a null rejection value from sign-in', async () => {
    fb.signInWithPopup.mockRejectedValueOnce(null);
    renderTree();
    await act(async () => {
      await auth.signIn();
    });
    expect(auth.error).toBe('Sign-in failed. Please try again.');
  });

  it('stops loading if the auth listener errors', () => {
    let onError!: () => void;
    fb.onAuthStateChanged.mockImplementation(
      (_a: unknown, _ok: unknown, err: () => void) => {
        onError = err;
        return unsubscribe;
      }
    );
    renderTree();
    expect(screen.getByTestId('state')).toHaveTextContent('loading');
    act(() => onError());
    expect(screen.getByTestId('state')).toHaveTextContent('anon');
  });
});
