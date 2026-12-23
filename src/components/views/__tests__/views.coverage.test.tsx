import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { StudyProvider, useStudy } from '../../../context/StudyContext';
import { DashboardView } from '../DashboardView';
import { PatternsCatalogView } from '../PatternsCatalogView';
import { TradeoffsExplorerView } from '../TradeoffsExplorerView';
import { MatrixComparisonView } from '../MatrixComparisonView';
import { CaseStudiesView } from '../CaseStudiesView';
import { ActiveRecallView } from '../ActiveRecallView';
import { ContentStudioView } from '../ContentStudioView';
import { SOFTWARE_PATTERNS } from '../../../data/softwarePatterns';
import { DISTRIBUTED_PATTERNS } from '../../../data/distributedPatterns';
import { SYSTEM_TRADEOFFS } from '../../../data/systemTradeoffs';
import { FRAMEWORK_MATRICES } from '../../../data/frameworkMatrices';
import { CASE_STUDIES } from '../../../data/caseStudies';
import { FLASHCARDS, QUIZ_QUESTIONS } from '../../../data/flashcardsQuizzes';

const Probe: React.FC<{ onCtx: (ctx: ReturnType<typeof useStudy>) => void }> = ({ onCtx }) => {
  const ctx = useStudy();
  onCtx(ctx);
  return null;
};

