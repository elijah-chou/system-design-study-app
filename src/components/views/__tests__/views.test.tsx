import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { StudyProvider, useStudy } from '../../../context/StudyContext';
import { DashboardView } from '../DashboardView';
import { PatternsCatalogView } from '../PatternsCatalogView';
import { TradeoffsExplorerView } from '../TradeoffsExplorerView';
import { MatrixComparisonView } from '../MatrixComparisonView';
import { CaseStudiesView } from '../CaseStudiesView';
import { ActiveRecallView } from '../ActiveRecallView';
import { ContentStudioView } from '../ContentStudioView';
import { SOFTWARE_PATTERNS } from '../../../data/softwarePatterns';
import { SYSTEM_TRADEOFFS } from '../../../data/systemTradeoffs';

const ContextSeeder: React.FC<{
  onInit?: (ctx: ReturnType<typeof useStudy>) => void;
}> = ({ onInit }) => {
  const ctx = useStudy();
  React.useEffect(() => {
    onInit?.(ctx);
  }, []);
  return null;
};

describe('DashboardView Component', () => {
  it('handles recommendations, shuffling, mastery toggles, backup actions, and quick launches', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    render(
      <StudyProvider>
        <ContextSeeder onInit={(c) => (ctxRef = c)} />
        <DashboardView />
      </StudyProvider>
    );

    // Shuffle recommendation
    const shuffleBtn = screen.getByText(/Shuffle/i);
    fireEvent.click(shuffleBtn);

    // Launch Deep Dive button
    const launchBtn = screen.getByText(/Launch Deep Dive/i);
    fireEvent.click(launchBtn);

    // Toggle mastery from recommendation card
    const markBtn = screen.getByRole('button', { name: /Mark Mastered|Mark Learning/i });
    fireEvent.click(markBtn);

    // Interactive Labs quick launch buttons
    const labButtons = screen.getAllByRole('button');
    labButtons.forEach((b) => {
      if (b.textContent?.includes('Lab') || b.textContent?.includes('Radar')) {
        fireEvent.click(b);
      }
    });

    // Module cards clicks
    const moduleCards = screen.getAllByText(/Open Module/i);
    moduleCards.forEach((c) => fireEvent.click(c));

    // Active Recall card click
    const startPractice = screen.getByText(/Start Practice Session/i);
    fireEvent.click(startPractice);

    // Content Studio banner button
    const studioBtn = screen.getByText(/Open Content Studio/i);
    fireEvent.click(studioBtn);

    // Backup actions: copy, download, toggle restore, import
    const copySpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const copyBackupBtn = screen.queryByText(/Copy JSON/i) || screen.queryByTitle(/Copy/i);
    if (copyBackupBtn) fireEvent.click(copyBackupBtn);

    const toggleRestoreBtn = screen.getByText(/Import JSON|Hide Restore/i);
    fireEvent.click(toggleRestoreBtn);

    const textarea = screen.getByPlaceholderText(/Paste exported study state/i);
    fireEvent.change(textarea, { target: { value: '{"invalid": "json"' } });
    const restoreBtn = screen.queryByText(/Restore Progress|Import/i);
    if (restoreBtn) fireEvent.click(restoreBtn);

    fireEvent.change(textarea, { target: { value: JSON.stringify({ mastery: {}, bookmarks: [] }) } });
    if (restoreBtn) fireEvent.click(restoreBtn);

    copySpy.mockRestore();
  });
});

