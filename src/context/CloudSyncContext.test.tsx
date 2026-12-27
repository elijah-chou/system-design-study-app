import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, renderHook, screen, fireEvent } from '@testing-library/react';
import { CloudSyncProvider, useSyncStatus } from './CloudSyncContext';
import { DEFAULT_PERSISTED_STATE } from '../lib/studyState';

const hook = vi.hoisted(() => ({
  value: {} as unknown,
  resolveMerge: vi.fn(),
  retry: vi.fn(),
  user: null as { uid: string } | null,
}));
vi.mock('../hooks/useCloudSync', () => ({ useCloudSync: () => hook.value }));
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: hook.user }) }));

const set = (status: string, pending: unknown = null) => {
  hook.value = { status, pending, resolveMerge: hook.resolveMerge, retry: hook.retry };
};

beforeEach(() => {
  vi.clearAllMocks();
  hook.user = { uid: 'u1' };
  set('idle');
});

describe('CloudSyncProvider', () => {
  it('keeps an empty sr-only live region mounted while idle or signed out', () => {
    const { rerender } = render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByText('child')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('status')).toHaveClass('sr-only');

    set('synced');
    hook.user = null;
    rerender(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('');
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

  it('renders a Retry button on sync errors when no merge dialog is open', () => {
    set('error');
    const { rerender } = render(<CloudSyncProvider>child</CloudSyncProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(hook.retry).toHaveBeenCalledTimes(1);

    // Hidden while merge dialog is open (user retries via Merge both directly).
    set('error', { local: DEFAULT_PERSISTED_STATE, cloud: DEFAULT_PERSISTED_STATE });
    rerender(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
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

  it('traps Tab focus, shields background hotkeys, and restores focus when closed', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Trigger';
    document.body.appendChild(trigger);
    trigger.focus();

    const bubbleSpy = vi.fn();
    window.addEventListener('keydown', bubbleSpy);

    set('idle', { local: DEFAULT_PERSISTED_STATE, cloud: DEFAULT_PERSISTED_STATE });
    const { rerender } = render(<CloudSyncProvider>child</CloudSyncProvider>);

    const useAccountBtn = screen.getByRole('button', { name: 'Use account only' });
    const mergeBtn = screen.getByRole('button', { name: 'Merge both' });
    expect(document.activeElement).toBe(mergeBtn);
    expect(document.body.style.overflow).toBe('hidden');

    // Tab on last button wraps to first
    fireEvent.keyDown(mergeBtn, { key: 'Tab' });
    expect(document.activeElement).toBe(useAccountBtn);

    // Normal Tab on first button does not wrap
    fireEvent.keyDown(useAccountBtn, { key: 'Tab' });
    expect(document.activeElement).toBe(useAccountBtn);

    // Shift+Tab on first button wraps to last
    fireEvent.keyDown(useAccountBtn, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(mergeBtn);

    // Shift+Tab on last button does not wrap
    fireEvent.keyDown(mergeBtn, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(mergeBtn);

    // Enter and Space inside dialog are allowed on buttons without leaking to window bubble listeners
    fireEvent.keyDown(mergeBtn, { key: 'Enter' });
    fireEvent.keyDown(mergeBtn, { key: ' ' });
    expect(bubbleSpy).not.toHaveBeenCalled();

    // Background hotkeys (Ctrl+K, Escape, Space outside dialog) are intercepted and prevented
    const ctrlK = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(ctrlK);
    expect(ctrlK.defaultPrevented).toBe(true);

    const spaceOutside = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    document.body.dispatchEvent(spaceOutside);
    expect(spaceOutside.defaultPrevented).toBe(true);
    expect(bubbleSpy).not.toHaveBeenCalled();

    // Closing dialog restores previous focus and body overflow
    set('synced', null);
    rerender(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');

    window.removeEventListener('keydown', bubbleSpy);
    trigger.remove();
  });

  it('disables merge dialog buttons and safely handles Tab while a merge upload is in flight', () => {
    set('syncing', { local: DEFAULT_PERSISTED_STATE, cloud: DEFAULT_PERSISTED_STATE });
    const { container } = render(<CloudSyncProvider>child</CloudSyncProvider>);
    expect(screen.getByRole('button', { name: 'Merge both' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use account only' })).toBeDisabled();
    fireEvent.keyDown(container, { key: 'Tab' });
  });

  it('exposes the status through useSyncStatus (idle without a provider)', () => {
    expect(renderHook(() => useSyncStatus()).result.current).toBe('idle');
    set('error');
    const { result } = renderHook(() => useSyncStatus(), { wrapper: CloudSyncProvider });
    expect(result.current).toBe('error');
  });
});