describe('View Full Branch & Interaction Coverage', () => {
  it('CaseStudiesView covers timer countdown to zero, DAU slider, and Step 4 notes', () => {
    vi.useFakeTimers();
    try {
      render(
        <StudyProvider>
          <CaseStudiesView />
        </StudyProvider>
      );

      // Jump to last phase (35-45m => 600s left), start timer, advance to 0s so interval & auto-stop both fire
      const lastPhaseBtn = screen.getByTitle(/35–45m/i);
      fireEvent.click(lastPhaseBtn);
      const startBtn = screen.getByRole('button', { name: /Start 45:00|Resume/i });
      fireEvent.click(startBtn);

      act(() => {
        vi.advanceTimersByTime(601_000);
      });
      expect(screen.getByText('00:00')).toBeDefined();

      // Switch back to Step 1 and adjust DAU slider explicitly
      fireEvent.click(screen.getByText(/1\. Requirements & Scale Math/i));
      const dauSlider = screen.getByLabelText('Daily Active Users in millions');
      fireEvent.change(dauSlider, { target: { value: '120' } });

      // Step 4 personal notes textarea
      fireEvent.click(screen.getByText(/4\. Staff Deep Dives & Notes/i));
      const notesBox = screen.getByPlaceholderText(/Write your key takeaway numbers/i);
      fireEvent.change(notesBox, { target: { value: 'Distributed ID snowflake notes' } });
      expect((notesBox as HTMLTextAreaElement).value).toBe('Distributed ID snowflake notes');
    } finally {
      vi.useRealTimers();
    }
  });

  it('TradeoffsExplorerView covers clipboard unavailable/reject/timer, badges, and filtered-out stepper', async () => {
    vi.useFakeTimers();
    const originalClipboard = navigator.clipboard;
    let ctxRef!: ReturnType<typeof useStudy>;

    try {
      render(
        <StudyProvider>
          <Probe onCtx={(c) => (ctxRef = c)} />
          <TradeoffsExplorerView />
        </StudyProvider>
      );

      // Seed bookmark, mastered, and learning badges across topics
      act(() => {
        ctxRef.toggleBookmark(SYSTEM_TRADEOFFS[0].id);
        ctxRef.setItemMastery(SYSTEM_TRADEOFFS[0].id, 'mastered');
        ctxRef.setItemMastery(SYSTEM_TRADEOFFS[1].id, 'learning');
      });

      // Double-click Copy Script to hit clearTimeout + timer callback
      const writeSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      const copyBtn = screen.getByRole('button', { name: /Copy Script/i });
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      act(() => {
        vi.advanceTimersByTime(2100);
      });

      // Clipboard rejection branch
      writeSpy.mockRejectedValueOnce(new Error('denied'));
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      writeSpy.mockRestore();

      // Missing clipboard branch
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      fireEvent.click(copyBtn);

      // Select topic 0, then filter category that excludes topic 0 (with >=2 topics) and step Next
      const dataScalingBtn = screen
        .getAllByRole('button')
        .find((b) => b.textContent?.trim() === 'Data Scaling & Storage')!;
      fireEvent.click(dataScalingBtn);
      fireEvent.click(screen.getByLabelText('Next trade-off topic'));
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: originalClipboard,
      });
      vi.useRealTimers();
    }
  });

  it('MatrixComparisonView covers radar contender toggle min-1 guard and personal notes textarea', () => {
    render(
      <StudyProvider>
        <MatrixComparisonView />
      </StudyProvider>
    );

    // Toggle Notes drawer and edit textarea
    fireEvent.click(screen.getByRole('button', { name: /Notes/i }));
    const notesArea = screen.getByPlaceholderText(/Write your custom trade-off mnemonics/i);
    fireEvent.change(notesArea, { target: { value: 'Matrix mnemonic' } });
    expect((notesArea as HTMLTextAreaElement).value).toBe('Matrix mnemonic');

    // Toggle radar contenders off down to 1 (hits min-1 guard), then re-enable one
    const matrix = FRAMEWORK_MATRICES[0];
    matrix.contenders.forEach((c) => {
      const btn = screen
        .getAllByRole('button')
        .find((b) => b.textContent?.trim() === c.name);
      if (btn) fireEvent.click(btn);
    });
    // Click the first contender again to add it back
    const firstBtn = screen
      .getAllByRole('button')
      .find((b) => b.textContent?.trim() === matrix.contenders[0].name);
    if (firstBtn) fireEvent.click(firstBtn);
  });

  it('PatternsCatalogView covers filters, mastery/bookmark toggles, lab deep-links, clipboard edge cases, and stepper fallback', async () => {
    vi.useFakeTimers();
    const originalClipboard = navigator.clipboard;
    let ctxRef!: ReturnType<typeof useStudy>;

    try {
      render(
        <StudyProvider>
          <Probe onCtx={(c) => (ctxRef = c)} />
          <PatternsCatalogView />
        </StudyProvider>
      );

      // Bookmark and cycle mastery statuses (Mastered, Learning, Unstarted)
      fireEvent.click(screen.getByRole('button', { name: /^Bookmark$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Mastered$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Learning$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Unstarted$/i }));

      // Filter GoF patterns by group & difficulty (also exercises activePatternIdx === -1 on stepper!)
      fireEvent.click(screen.getByRole('button', { name: 'Behavioral' }));
      fireEvent.click(screen.getByLabelText('Next pattern'));
      const diffSelect = screen.getByLabelText('Filter patterns by difficulty');
      fireEvent.change(diffSelect, { target: { value: 'Intermediate' } });
      fireEvent.change(diffSelect, { target: { value: 'ALL' } });
      fireEvent.click(screen.getByRole('button', { name: 'All Groups' }));

      // Clipboard timer expiration, rejection, and unavailable clipboard
      const writeSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      const copyBtn = screen.getByLabelText('Copy anti-pattern code');
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      writeSpy.mockRejectedValueOnce(new Error('denied'));
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      writeSpy.mockRestore();

      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      fireEvent.click(copyBtn);

      // Switch to Distributed tab, filter by group & difficulty, launch interactive lab
      fireEvent.click(screen.getByText(/Distributed & Cloud Patterns/i));
      fireEvent.click(screen.getByRole('button', { name: 'Resilience' }));
      fireEvent.change(screen.getByLabelText('Filter patterns by difficulty'), {
        target: { value: 'Advanced' },
      });
      fireEvent.change(screen.getByLabelText('Filter patterns by difficulty'), {
        target: { value: 'ALL' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'All Groups' }));

      // Select a distributed pattern that has simulatorId and launch lab
      const simPattern = DISTRIBUTED_PATTERNS.find((p) => p.simulatorId)!;
      act(() => {
        ctxRef.navigateToItem('patterns', simPattern.id);
      });
      fireEvent.click(screen.getByRole('button', { name: /Launch Interactive Lab/i }));
      // Switch lab inside PatternSimulators to hit onSelectLab callback
      fireEvent.click(screen.getByText(/Rate Limiter Sandbox/i));

      // Deep-link to lab IDs and an unrecognized ID directly via StudyContext
      act(() => {
        ctxRef.navigateToItem('patterns', 'circuit-breaker');
      });
      act(() => {
        ctxRef.navigateToItem('patterns', 'rate-limiter');
      });
      act(() => {
        ctxRef.navigateToItem('patterns', 'consistent-hashing');
      });
      act(() => {
        ctxRef.navigateToItem('patterns', 'nonexistent-pattern-id');
      });
    } finally {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: originalClipboard,
      });
      vi.useRealTimers();
    }
  });

  it('DashboardView covers custom bookmarks navigation, all-mastered pool fallback, backup timers, and FileReader errors', async () => {
    vi.useFakeTimers();
    const originalClipboard = navigator.clipboard;
    const OriginalFileReader = window.FileReader;
    let ctxRef!: ReturnType<typeof useStudy>;

    try {
      render(
        <StudyProvider>
          <Probe onCtx={(c) => (ctxRef = c)} />
          <DashboardView />
        </StudyProvider>
      );

      // Seed custom topic, custom flashcard (plus nullish entry test), flashcard scores, quiz attempts (0 total + normal)
      act(() => {
        ctxRef.addCustomTopic({
          title: 'Custom Raft Study',
          category: 'Consensus',
          summary: 'Raft leader election',
          tags: ['raft'],
          domain: 'tradeoffs',
          keyTakeaways: [],
          architecturalNotes: '',
        });
        ctxRef.addCustomFlashcard({
          category: 'Core Trade-Offs',
          difficulty: 'Advanced',
          front: 'Q',
          back: 'A',
          keyTakeaway: 'K',
          tags: [],
        });
        ctxRef.recordFlashcardReview(FLASHCARDS[0].id, 'easy');
        ctxRef.recordFlashcardReview(FLASHCARDS[0].id, 'easy'); // box 5 (mastered)
        ctxRef.recordQuizResult(4, 5, 'all');
        ctxRef.recordQuizResult(0, 0, 'all');
      });

      act(() => {
        const customId = ctxRef.customTopics[0].id;
        ctxRef.toggleBookmark(customId);
      });

      // Click bookmarked custom topic to navigate
      const bookmarkNavBtn = screen.getByText('Custom Raft Study').closest('button')!;
      fireEvent.click(bookmarkNavBtn);
      expect(ctxRef.activeView).toBe('studio');

      // Mark ALL static curriculum items mastered to exercise pool fallback & "Mark Learning" button
      act(() => {
        [
          ...SOFTWARE_PATTERNS,
          ...DISTRIBUTED_PATTERNS,
          ...SYSTEM_TRADEOFFS,
          ...FRAMEWORK_MATRICES,
          ...CASE_STUDIES,
        ].forEach((item) => ctxRef.setItemMastery(item.id, 'mastered'));
      });
      fireEvent.click(screen.getByRole('button', { name: /Mark Learning/i }));
      fireEvent.click(screen.getByRole('button', { name: /Mark Mastered/i }));

      // Missing clipboard branch + timed message auto-clear
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      fireEvent.click(screen.getByRole('button', { name: /Copy JSON/i }));
      expect(screen.getByText(/Clipboard unavailable/i)).toBeDefined();
      act(() => {
        vi.advanceTimersByTime(3600);
      });
      expect(screen.queryByText(/Clipboard unavailable/i)).toBeNull();

      // Open Import JSON panel: empty text submit (no-op), invalid JSON, valid JSON (including malformed customFlashcards entry)
      fireEvent.click(screen.getByRole('button', { name: /Import JSON/i }));
      const textarea = screen.getByPlaceholderText(/Paste exported study state/i);
      const restoreBtn = screen.getByRole('button', { name: /Restore State from JSON/i });
      fireEvent.change(textarea, { target: { value: '   ' } });
      fireEvent.click(restoreBtn);
      fireEvent.change(textarea, { target: { value: '{bad-json' } });
      fireEvent.click(restoreBtn);
      expect(screen.getByText(/Invalid backup payload/i)).toBeDefined();

      fireEvent.change(textarea, {
        target: {
          value: JSON.stringify({
            mastery: { 'cap-pacelc': 'learning' },
            bookmarks: [],
            customFlashcards: [{}],
          }),
        },
      });
      fireEvent.click(restoreBtn);
      expect(screen.getByText(/Successfully restored study state/i)).toBeDefined();

      // Upload .JSON edge cases: empty files, non-string result, and FileReader error
      const fileInput = screen.getByLabelText('Upload backup JSON file');
      fireEvent.change(fileInput, { target: { files: [] } });

      class MockNonStringReader {
        result: ArrayBuffer | string | null = new ArrayBuffer(4);
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsText() {
          this.onload?.();
        }
      }
      window.FileReader = MockNonStringReader as unknown as typeof FileReader;
      fireEvent.change(fileInput, {
        target: { files: [new File(['{}'], 'binary.json', { type: 'application/json' })] },
      });
      expect(screen.getByText(/is not a valid SysDesign Atlas backup JSON/i)).toBeDefined();

      class MockErrorReader {
        result: string | null = null;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsText() {
          this.onerror?.();
        }
      }
      window.FileReader = MockErrorReader as unknown as typeof FileReader;
      fireEvent.change(fileInput, {
        target: { files: [new File(['{}'], 'unreadable.json', { type: 'application/json' })] },
      });
      expect(screen.getByText(/Failed to read "unreadable\.json"/i)).toBeDefined();
    } finally {
      window.FileReader = OriginalFileReader;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        writable: true,
        value: originalClipboard,
      });
      vi.useRealTimers();
    }
  });

  it('ContentStudioView covers deep-link init/sync, pack inspect toggle, library actions, all form fields, and import errors', () => {
    vi.useFakeTimers();
    let ctxRef!: ReturnType<typeof useStudy>;

    try {
      // Pre-seed localStorage with a custom topic (without difficulty) so ContentStudioView can deep-link into library on mount
      const seededTopic = {
        id: 'seeded-custom-topic',
        title: 'Seeded Topic',
        category: 'Storage',
        summary: 'Summary text',
        tags: ['storage'],
        createdAt: '2026-12-23',
        domain: 'patterns',
        keyTakeaways: ['Takeaway 1'],
        architecturalNotes: 'Staff note',
      };
      localStorage.setItem(
        'sysdesign_study_state_v1',
        JSON.stringify({ customTopics: [seededTopic] })
      );

      // Wrapper that sets selectedItemId before mounting ContentStudioView
      const DeepLinkHarness: React.FC = () => {
        const ctx = useStudy();
        ctxRef = ctx;
        const [mounted, setMounted] = React.useState(false);
        React.useEffect(() => {
          ctx.navigateToItem('studio', 'seeded-custom-topic');
          setMounted(true);
        }, []);
        return mounted ? <ContentStudioView /> : null;
      };

      render(
        <StudyProvider>
          <DeepLinkHarness />
        </StudyProvider>
      );

      // Should open directly on Library tab with Seeded Topic highlighted
      expect(screen.getByText('Seeded Topic')).toBeDefined();

      // Toggle Mark Mastered -> Mastered -> Mark Mastered
      const masteryBtn = screen.getByRole('button', { name: /Mark Mastered/i });
      fireEvent.click(masteryBtn);
      expect(screen.getByRole('button', { name: /^Mastered$/i })).toBeDefined();
      fireEvent.click(screen.getByRole('button', { name: /^Mastered$/i }));

      // Click Practice in Active Recall link
      fireEvent.click(screen.getByRole('button', { name: /Practice in Active Recall/i }));
      expect(ctxRef.activeView).toBe('practice');

      // Clear selectedItemId before clicking + Add Topic so customTopics update stays on Author tab
      act(() => {
        ctxRef.setSelectedItemId(null);
      });
      fireEvent.click(screen.getByRole('button', { name: /\+ Add Topic/i }));

      // Submit empty Topic & Flashcard forms (hits validation early-return guards)
      const forms = document.querySelectorAll('form');
      fireEvent.submit(forms[0]);
      fireEvent.submit(forms[1]);

      // Fill ALL Topic form controls (including empty category fallback, selects, takeaways, notes, tags)
      fireEvent.change(screen.getByPlaceholderText(/Topic Title/i), {
        target: { value: 'Idempotent Ledger' },
      });
      fireEvent.change(screen.getByPlaceholderText(/^Category$/i), {
        target: { value: '   ' },
      });
      const selects = screen.getAllByRole('combobox');
      fireEvent.change(selects[0], { target: { value: 'tradeoffs' } });
      fireEvent.change(selects[1], { target: { value: 'Staff+' } });
      fireEvent.change(screen.getByPlaceholderText(/Core architectural summary/i), {
        target: { value: 'Double-entry ledger design' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Key Takeaways/i), {
        target: { value: 'Line 1\nLine 2' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Staff-level trade-off/i), {
        target: { value: 'Watch lock contention' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Comma-separated tags/i), {
        target: { value: 'payments, ledger' },
      });
      fireEvent.submit(forms[0]);

      // Fill ALL Flashcard form controls
      fireEvent.change(selects[2], { target: { value: 'Case Studies' } });
      fireEvent.change(selects[3], { target: { value: 'Staff+' } });
      fireEvent.change(screen.getByPlaceholderText(/Front Question/i), {
        target: { value: 'Why idempotency keys?' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Back Answer/i), {
        target: { value: 'Prevent duplicate charges on retries.' },
      });
      fireEvent.change(screen.getByPlaceholderText(/One-line Key Takeaway/i), {
        target: { value: 'Store key + response atomically.' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Tags \(comma separated\)/i), {
        target: { value: 'payments, retry' },
      });
      fireEvent.submit(forms[1]);

      // Switch to Tab 1 (Catalog) and toggle Inspect Pack JSON open & closed
      fireEvent.click(screen.getByRole('button', { name: /1\./i }));
      const inspectBtn = screen.getAllByTitle(/Inspect Pack JSON/i)[0];
      fireEvent.click(inspectBtn);
      fireEvent.click(inspectBtn);

      // Trigger useEffect selectedItemId sync back to library
      act(() => {
        ctxRef.setSelectedItemId(null);
      });
      act(() => {
        ctxRef.setSelectedItemId('seeded-custom-topic');
      });

      // Clear selectedItemId before switching to Tab 4 (Import/Export) so pack installs stay on Tab 4
      act(() => {
        ctxRef.setSelectedItemId(null);
      });
      fireEvent.click(screen.getByText(/4\. JSON Pack Sync & CLI Guide/i));
      const jsonBox = screen.getByPlaceholderText(/team-pack-1/i);
      const mergeBtn = screen.getByRole('button', { name: /Merge JSON Content Pack/i });

      fireEvent.change(jsonBox, { target: { value: '{broken-json' } });
      fireEvent.click(mergeBtn);
      expect(screen.getByText(/Failed to parse Content Pack JSON/i)).toBeDefined();

      fireEvent.change(jsonBox, { target: { value: JSON.stringify({ nope: true }) } });
      fireEvent.click(mergeBtn);
      expect(screen.getByText(/Invalid ContentPack JSON/i)).toBeDefined();

      // Minimal valid packs with omitted optional metadata, flashcards, and topics arrays
      fireEvent.change(jsonBox, { target: { value: JSON.stringify({ topics: [] }) } });
      fireEvent.click(mergeBtn);
      expect(screen.getByText(/Imported external pack/i)).toBeDefined();

      fireEvent.change(jsonBox, { target: { value: JSON.stringify({ flashcards: [] }) } });
      fireEvent.click(mergeBtn);
      expect(screen.getByText(/Imported external pack/i)).toBeDefined();

      // Flush status banner auto-dismiss timer
      act(() => {
        vi.advanceTimersByTime(4100);
      });
      expect(screen.queryByText(/Imported external pack/i)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ActiveRecallView covers custom cards, toolbar nav, keyboard guards, empty reset, and full quiz flows', () => {
    let ctxRef!: ReturnType<typeof useStudy>;

    render(
      <StudyProvider>
        <Probe onCtx={(c) => (ctxRef = c)} />
        <ActiveRecallView />
      </StudyProvider>
    );

    // Seed custom flashcards (including one valid + one mastered), plus varied quiz history scores
    act(() => {
      ctxRef.addCustomFlashcard({
        category: 'Core Trade-Offs',
        difficulty: 'Staff+',
        front: 'Custom Flashcard Front',
        back: 'Custom Flashcard Back',
        keyTakeaway: 'Custom takeaway',
        tags: ['custom'],
      });
      ctxRef.recordQuizResult(9, 10, 'all'); // >=80% emerald
      ctxRef.recordQuizResult(7, 10, 'Anti-Pattern Diagnostic'); // >=60% amber
      ctxRef.recordQuizResult(3, 10, 'Trade-Off Scenario'); // <60% rose
    });

    // Click empty Mastered filter -> keydown with no currentCard -> Reset Filters button
    fireEvent.click(screen.getByRole('button', { name: /Mastered Box 4–5/i }));
    expect(screen.getByText(/No flashcards match the current filter/i)).toBeDefined();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));

    // Grade a Box-5 card inside Mastered filter (both staysInFilter true & false branches)
    act(() => {
      ctxRef.recordFlashcardReview(FLASHCARDS[0].id, 'easy');
      ctxRef.recordFlashcardReview(FLASHCARDS[0].id, 'easy'); // Box 5
    });
    fireEvent.click(screen.getByRole('button', { name: /Mastered Box 4–5/i }));
    fireEvent.click(screen.getByRole('button', { name: /Good \[3\]/i })); // stays Box 5 >= 4
    fireEvent.click(screen.getByRole('button', { name: /Again \[1\]/i })); // drops to Box 1 < 4
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));

    // Category filter pills: Custom / Pack (1 card), GoF Patterns, All
    fireEvent.click(screen.getByRole('button', { name: /Custom \/ Pack/i }));
    // Swipe on 1-card deck (guard filteredCards.length <= 1) and grade 1-card deck staying & exiting
    const singleCard = screen.getByRole('button', { name: /Flashcard question/i });
    fireEvent.touchStart(singleCard, { touches: [] });
    fireEvent.touchStart(singleCard, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(singleCard, { changedTouches: [] });
    fireEvent.touchStart(singleCard, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(singleCard, { changedTouches: [{ clientX: 80, clientY: 100 }] });
    // Grade single custom card while in All boxes (staysInFilter with length === 1 -> index 0)
    fireEvent.click(screen.getByRole('button', { name: /Hard \[2\]/i }));
    // Filter to Due and grade Easy (+2 -> Box 3, exits filter -> nextLength === 0)
    fireEvent.click(screen.getByRole('button', { name: /Due \/ Box 1–2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Easy \[4\]/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));

    // GoF category pill + All pill (resets currentIndex to 0 on multi-card deck)
    fireEvent.click(screen.getByRole('button', { name: /^GoF Patterns/i }));
    fireEvent.click(screen.getByRole('button', { name: /^All$/i }));

    // Multi-card touch edge cases & ArrowLeft wrap while at index 0
    const multiCard = screen.getByRole('button', { name: /Flashcard (question|answer)/i });
    fireEvent.touchStart(multiCard, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(multiCard, { changedTouches: [] });
    fireEvent.touchStart(multiCard, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(multiCard, { changedTouches: [{ clientX: 110, clientY: 220 }] }); // vertical scroll, not swipe
    fireEvent.touchStart(multiCard, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(multiCard, { changedTouches: [{ clientX: 220, clientY: 100 }] }); // right swipe at index 0 -> wraps to last card
    // Right back to index 0, then ArrowLeft wrap from index 0
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    // Toolbar Previous Card, Flip Card, Next Card buttons
    fireEvent.click(screen.getByLabelText('Previous Card'));
    fireEvent.click(screen.getByLabelText('Next Card'));
    fireEvent.click(screen.getByLabelText('Next Card'));
    fireEvent.click(screen.getByLabelText('Previous Card'));
    fireEvent.click(screen.getByRole('button', { name: /Flip Card \[Space\]/i }));

    // Keyboard grading 1, 2, 3, 4 while flipped
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    fireEvent.keyDown(window, { key: '4' });

    // Keyboard guards: command palette open, ctrlKey, INPUT target, BUTTON & role="button" Space targets, card non-Enter key
    act(() => {
      ctxRef.setCommandPaletteOpen(true);
    });
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    act(() => {
      ctxRef.setCommandPaletteOpen(false);
    });
    fireEvent.keyDown(window, { code: 'Space', key: ' ', ctrlKey: true });

    const dummyInput = document.createElement('input');
    document.body.appendChild(dummyInput);
    fireEvent.keyDown(dummyInput, { code: 'Space', key: ' ' });
    document.body.removeChild(dummyInput);

    const nextCardBtn = screen.getByLabelText('Next Card');
    fireEvent.keyDown(nextCardBtn, { code: 'Space', key: ' ' });
    const cardEl = screen.getByRole('button', { name: /Flashcard (question|answer)/i });
    fireEvent.keyDown(cardEl, { code: 'Space', key: ' ' });
    fireEvent.keyDown(cardEl, { key: 'a' });

    // Trigger currentIndex clamp effect when card count shrinks (reset to index 0, jump to last index, delete custom card)
    fireEvent.click(screen.getByRole('button', { name: /^GoF Patterns/i }));
    fireEvent.click(screen.getByRole('button', { name: /^All$/i }));
    fireEvent.click(screen.getByLabelText('Previous Card')); // index 0 -> last card (length - 1)
    act(() => {
      if (ctxRef.customFlashcards[0]) {
        ctxRef.deleteCustomFlashcard(ctxRef.customFlashcards[0].id);
      }
    });

    // --- QUIZ MODE ---
    fireEvent.click(screen.getByText(/Scenario & Anti-Pattern Quiz/i));

    // Switch quiz filter tabs
    fireEvent.click(screen.getByRole('button', { name: /Spot the Anti-Pattern/i }));
    fireEvent.click(screen.getByRole('button', { name: /Trade-Off Diagnostics/i }));
    fireEvent.click(screen.getByRole('button', { name: /All Scenarios/i }));

    // Answer every Anti-Pattern Diagnostic question while on "All Scenarios" (so quizCompleted stays false)
    const antiPatternQuestions = QUIZ_QUESTIONS.filter(
      (q) => q.category === 'Anti-Pattern Diagnostic'
    );
    antiPatternQuestions.forEach((q) => {
      const idx = QUIZ_QUESTIONS.findIndex((item) => item.id === q.id);
      fireEvent.click(screen.getByRole('button', { name: `#${idx + 1}` }));
      // Click correct answer on first half, wrong answer on second half to cover both emerald & rose option styles
      const optionIdx = idx % 2 === 0 ? q.correctIndex : (q.correctIndex + 1) % q.options.length;
      fireEvent.click(screen.getByText(q.options[optionIdx]).closest('button')!);
    });

    // Switch to "Spot the Anti-Pattern" where all questions are already answered -> Save Attempt button appears!
    fireEvent.click(screen.getByRole('button', { name: /Spot the Anti-Pattern/i }));
    const saveAttemptBtn = screen.getByRole('button', { name: /Save Attempt/i });
    fireEvent.click(saveAttemptBtn);

    // Navigate with Next Scenario, Previous, and ArrowLeft keyboard + Reset quiz
    fireEvent.click(screen.getByRole('button', { name: /Next Scenario/i }));
    fireEvent.click(screen.getByRole('button', { name: /Previous/i }));
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'a' });

    // Reset quiz and complete the entire Spot the Anti-Pattern set fresh (1 wrong + rest right) to cover both score branches
    const resetQuizBtn = screen.getByRole('button', { name: /Reset/i });
    fireEvent.click(resetQuizBtn);
    antiPatternQuestions.forEach((q, idx) => {
      fireEvent.click(screen.getByRole('button', { name: `#${idx + 1}` }));
      const chosen = idx === 0 ? (q.correctIndex + 1) % q.options.length : q.correctIndex;
      fireEvent.keyDown(window, { key: String(chosen + 1) });
    });
    expect(ctxRef.quizHistory.length).toBeGreaterThanOrEqual(5);
  });
});
