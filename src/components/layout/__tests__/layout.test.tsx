import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Navbar } from '../Navbar';
import { Sidebar } from '../Sidebar';
import { MobileBottomNav } from '../MobileBottomNav';
import { CommandPalette } from '../CommandPalette';
import { StudyProvider, useStudy } from '../../../context/StudyContext';
import { CASE_STUDIES } from '../../../data/caseStudies';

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

  it('covers Navbar quiz badge, Sidebar timers/resize/full-mastery/mobile footer, and CommandPalette full interactions', () => {
    vi.useFakeTimers();
    const originalWidth = window.innerWidth;
    let ctxRef: ReturnType<typeof useStudy>;
    const Probe: React.FC = () => {
      ctxRef = useStudy();
      return null;
    };

    try {
      render(
        <StudyProvider>
          <Probe />
          <Navbar />
          <Sidebar />
          <CommandPalette />
        </StudyProvider>
      );

      // Seed quiz history, custom topics (with and without tags), bookmarks, mastered & learning states
      act(() => {
        ctxRef!.recordQuizResult(4, 5, 'mixed');
        ctxRef!.addCustomTopic({
          title: 'Custom Vector Search',
          category: 'AI Infra',
          summary: 'HNSW index architecture',
          tags: ['hnsw'],
          domain: 'patterns',
          keyTakeaways: [],
          architecturalNotes: '',
        });
        ctxRef!.addCustomTopic({
          title: 'Untagged Custom Topic',
          category: 'Misc',
          summary: 'No tags field',
          tags: undefined as unknown as string[],
          domain: 'patterns',
          keyTakeaways: [],
          architecturalNotes: '',
        });
        // Mark all Case Studies mastered to cover Sidebar 100%-complete badge branch
        CASE_STUDIES.forEach((c) => ctxRef!.setItemMastery(c.id, 'mastered'));
      });

      act(() => {
        const [firstCustom, secondCustom] = ctxRef!.customTopics;
        ctxRef!.toggleBookmark(firstCustom.id);
        ctxRef!.setItemMastery(firstCustom.id, 'mastered');
        ctxRef!.setItemMastery(secondCustom.id, 'learning');
      });

      // Navbar quiz trophy badge renders
      expect(screen.getByTitle('Practice Flashcards & Architectural Quizzes').textContent).toContain('1');

      // Open mobile sidebar drawer, run focus timer, test non-Escape key, resize <1024 and >=1024
      fireEvent.click(screen.getByLabelText('Open navigation menu'));
      act(() => {
        vi.advanceTimersByTime(30);
      });
      fireEvent.keyDown(window, { key: 'a' });
      expect(ctxRef!.isMobileNavOpen).toBe(true);

      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 800 });
      fireEvent(window, new Event('resize'));
      expect(ctxRef!.isMobileNavOpen).toBe(true);

      // Test mobile footer Pinned button & Reset cancel branch
      fireEvent.click(screen.getByRole('button', { name: /1 Pinned/i }));
      expect(ctxRef!.activeView).toBe('dashboard');
      expect(ctxRef!.isMobileNavOpen).toBe(false);

      fireEvent.click(screen.getByLabelText('Open navigation menu'));
      const confirmCancel = vi.spyOn(window, 'confirm').mockReturnValue(false);
      fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));
      expect(confirmCancel).toHaveBeenCalled();
      expect(ctxRef!.isMobileNavOpen).toBe(true);
      confirmCancel.mockRestore();

      // Resize >= 1024 auto-closes drawer
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 });
      fireEvent(window, new Event('resize'));
      expect(ctxRef!.isMobileNavOpen).toBe(false);

      // Open CommandPalette, flush focus timer, test Custom/Packs filter, hover, click, Tab wrap, and empty arrows/Enter
      act(() => {
        ctxRef!.setCommandPaletteOpen(true);
      });
      act(() => {
        vi.advanceTimersByTime(30);
      });

      // Custom/Packs filter pill & status icons
      fireEvent.click(screen.getByRole('button', { name: /Custom \/ Packs \(2\)/i }));
      const options = screen.getAllByRole('option');
      expect(options.length).toBe(2);

      // Focus trap: Shift+Tab on first focusable wraps to last; Tab on last wraps to first
      const modalPanel = screen.getByRole('dialog').firstElementChild as HTMLElement;
      const focusable = Array.from(
        modalPanel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      );
      focusable[0].focus();
      fireEvent.keyDown(modalPanel, { key: 'Tab', shiftKey: true });
      expect(document.activeElement).toBe(focusable[focusable.length - 1]);

      focusable[focusable.length - 1].focus();
      fireEvent.keyDown(modalPanel, { key: 'Tab' });
      expect(document.activeElement).toBe(focusable[0]);

      // Non-edge Tab does not preventDefault
      if (focusable.length > 2) {
        focusable[1].focus();
        fireEvent.keyDown(modalPanel, { key: 'Tab' });
      }

      // Hover and click an option
      fireEvent.mouseEnter(options[1]);
      fireEvent.click(options[1]);
      expect(ctxRef!.isCommandPaletteOpen).toBe(false);
      expect(ctxRef!.activeView).toBe('studio');

      // Reopen, search empty results, and exercise ArrowDown / ArrowUp / Enter on empty list
      act(() => {
        ctxRef!.setCommandPaletteOpen(true);
      });
      const input = screen.getByLabelText('Search curriculum topics');
      fireEvent.change(input, { target: { value: 'zzz-no-match-anywhere' } });
      const panel2 = screen.getByRole('dialog').firstElementChild as HTMLElement;
      fireEvent.keyDown(panel2, { key: 'ArrowDown' });
      fireEvent.keyDown(panel2, { key: 'ArrowUp' });
      fireEvent.keyDown(panel2, { key: 'Enter' });
      expect(ctxRef!.isCommandPaletteOpen).toBe(true);
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalWidth,
      });
      vi.useRealTimers();
    }
  });
});
