import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Navbar } from '../Navbar';
import { Sidebar } from '../Sidebar';
import { StudyProvider, useStudy } from '../../../context/StudyContext';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { uid: 'u1', displayName: 'Ada', email: null, photoURL: null },
    loading: false,
    configured: true,
    error: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('reset confirmation when signed in', () => {
  it('warns in Navbar and Sidebar that account progress is erased too', () => {
    let study!: ReturnType<typeof useStudy>;
    const Probe = () => {
      study = useStudy();
      return null;
    };
    render(
      <StudyProvider>
        <Probe />
        <Navbar />
        <Sidebar />
      </StudyProvider>
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.click(screen.getByTitle('Reset All Progress'));
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining('saved to your account'));

    act(() => study.setMobileNavOpen(true));
    fireEvent.click(screen.getByRole('button', { name: /^Reset$/ }));
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining('saved to your account'));
    confirm.mockRestore();
  });
});