describe('PatternsCatalogView Component', () => {
  it('switches between tabs, filters by search, and changes code views', () => {
    render(
      <StudyProvider>
        <PatternsCatalogView />
      </StudyProvider>
    );

    // Switch between GoF, Distributed, and Pattern Labs tabs
    const distTab = screen.getByText(/Distributed & Cloud Patterns/i);
    fireEvent.click(distTab);

    const labsTab = screen.getByText(/Interactive Pattern Labs/i);
    fireEvent.click(labsTab);

    const gofTab = screen.getByText(/Classic Software Patterns \(GoF\)/i);
    fireEvent.click(gofTab);

    // Filter by search
    const searchInputs = screen.getAllByPlaceholderText(/Search/i);
    if (searchInputs[0]) {
      fireEvent.change(searchInputs[0], { target: { value: 'builder' } });
      fireEvent.change(searchInputs[0], { target: { value: '' } });
    }

    // Code comparison modes (Side-by-side, Before, After)
    const sideBySideBtn = screen.queryByText(/Side-by-Side/i);
    if (sideBySideBtn) fireEvent.click(sideBySideBtn);

    const beforeBtn = screen.queryByText(/Before \(Anti-Pattern\)/i);
    if (beforeBtn) fireEvent.click(beforeBtn);

    const afterBtn = screen.queryByText(/After \(Idiomatic Pattern\)/i);
    if (afterBtn) fireEvent.click(afterBtn);

    // Toggle bookmark and mastery
    const bookmarkBtn = screen.queryByTitle(/Bookmark/i);
    if (bookmarkBtn) fireEvent.click(bookmarkBtn);

    // Test note input
    const noteArea = screen.queryByPlaceholderText(/Write your own architectural notes/i);
    if (noteArea) fireEvent.change(noteArea, { target: { value: 'Test personal note' } });
  });
});

describe('TradeoffsExplorerView Component', () => {
  it('selects topics, changes filters, and writes notes', () => {
    render(
      <StudyProvider>
        <TradeoffsExplorerView />
      </StudyProvider>
    );

    // Search filter
    const searchInput = screen.getByPlaceholderText(/Filter trade-offs/i);
    fireEvent.change(searchInput, { target: { value: 'cap' } });
    fireEvent.change(searchInput, { target: { value: '' } });

    // Category pills
    const allButtons = screen.getAllByRole('button');
    allButtons.forEach((b) => {
      if (b.textContent?.includes('Theorems') || b.textContent?.includes('Storage')) {
        fireEvent.click(b);
      }
    });

    // Copy interview defense template
    const copySpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const copyDefenseBtn = screen.queryByText(/Copy Defense/i);
    if (copyDefenseBtn) fireEvent.click(copyDefenseBtn);
    copySpy.mockRestore();

    // Notes
    const noteArea = screen.queryByPlaceholderText(/Write your own architectural notes/i);
    if (noteArea) fireEvent.change(noteArea, { target: { value: 'CAP theorem defense note' } });
  });
});

