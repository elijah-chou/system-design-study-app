import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Navbar } from '../Navbar';
import { Sidebar } from '../Sidebar';
import { MobileBottomNav } from '../MobileBottomNav';
import { CommandPalette } from '../CommandPalette';
import { StudyProvider, useStudy } from '../../../context/StudyContext';

describe('Navbar Component', () => {
  it('renders brand identity, navigates on clicks, and triggers actions', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <Navbar />
      </StudyProvider>
    );

    // Brand click (SysDesign Atlas)
    const brandBtn = screen.getByText(/SysDesign/i).closest('button')!;
    fireEvent.click(brandBtn);
    expect(ctxRef!.activeView).toBe('dashboard');

    // Mastery pill click
    const masteryBtn = screen.getByTitle('Overall Curriculum Mastery');
    fireEvent.click(masteryBtn);
    expect(ctxRef!.activeView).toBe('dashboard');

    // Command palette trigger
    const cmdkBtn = screen.getByText(/Search patterns/i).closest('button')!;
    fireEvent.click(cmdkBtn);
    expect(ctxRef!.isCommandPaletteOpen).toBe(true);

    // Bookmarked button
    const bookmarkBtn = screen.getByTitle('Bookmarked Topics');
    fireEvent.click(bookmarkBtn);
    expect(ctxRef!.activeView).toBe('dashboard');

    // Studio button
    const studioBtn = screen.getByTitle('Content Studio & Quarterly Update Packs');
    fireEvent.click(studioBtn);
    expect(ctxRef!.activeView).toBe('studio');

    // Active Recall button
    const practiceBtn = screen.getByTitle('Practice Flashcards & Architectural Quizzes');
    fireEvent.click(practiceBtn);
    expect(ctxRef!.activeView).toBe('practice');

    // Reset button with confirm true
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const resetBtn = screen.getByTitle('Reset All Progress');
    fireEvent.click(resetBtn);
    expect(confirmSpy).toHaveBeenCalled();
    confirmSpy.mockRestore();

    // Reset button with confirm false
    const confirmSpyFalse = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(resetBtn);
    expect(confirmSpyFalse).toHaveBeenCalled();
    confirmSpyFalse.mockRestore();
  });
});

describe('Sidebar Component', () => {
  it('renders navigation modules, toggles collapse, and navigates', () => {
    render(
      <StudyProvider>
        <Sidebar />
      </StudyProvider>
    );

    expect(screen.getByText('Curriculum Modules')).toBeDefined();

    // Click collapse toggle button
    const toggleBtn = screen.getByTitle('Collapse sidebar');
    fireEvent.click(toggleBtn);
    expect(screen.getByTitle('Expand sidebar')).toBeDefined();

    // Expand sidebar back
    const expandBtn = screen.getByTitle('Expand sidebar');
    fireEvent.click(expandBtn);
    expect(screen.getByText('Curriculum Modules')).toBeDefined();

    // Click navigation items
    const patternsItem = screen.getByText('Design & Cloud Patterns').closest('button')!;
    fireEvent.click(patternsItem);
  });
});

