import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, renderHook, screen, fireEvent } from '@testing-library/react';
import { CloudSyncProvider, useSyncStatus } from './CloudSyncContext';
import { DEFAULT_PERSISTED_STATE } from '../lib/studyState';

const hook = vi.hoisted(() => ({
  value: {} as unknown,
  resolveMerge: vi.fn(),
  user: null as { uid: string } | null,
}));
vi.mock('../hooks/useCloudSync', () => ({ useCloudSync: () => hook.value }));
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: hook.user }) }));

const set = (status: string, pending: unknown = null) => {
  hook.value = { status, pending, resolveMerge: hook.resolveMerge };
};

beforeEach(() => {
  vi.clearAllMocks();
  hook.user = { uid: 'u1' };
  set('idle');
});

describe('CloudSyncProvider', () => {
  it('shows nothing while idle or signed out', () => {
    const { rerender } = render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByText('child')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();

    set('synced');
    hook.user = null;
    rerender(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['syncing', 'Syncing'],
    ['synced', 'Saved to your account'],
    ['error', 'Sync problem'],
  ])('shows a status message for %s', (status, text) => {
    set(status);
    render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByRole('status')).toHaveTextContent(text);
  });

  it('asks how to combine progress and reports the choice', () => {
    set('idle', { local: DEFAULT_PERSISTED_STATE, cloud: DEFAULT_PERSISTED_STATE });
    render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByRole('dialog', { name: 'Combine your progress?' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Merge both' }));
    expect(hook.resolveMerge).toHaveBeenLastCalledWith('merge');
    fireEvent.click(screen.getByRole('button', { name: 'Use account only' }));
    expect(hook.resolveMerge).toHaveBeenLastCalledWith('cloud');
  });

  it('disables merge dialog buttons while a merge upload is in flight', () => {
    set('syncing', { local: DEFAULT_PERSISTED_STATE, cloud: DEFAULT_PERSISTED_STATE });
    render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByRole('button', { name: 'Merge both' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use account only' })).toBeDisabled();
  });

  it('exposes the status through useSyncStatus (idle without a provider)', () => {
    expect(renderHook(() => useSyncStatus()).result.current).toBe('idle');
    set('error');
    const { result } = renderHook(() => useSyncStatus(), { wrapper: CloudSyncProvider });
    expect(result.current).toBe('error');
  });
});