describe('MatrixComparisonView Component', () => {
  it('switches modes between Table, 1v1 Diff, and Decision Wizard', () => {
    render(
      <StudyProvider>
        <MatrixComparisonView />
      </StudyProvider>
    );

    // Switch to 1v1 Head-to-Head Diff Mode
    const diffModeBtn = screen.getByRole('button', { name: /1v1 Head-to-Head Diff/i });
    fireEvent.click(diffModeBtn);

    // Switch contender selects in 1v1 Diff
    const selects = screen.getAllByRole('combobox');
    if (selects[0]) fireEvent.change(selects[0], { target: { value: 'mongodb' } });
    if (selects[1]) fireEvent.change(selects[1], { target: { value: 'cassandra' } });

    // Switch to Decision Wizard Mode
    const wizardModeBtn = screen.getByRole('button', { name: /Workload Decision Wizard/i });
    fireEvent.click(wizardModeBtn);

    // Click scenario items
    const scenarios = screen.getAllByText(/Scenario #/i);
    scenarios.forEach((s) => fireEvent.click(s));

    // Switch back to Full Matrix Mode
    const tableModeBtn = screen.getByRole('button', { name: /Full Multi-Column Matrix/i });
    fireEvent.click(tableModeBtn);
  });
});

describe('CaseStudiesView Component', () => {
  it('navigates walkthrough steps, controls 45m interview timer, adjusts scale sliders, and checks rubric', () => {
    render(
      <StudyProvider>
        <CaseStudiesView />
      </StudyProvider>
    );

    // 45m Timer start / pause / reset
    const startTimerBtn = screen.getByRole('button', { name: /Start 45:00|Pause|Resume/i });
    fireEvent.click(startTimerBtn);
    fireEvent.click(startTimerBtn); // Pause

    const resetTimerBtn = screen.getByTitle(/Reset 45:00 Timer/i);
    fireEvent.click(resetTimerBtn);

    // Jump timer phases
    ['0–5m', '5–15m', '15–35m', '35–45m'].forEach((phase) => {
      const phaseBtn = screen.queryByTitle(new RegExp(phase, 'i'));
      if (phaseBtn) fireEvent.click(phaseBtn);
    });

    // Staff rubric drawer toggle & check items
    const rubricToggle = screen.getByText(/Staff Rubric/i);
    fireEvent.click(rubricToggle);

    const rubricButtons = screen.getAllByText(/Clarified functional|Drew end-to-end|Computed Average/i);
    rubricButtons.forEach((rb) => fireEvent.click(rb));

    const clearRubric = screen.queryByText(/Clear Rubric Checks/i);
    if (clearRubric) fireEvent.click(clearRubric);

    // Step-by-Step walkthrough tabs
    ['4. Staff Deep Dives & Notes', '3. Read / Write Lifecycles', '2. Architecture Topology', '1. Requirements & Scale Math'].forEach((step) => {
      const stepBtn = screen.queryByText(new RegExp(step, 'i'));
      if (stepBtn) fireEvent.click(stepBtn);
    });

    // Reset Scale defaults
    const resetScaleBtn = screen.queryByText(/Reset Defaults/i);
    if (resetScaleBtn) fireEvent.click(resetScaleBtn);

    // Adjust scale sliders
    const sliders = screen.getAllByRole('slider');
    sliders.forEach((s) => fireEvent.change(s, { target: { value: '50' } }));

    // Switch case studies
    const caseStudyButtons = screen.getAllByRole('button');
    caseStudyButtons.forEach((b) => {
      if (b.textContent?.includes('Rate Limiter') || b.textContent?.includes('Chat')) {
        fireEvent.click(b);
      }
    });

    // Write interview notes
    const noteArea = screen.queryByPlaceholderText(/Write your key takeaway numbers/i);
    if (noteArea) fireEvent.change(noteArea, { target: { value: 'Rate limiter redis lua notes' } });
  });
});

describe('ActiveRecallView Component', () => {
  it('flips flashcards, self-grades with buttons and keys, takes quizzes, and toggles cheatsheet', () => {
    let ctxRef: ReturnType<typeof useStudy>;
    render(
      <StudyProvider>
        <ContextSeeder onInit={(c) => (ctxRef = c)} />
        <ActiveRecallView />
      </StudyProvider>
    );

    // Toggle Latency Cheat Sheet drawer
    const cheatSheetBtn = screen.getByText(/Latency & Capacity Cheat Sheet/i);
    fireEvent.click(cheatSheetBtn);
    fireEvent.click(cheatSheetBtn);

    // Flip flashcard via click and Space key
    const flipBtn = screen.queryByText(/Click or press Space to flip/i);
    if (flipBtn) fireEvent.click(flipBtn);

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });

    // Arrow navigation
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });

    // Confidence ratings (Again 1, Hard 2, Good 3, Easy 4)
    ['Again', 'Hard', 'Good', 'Easy'].forEach((rating, idx) => {
      const rateBtn = screen.queryAllByText(new RegExp(rating, 'i')).find((el) => el.closest('button'));
      if (rateBtn) fireEvent.click(rateBtn);
      fireEvent.keyDown(window, { key: String(idx + 1) });
    });

    // Flashcard category and box filters
    const filterPills = screen.getAllByRole('button');
    filterPills.forEach((p) => {
      if (p.textContent?.includes('Due') || p.textContent?.includes('All Cards') || p.textContent?.includes('Mastered')) {
        fireEvent.click(p);
      }
    });

    // Switch to Quiz Tab
    const quizTab = screen.getByText(/Scenario & Anti-Pattern Quiz/i);
    fireEvent.click(quizTab);

    // Answer quiz options & navigate questions
    const qButtons = screen.getAllByRole('button');
    qButtons.forEach((b) => {
      if (b.textContent?.match(/^#\d+$/)) {
        fireEvent.click(b);
      }
    });

    for (let i = 0; i < 4; i++) {
      fireEvent.keyDown(window, { key: String(i + 1) });
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    }

    // Save quiz attempt
    const saveBtn = screen.queryByText(/Save Attempt/i);
    if (saveBtn) fireEvent.click(saveBtn);
  });
});