describe('CommandPalette Component', () => {
  it('opens, searches, filters, handles keyboard navigation and selection', async () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <CommandPalette />
      </StudyProvider>
    );

    // Trigger keyboard shortcut to open
    act(() => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(true);

    const input = screen.getByPlaceholderText(/Search patterns/i) as HTMLInputElement;
    expect(input).toBeDefined();

    // Search query
    act(() => {
      fireEvent.change(input, { target: { value: 'circuit' } });
    });
    expect(input.value).toBe('circuit');

    // Clear query button
    const clearBtn = screen.getByLabelText('Clear search query');
    act(() => {
      fireEvent.click(clearBtn);
    });
    expect(input.value).toBe('');

    // Filter pills
    const patternsPill = screen.getByRole('button', { name: /^Patterns$/i });
    act(() => {
      fireEvent.click(patternsPill);
    });

    const allPill = screen.getByRole('button', { name: /^All/i });
    act(() => {
      fireEvent.click(allPill);
    });

    // Keyboard arrow down, up, and Enter
    const modal = screen.getByRole('dialog').firstElementChild!;
    act(() => {
      fireEvent.keyDown(modal, { key: 'ArrowDown' });
      fireEvent.keyDown(modal, { key: 'ArrowUp' });
      fireEvent.keyDown(modal, { key: 'Enter' });
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(false);

    // Reopen and test Escape key
    act(() => {
      fireEvent.keyDown(window, { key: 'k', metaKey: true });
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(true);

    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(false);

    // Reopen and test backdrop click & empty results
    act(() => {
      ctxRef!.setCommandPaletteOpen(true);
    });
    const searchInput = screen.getByPlaceholderText(/Search patterns/i);
    act(() => {
      fireEvent.change(searchInput, { target: { value: 'zzznonexistentxyz' } });
    });
    expect(screen.getByText(/No matching architecture patterns/i)).toBeDefined();

    const dialog = screen.getByRole('dialog');
    act(() => {
      fireEvent.click(dialog);
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(false);
  });

  it('resets active module filter when reopened and exposes listbox/option ARIA attributes', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <CommandPalette />
      </StudyProvider>
    );

    act(() => {
      ctxRef!.setCommandPaletteOpen(true);
    });

    expect(screen.getByRole('listbox')).toBeDefined();
    const initialOptions = screen.getAllByRole('option');
    expect(initialOptions[0].getAttribute('aria-selected')).toBe('true');

    // Narrow to Case Studies only
    const casesPill = screen.getByRole('button', { name: /^Case Studies$/i });
    act(() => {
      fireEvent.click(casesPill);
    });
    const casesOnlyCount = screen.getAllByRole('option').length;
    expect(casesOnlyCount).toBeLessThan(initialOptions.length);

    // Close and reopen: filter resets to All
    act(() => {
      ctxRef!.setCommandPaletteOpen(false);
    });
    act(() => {
      ctxRef!.setCommandPaletteOpen(true);
    });
    expect(screen.getAllByRole('option').length).toBe(initialOptions.length);
  });
});

describe('Mobile Navigation Integration', () => {
  it('toggles mobile navigation drawer from Navbar and closes it on module click', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <Navbar />
        <Sidebar />
      </StudyProvider>
    );

    const openMenuBtn = screen.getByLabelText('Open navigation menu');
    fireEvent.click(openMenuBtn);
    expect(ctxRef!.isMobileNavOpen).toBe(true);
    expect(screen.getByLabelText('Close navigation menu')).toBeDefined();

    const patternsBtn = screen.getByText('Design & Cloud Patterns').closest('button')!;
    fireEvent.click(patternsBtn);
    expect(ctxRef!.activeView).toBe('patterns');
    expect(ctxRef!.isMobileNavOpen).toBe(false);
    expect(patternsBtn.getAttribute('aria-current')).toBe('page');

    // Reopen and dismiss via backdrop click (and verify body scroll lock toggles cleanly)
    fireEvent.click(screen.getByLabelText('Open navigation menu'));
    expect(ctxRef!.isMobileNavOpen).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    const backdrop = screen.getByTestId('mobile-nav-backdrop');
    fireEvent.click(backdrop);
    expect(ctxRef!.isMobileNavOpen).toBe(false);
    expect(document.body.style.overflow).toBe('');

    // Reopen and dismiss via Escape key
    fireEvent.click(screen.getByLabelText('Open navigation menu'));
    expect(ctxRef!.isMobileNavOpen).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(ctxRef!.isMobileNavOpen).toBe(false);

    // Reopen and dismiss via in-drawer close button
    fireEvent.click(screen.getByLabelText('Open navigation menu'));
    expect(ctxRef!.isMobileNavOpen).toBe(true);
    fireEvent.click(screen.getByLabelText('Close navigation drawer'));
    expect(ctxRef!.isMobileNavOpen).toBe(false);
  });

  it('navigates primary views and toggles More drawer from MobileBottomNav', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <Sidebar />
        <MobileBottomNav />
      </StudyProvider>
    );

    const nav = screen.getByRole('navigation', { name: 'Mobile Quick Navigation' });
    expect(nav).toBeDefined();

    // Switch through primary tabs
    fireEvent.click(screen.getByRole('button', { name: 'Patterns' }));
    expect(ctxRef!.activeView).toBe('patterns');
    expect(screen.getByRole('button', { name: 'Patterns' }).getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Trade-Offs' }));
    expect(ctxRef!.activeView).toBe('tradeoffs');

    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(ctxRef!.activeView).toBe('practice');

    // Open More drawer and verify aria-expanded & preserved aria-current
    const moreBtn = screen.getByLabelText('Open all modules menu');
    expect(moreBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(moreBtn);
    expect(ctxRef!.isMobileNavOpen).toBe(true);
    expect(screen.getByLabelText('Close all modules menu').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Practice' }).getAttribute('aria-current')).toBe('page');

    // Navigating to a primary tab closes the mobile drawer
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(ctxRef!.activeView).toBe('dashboard');
    expect(ctxRef!.isMobileNavOpen).toBe(false);

    // Mobile drawer footer actions (Pinned & Reset)
    fireEvent.click(screen.getByLabelText('Open all modules menu'));
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(ctxRef!.isMobileNavOpen).toBe(false);
    confirmSpy.mockRestore();

    // Navigating to drawer-hosted view highlights More button
    act(() => {
      ctxRef!.setActiveView('matrices');
    });
    expect(screen.getByLabelText('Open all modules menu').className).toContain('text-indigo-300');
  });

  it('closes CommandPalette via the mobile Close search button and manages body scroll lock', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    render(
      <StudyProvider>
        <Probe />
        <CommandPalette />
      </StudyProvider>
    );

    act(() => {
      ctxRef!.setCommandPaletteOpen(true);
    });
    expect(ctxRef!.isCommandPaletteOpen).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    const modalPanel = screen.getByRole('dialog').firstElementChild!;
    fireEvent.keyDown(modalPanel, { key: 'Tab' });
    fireEvent.keyDown(modalPanel, { key: 'Tab', shiftKey: true });

    const mobileCloseBtn = screen.getByLabelText('Close search');
    fireEvent.click(mobileCloseBtn);
    expect(ctxRef!.isCommandPaletteOpen).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });
});