describe('ContentStudioView Component', () => {
  it('installs packs, inspects JSON, authors topics/flashcards, and handles exports', () => {
    render(
      <StudyProvider>
        <ContentStudioView />
      </StudyProvider>
    );

    // Tab 1: Install Pack & Inspect Pack JSON
    const inspectButtons = screen.getAllByTitle(/Inspect Pack JSON/i);
    if (inspectButtons[0]) fireEvent.click(inspectButtons[0]);

    const installButtons = screen.getAllByText(/Install Pack|Re-Sync Pack/i);
    if (installButtons[0]) fireEvent.click(installButtons[0]);

    // Tab 2: Installed & Custom Library
    const libraryTab = screen.getByText(/Installed & Custom Library/i);
    fireEvent.click(libraryTab);

    // Tab 3: Author Custom Topic & Flashcard
    const authorTab = screen.getByText(/3\. Author Topic \/ Flashcard/i);
    fireEvent.click(authorTab);

    // Fill and submit custom topic form
    const topicTitleInput = screen.getByPlaceholderText(/Topic Title/i);
    fireEvent.change(topicTitleInput, { target: { value: 'Test Custom Topic' } });
    const summaryInput = screen.getByPlaceholderText(/Core architectural summary/i);
    fireEvent.change(summaryInput, { target: { value: 'Custom topic summary for testing' } });
    const saveTopicBtn = screen.getByText(/Save Topic to Curriculum/i);
    fireEvent.click(saveTopicBtn);

    // Fill and submit custom flashcard form
    const fcFrontInput = screen.getByPlaceholderText(/Front Question/i);
    fireEvent.change(fcFrontInput, { target: { value: 'What is Read-Repair?' } });
    const fcBackInput = screen.getByPlaceholderText(/Back Answer/i);
    fireEvent.change(fcBackInput, { target: { value: 'Background replica sync mechanism.' } });
    const saveFcBtn = screen.getByText(/Add Flashcard to Leitner Deck/i);
    fireEvent.click(saveFcBtn);

    // Tab 4: JSON Pack Import/Export
    const importTab = screen.getByText(/4\. JSON Pack Sync & CLI Guide/i);
    fireEvent.click(importTab);

    const exportBtn = screen.getByText(/Export Custom Pack/i);
    fireEvent.click(exportBtn);

    const jsonTextarea = screen.getByPlaceholderText(/team-pack-1/i);
    fireEvent.change(jsonTextarea, {
      target: {
        value: JSON.stringify({
          packId: 'test-pack',
          title: 'Test Pack',
          topics: [],
          flashcards: [],
        }),
      },
    });
    const mergeBtn = screen.getByText(/Merge JSON Content Pack/i);
    fireEvent.click(mergeBtn);

    // Switch back to Library and delete authored items
    fireEvent.click(libraryTab);
    const deleteBtns = screen.queryAllByTitle(/Delete/i);
    deleteBtns.forEach((db) => fireEvent.click(db));
  });
});

describe('Enhancement Regression & Feature Tests', () => {
  it('ActiveRecallView keeps valid card index without skipping when grading out of Due filter and supports Shuffle', () => {
    render(
      <StudyProvider>
        <ActiveRecallView />
      </StudyProvider>
    );

    // Filter to Due / Box 1-2
    fireEvent.click(screen.getByRole('button', { name: /Due \/ Box 1–2/i }));
    const getCounterText = () =>
      screen.getByText((_, el) => el?.tagName === 'SPAN' && /^Card \d+ of \d+/.test(el.textContent ?? ''))
        .textContent ?? '';
    const initialCounter = getCounterText();
    expect(initialCounter).toMatch(/^Card 1 of 27/);

    // Flip via keyboard Enter on card container
    const cardButton = screen.getByRole('button', { name: /Flashcard question/i });
    fireEvent.keyDown(cardButton, { key: 'Enter' });
    expect(screen.getByText(/Architectural Breakdown/i)).toBeDefined();

    // Grade Easy (+2 boxes -> box 3, exits Due filter). Card index must stay at Card 1 of 26, not skip to Card 2!
    const easyBtn = screen.getByRole('button', { name: /Easy \[4\]/i });
    fireEvent.click(easyBtn);
    expect(getCounterText()).toMatch(/^Card 1 of 26/);

    // Shuffle and restore default order
    const shuffleBtn = screen.getByLabelText('Shuffle flashcard deck');
    fireEvent.click(shuffleBtn);
    expect(screen.getByText(/Default Order/i)).toBeDefined();
    fireEvent.click(screen.getByText(/Default Order/i));
    expect(screen.queryByText(/Default Order/i)).toBeNull();
  });

  it('PatternsCatalogView renders clickable Related Design Patterns, copies code, and resets empty search', async () => {
    const copySpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(
      <StudyProvider>
        <PatternsCatalogView />
      </StudyProvider>
    );

    expect(screen.getByText(/Related Design Patterns/i)).toBeDefined();
    const copyBadBtn = screen.getByLabelText('Copy anti-pattern code');
    await act(async () => {
      fireEvent.click(copyBadBtn);
    });
    const copyGoodBtn = screen.getByLabelText('Copy idiomatic pattern code');
    await act(async () => {
      fireEvent.click(copyGoodBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Copied')).toBeDefined();

    // Click a related pattern pill to navigate directly to it
    const relatedSection = screen.getByText(/Related Design Patterns/i).parentElement!;
    const relatedBtn = relatedSection.querySelector('button')!;
    fireEvent.click(relatedBtn);

    // Toggle Notes drawer open, edit, and close
    fireEvent.click(screen.getByRole('button', { name: /Add Note|Edit Study Notes/i }));
    const noteBox = screen.getByPlaceholderText(/Jot down key talking points/i);
    fireEvent.change(noteBox, { target: { value: 'Factory note' } });
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Switch to Distributed tab and copy reference snippet
    fireEvent.click(screen.getByText(/Distributed & Cloud Patterns/i));
    const copyDistBtn = screen.getByLabelText('Copy reference snippet');
    await act(async () => {
      fireEvent.click(copyDistBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(3);

    // Trigger empty search state, use Clear Search button, and Reset Filters
    const searchInput = screen.getByLabelText('Search patterns') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    expect(screen.getByText(/No patterns match your current filter criteria/i)).toBeDefined();
    fireEvent.click(screen.getByLabelText('Clear patterns search'));
    expect(searchInput.value).toBe('');
    fireEvent.change(searchInput, { target: { value: 'zzzz-no-match' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));
    expect(searchInput.value).toBe('');

    copySpy.mockRestore();
  });

  it('DashboardView restores valid and invalid .json backup files, handles clipboard failures, and manages bookmarks', async () => {
    render(
      <StudyProvider>
        <ContextSeeder
          onInit={(c) => {
            c.toggleBookmark('cap-pacelc');
          }}
        />
        <DashboardView />
      </StudyProvider>
    );

    // Bookmarked Study Queue item renders and can be navigated or removed
    const removeBookmarkBtn = screen.getByLabelText(/Remove .* from bookmarks/i);
    fireEvent.click(removeBookmarkBtn);

    // Download backup trigger
    fireEvent.click(screen.getByRole('button', { name: /Download \.JSON/i }));

    // Clipboard rejection shows error banner gracefully
    const rejectSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValue(new Error('denied'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy JSON/i }));
    });
    expect(screen.getByText(/Could not copy to clipboard/i)).toBeDefined();
    rejectSpy.mockRestore();

    // Open Import JSON panel and test .JSON file upload (valid & invalid)
    fireEvent.click(screen.getByRole('button', { name: /Import JSON/i }));
    const uploadBtn = screen.getByRole('button', { name: /Upload \.JSON/i });
    fireEvent.click(uploadBtn);

    const fileInput = screen.getByLabelText('Upload backup JSON file') as HTMLInputElement;
    const validFile = new File(
      [JSON.stringify({ mastery: { 'cap-pacelc': 'mastered' }, bookmarks: ['cap-pacelc'] })],
      'backup.json',
      { type: 'application/json' }
    );
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    await waitFor(() => {
      expect(screen.getByText(/Restored study state from "backup\.json"!/i)).toBeDefined();
      expect(JSON.parse(localStorage.getItem('sysdesign_study_state_v1')!).mastery['cap-pacelc']).toBe('mastered');
    });

    const invalidFile = new File(['not-json'], 'bad.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });
    await waitFor(() => {
      expect(screen.getByText(/is not a valid SysDesign Atlas backup JSON/i)).toBeDefined();
    });
  });

  it('CaseStudiesView persists Staff Rubric checks across remounts', () => {
    const first = render(
      <StudyProvider>
        <CaseStudiesView />
      </StudyProvider>
    );

    fireEvent.click(screen.getByText(/Staff Rubric \(0\/6\)/i));
    fireEvent.click(screen.getByText(/Clarified functional scope/i));
    expect(screen.getByText(/Staff Rubric \(1\/6\)/i)).toBeDefined();
    first.unmount();

    render(
      <StudyProvider>
        <CaseStudiesView />
      </StudyProvider>
    );
    expect(screen.getByText(/Staff Rubric \(1\/6\)/i)).toBeDefined();
  });

  it('TradeoffsExplorerView and MatrixComparisonView show empty states with clear/reset controls', async () => {
    const copySpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const { unmount } = render(
      <StudyProvider>
        <TradeoffsExplorerView />
      </StudyProvider>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copy Script/i }));
    });
    expect(copySpy).toHaveBeenCalledTimes(1);

    const tradeoffSearch = screen.getByLabelText('Filter trade-offs') as HTMLInputElement;
    fireEvent.change(tradeoffSearch, { target: { value: 'zzzz-nonexistent' } });
    expect(screen.getByText(/No trade-off topics match your current filter criteria/i)).toBeDefined();
    fireEvent.click(screen.getByLabelText('Clear trade-offs search'));
    expect(tradeoffSearch.value).toBe('');
    fireEvent.change(tradeoffSearch, { target: { value: 'zzzz-nonexistent' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));
    expect(tradeoffSearch.value).toBe('');
    copySpy.mockRestore();
    unmount();

    render(
      <StudyProvider>
        <MatrixComparisonView />
      </StudyProvider>
    );
    const matrixSearch = screen.getByLabelText('Filter matrix dimensions') as HTMLInputElement;
    fireEvent.change(matrixSearch, { target: { value: 'zzzz-nonexistent' } });
    expect(screen.getByText(/No matrix dimensions match/i)).toBeDefined();
    fireEvent.click(screen.getByLabelText('Clear dimension filter'));
    expect(matrixSearch.value).toBe('');
    fireEvent.change(matrixSearch, { target: { value: 'zzzz-nonexistent' } });
    fireEvent.click(screen.getByRole('button', { name: /Clear Filter/i }));
    expect(matrixSearch.value).toBe('');
  });

  it('PatternsCatalogView and TradeoffsExplorerView support mobile roster toggle, Prev/Next steppers, and narrow-viewport scroll-to-detail', () => {
    const originalWidth = window.innerWidth;
    const scrollIntoViewSpy = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });

    try {
      const patternsView = render(
        <StudyProvider>
          <PatternsCatalogView />
        </StudyProvider>
      );

      // Toggle mobile pattern roster closed and back open
      const patternToggle = screen.getByRole('button', { name: /Pattern Roster/i });
      expect(patternToggle.getAttribute('aria-expanded')).toBe('true');
      fireEvent.click(patternToggle);
      expect(patternToggle.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(patternToggle);
      expect(patternToggle.getAttribute('aria-expanded')).toBe('true');

      // Use mobile Prev/Next steppers on GoF tab and confirm active pattern advances
      fireEvent.click(screen.getByLabelText('Next pattern'));
      expect(patternToggle.textContent).toContain(SOFTWARE_PATTERNS[1].title);
      fireEvent.click(screen.getByLabelText('Previous pattern'));
      expect(patternToggle.textContent).toContain(SOFTWARE_PATTERNS[0].title);

      // Selecting a pattern on mobile viewport scrolls smoothly to detail workspace
      const secondPatternBtn = screen
        .getAllByText(SOFTWARE_PATTERNS[1].title)
        .find((el) => el.closest('button'))!
        .closest('button')!;
      fireEvent.click(secondPatternBtn);
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

      // Switch to Distributed tab and verify Prev/Next steppers and responsive tables
      fireEvent.click(screen.getByText(/Distributed & Cloud Patterns/i));
      fireEvent.click(screen.getByLabelText('Next pattern'));
      fireEvent.click(screen.getByLabelText('Previous pattern'));
      expect(
        screen.getByRole('region', { name: /Edge-case failure modes and mitigations/i })
      ).toBeDefined();
      patternsView.unmount();

      scrollIntoViewSpy.mockClear();
      render(
        <StudyProvider>
          <TradeoffsExplorerView />
        </StudyProvider>
      );

      const tradeoffToggle = screen.getByRole('button', { name: /Trade-Off Topics/i });
      expect(tradeoffToggle.getAttribute('aria-expanded')).toBe('true');
      fireEvent.click(tradeoffToggle);
      expect(tradeoffToggle.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(tradeoffToggle);
      expect(tradeoffToggle.getAttribute('aria-expanded')).toBe('true');

      // Selecting a topic on mobile viewport scrolls smoothly to detail workspace
      const secondTopicBtn = screen
        .getAllByText(SYSTEM_TRADEOFFS[1].title)
        .find((el) => el.closest('button'))!
        .closest('button')!;
      fireEvent.click(secondTopicBtn);
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

      fireEvent.click(screen.getByLabelText('Next trade-off topic'));
      expect(tradeoffToggle.textContent).toContain(SYSTEM_TRADEOFFS[2].title);
      fireEvent.click(screen.getByLabelText('Previous trade-off topic'));
      expect(tradeoffToggle.textContent).toContain(SYSTEM_TRADEOFFS[1].title);
      expect(
        screen.getByRole('region', { name: /Production failure modes and engineering mitigations/i })
      ).toBeDefined();
    } finally {
      scrollIntoViewSpy.mockRestore();
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalWidth,
      });
    }
  });

  it('MatrixComparisonView provides keyboard-scrollable table region and 1v1 Mobile Diff shortcut', () => {
    render(
      <StudyProvider>
        <MatrixComparisonView />
      </StudyProvider>
    );

    const matrixRegion = screen.getByRole('region', { name: /Comparison Matrix/i });
    expect(matrixRegion.getAttribute('tabindex')).toBe('0');

    const mobileDiffBtn = screen.getByRole('button', { name: /1v1 Mobile Diff/i });
    fireEvent.click(mobileDiffBtn);
    expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
  });

  it('ActiveRecallView supports touch swipe left/right navigation without stale click suppression', () => {
    let now = 1000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      render(
        <StudyProvider>
          <ActiveRecallView />
        </StudyProvider>
      );

      const getCounterText = () =>
        screen.getByText((_, el) => el?.tagName === 'SPAN' && /^Card \d+ of \d+/.test(el.textContent ?? ''))
          .textContent ?? '';
      expect(getCounterText()).toMatch(/^Card 1 of /);

      const card = screen.getByRole('button', { name: /Flashcard question/i });

      // Swipe left -> next card (Card 2), and trailing synthetic click within 400ms does NOT flip
      fireEvent.touchStart(card, { touches: [{ clientX: 250, clientY: 120 }] });
      fireEvent.touchEnd(card, { changedTouches: [{ clientX: 120, clientY: 125 }] });
      now += 50;
      fireEvent.click(card);
      expect(getCounterText()).toMatch(/^Card 2 of /);
      expect(screen.queryByText(/Architectural Breakdown/i)).toBeNull();

      // Swipe right -> previous card (Card 1), followed by click AFTER 400ms (no trailing synthetic click) STILL flips
      fireEvent.touchStart(card, { touches: [{ clientX: 100, clientY: 120 }] });
      fireEvent.touchEnd(card, { changedTouches: [{ clientX: 230, clientY: 122 }] });
      expect(getCounterText()).toMatch(/^Card 1 of /);

      // Interrupted touch (touchCancel) cleanly resets gesture state
      fireEvent.touchStart(card, { touches: [{ clientX: 240, clientY: 120 }] });
      fireEvent.touchCancel(card);
      fireEvent.touchEnd(card, { changedTouches: [{ clientX: 100, clientY: 120 }] });
      expect(getCounterText()).toMatch(/^Card 1 of /);

      // Click after the 400ms suppression window flips card normally without an intervening touchStart
      now += 500;
      fireEvent.click(card);
      expect(screen.getByText(/Architectural Breakdown/i)).toBeDefined();
    } finally {
      nowSpy.mockRestore();
    }
  });
});
