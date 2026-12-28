import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  ViewId,
  MasteryStatus,
  FlashcardReview,
  QuizAttempt,
  CustomTopicItem,
  CustomFlashcardItem,
  ContentPack,
} from '../types';
import {
  STORAGE_KEY,
  PersistedState,
  DEFAULT_PERSISTED_STATE,
  RECOGNIZED_PERSISTED_KEYS,
  MAX_BOOKMARKS,
  MAX_CUSTOM_TOPICS,
  MAX_CUSTOM_FLASHCARDS,
  MAX_INSTALLED_PACKS,
  isPlainRecord,
  sanitizeContentPack,
  sanitizePersistedState,
} from '../lib/studyState';

export interface StudyContextType {
  activeView: ViewId;
  setActiveView: (view: ViewId) => void;
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
  navigateToItem: (view: ViewId, itemId?: string | null) => void;
  mastery: Record<string, MasteryStatus>;
  setItemMastery: (id: string, status: MasteryStatus) => void;
  bookmarks: string[];
  toggleBookmark: (id: string) => void;
  notes: Record<string, string>;
  setItemNote: (id: string, note: string) => void;
  flashcardScores: Record<string, FlashcardReview>;
  recordFlashcardReview: (id: string, rating: 'again' | 'hard' | 'good' | 'easy') => void;
  quizHistory: QuizAttempt[];
  recordQuizResult: (score: number, total: number, mode: string) => void;
  rubricChecks: Record<string, string[]>;
  toggleRubricCheck: (caseId: string, rubricId: string) => void;
  clearRubricChecks: (caseId: string) => void;
  customTopics: CustomTopicItem[];
  addCustomTopic: (topic: Omit<CustomTopicItem, 'id' | 'createdAt'>) => void;
  deleteCustomTopic: (id: string) => void;
  customFlashcards: CustomFlashcardItem[];
  addCustomFlashcard: (card: Omit<CustomFlashcardItem, 'id'>) => void;
  deleteCustomFlashcard: (id: string) => void;
  installedPacks: string[];
  installContentPack: (pack: ContentPack) => { addedTopics: number; addedCards: number };
  lastContentSync: string;
  exportStudyData: () => string;
  importStudyData: (json: string) => boolean;
  resetProgress: () => void;
  isCommandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  isMobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
}

const StudyContext = createContext<StudyContextType | undefined>(undefined);

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return DEFAULT_PERSISTED_STATE;
    return sanitizePersistedState(parsed, '2026-11-11');
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isCommandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [isMobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  const [persisted, setPersisted] = useState<PersistedState>(() => loadPersistedState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota errors
    }
  }, [persisted]);

  const navigateToItem = useCallback((view: ViewId, itemId?: string | null) => {
    setActiveView(view);
    setSelectedItemId(itemId ?? null);
    setMobileNavOpen(false);
  }, []);

  const setItemMastery = useCallback((id: string, status: MasteryStatus) => {
    setPersisted((prev) => ({
      ...prev,
      mastery: {
        ...prev.mastery,
        [id]: status,
      },
    }));
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setPersisted((prev) => {
      const exists = prev.bookmarks.includes(id);
      return {
        ...prev,
        bookmarks: exists
          ? prev.bookmarks.filter((b) => b !== id)
          : [...prev.bookmarks, id].slice(0, MAX_BOOKMARKS),
      };
    });
  }, []);

  const setItemNote = useCallback((id: string, note: string) => {
    setPersisted((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [id]: note,
      },
    }));
  }, []);

  const recordFlashcardReview = useCallback((id: string, rating: 'again' | 'hard' | 'good' | 'easy') => {
    setPersisted((prev) => {
      const current = prev.flashcardScores[id]?.box ?? 1;
      let nextBox = current;
      if (rating === 'again') nextBox = 1;
      else if (rating === 'hard') nextBox = Math.max(1, current);
      else if (rating === 'good') nextBox = Math.min(5, current + 1);
      else nextBox = Math.min(5, current + 2);

      return {
        ...prev,
        flashcardScores: {
          ...prev.flashcardScores,
          [id]: {
            box: nextBox,
            lastReviewed: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const recordQuizResult = useCallback((score: number, total: number, mode: string) => {
    setPersisted((prev) => ({
      ...prev,
      quizHistory: [
        {
          date: new Date().toISOString(),
          score,
          total,
          mode,
        },
        ...prev.quizHistory.slice(0, 49),
      ],
    }));
  }, []);

  const toggleRubricCheck = useCallback((caseId: string, rubricId: string) => {
    setPersisted((prev) => {
      const current = prev.rubricChecks[caseId] ?? [];
      const exists = current.includes(rubricId);
      return {
        ...prev,
        rubricChecks: {
          ...prev.rubricChecks,
          [caseId]: exists ? current.filter((id) => id !== rubricId) : [...current, rubricId],
        },
      };
    });
  }, []);

  const clearRubricChecks = useCallback((caseId: string) => {
    setPersisted((prev) => ({
      ...prev,
      rubricChecks: {
        ...prev.rubricChecks,
        [caseId]: [],
      },
    }));
  }, []);

  const addCustomTopic = useCallback((topic: Omit<CustomTopicItem, 'id' | 'createdAt'>) => {
    const newTopic: CustomTopicItem = {
      ...topic,
      id: `custom-topic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setPersisted((prev) => ({
      ...prev,
      customTopics: [newTopic, ...prev.customTopics].slice(0, MAX_CUSTOM_TOPICS),
      lastContentSync: new Date().toISOString().slice(0, 10),
    }));
  }, []);

  const deleteCustomTopic = useCallback((id: string) => {
    setPersisted((prev) => {
      const nextMastery = { ...prev.mastery };
      delete nextMastery[id];
      const nextNotes = { ...prev.notes };
      delete nextNotes[id];
      return {
        ...prev,
        customTopics: prev.customTopics.filter((t) => t.id !== id),
        mastery: nextMastery,
        bookmarks: prev.bookmarks.filter((b) => b !== id),
        notes: nextNotes,
      };
    });
    setSelectedItemId((current) => (current === id ? null : current));
  }, []);

  const addCustomFlashcard = useCallback((card: Omit<CustomFlashcardItem, 'id'>) => {
    const newCard: CustomFlashcardItem = {
      ...card,
      id: `custom-fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      isCustom: true,
    };
    setPersisted((prev) => ({
      ...prev,
      customFlashcards: [newCard, ...prev.customFlashcards].slice(0, MAX_CUSTOM_FLASHCARDS),
      lastContentSync: new Date().toISOString().slice(0, 10),
    }));
  }, []);

  const deleteCustomFlashcard = useCallback((id: string) => {
    setPersisted((prev) => {
      const nextScores = { ...prev.flashcardScores };
      delete nextScores[id];
      return {
        ...prev,
        customFlashcards: prev.customFlashcards.filter((c) => c.id !== id),
        flashcardScores: nextScores,
      };
    });
  }, []);

  const installContentPack = useCallback((pack: ContentPack): { addedTopics: number; addedCards: number } => {
    const today = new Date().toISOString().slice(0, 10);
    const cleanPack = sanitizeContentPack(pack, today);
    const existingTopicIds = new Set(persisted.customTopics.map((t) => t.id));
    const existingCardIds = new Set(persisted.customFlashcards.map((c) => c.id));

    const newTopics = cleanPack.topics.filter((t) => !existingTopicIds.has(t.id));
    const newCards = cleanPack.flashcards.filter((c) => !existingCardIds.has(c.id));

    const addedTopics = newTopics.length;
    const addedCards = newCards.length;

    setPersisted((prev) => {
      const prevTopicIds = new Set(prev.customTopics.map((t) => t.id));
      const prevCardIds = new Set(prev.customFlashcards.map((c) => c.id));

      const safeNewTopics = cleanPack.topics.filter((t) => !prevTopicIds.has(t.id));
      const safeNewCards = cleanPack.flashcards.filter((c) => !prevCardIds.has(c.id));

      const nextPacks = prev.installedPacks.includes(cleanPack.packId)
        ? prev.installedPacks
        : [...prev.installedPacks, cleanPack.packId].slice(0, MAX_INSTALLED_PACKS);

      return {
        ...prev,
        customTopics: [...safeNewTopics, ...prev.customTopics].slice(0, MAX_CUSTOM_TOPICS),
        customFlashcards: [...safeNewCards, ...prev.customFlashcards].slice(0, MAX_CUSTOM_FLASHCARDS),
        installedPacks: nextPacks,
        lastContentSync: today,
      };
    });

    return { addedTopics, addedCards };
  }, [persisted.customTopics, persisted.customFlashcards]);

  const exportStudyData = useCallback(() => {
    return JSON.stringify(persisted, null, 2);
  }, [persisted]);

  const importStudyData = useCallback((json: string): boolean => {
    try {
      const parsed: unknown = JSON.parse(json);
      if (!isPlainRecord(parsed)) return false;
      const hasRecognizedKey = RECOGNIZED_PERSISTED_KEYS.some((key) => key in parsed);
      if (!hasRecognizedKey) return false;
      setPersisted(sanitizePersistedState(parsed, new Date().toISOString().slice(0, 10)));
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetProgress = useCallback(() => {
    setPersisted(DEFAULT_PERSISTED_STATE);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return (
    <StudyContext.Provider
      value={{
        activeView,
        setActiveView,
        selectedItemId,
        setSelectedItemId,
        navigateToItem,
        mastery: persisted.mastery,
        setItemMastery,
        bookmarks: persisted.bookmarks,
        toggleBookmark,
        notes: persisted.notes,
        setItemNote,
        flashcardScores: persisted.flashcardScores,
        recordFlashcardReview,
        quizHistory: persisted.quizHistory,
        recordQuizResult,
        rubricChecks: persisted.rubricChecks,
        toggleRubricCheck,
        clearRubricChecks,
        customTopics: persisted.customTopics,
        addCustomTopic,
        deleteCustomTopic,
        customFlashcards: persisted.customFlashcards,
        addCustomFlashcard,
        deleteCustomFlashcard,
        installedPacks: persisted.installedPacks,
        installContentPack,
        lastContentSync: persisted.lastContentSync,
        exportStudyData,
        importStudyData,
        resetProgress,
        isCommandPaletteOpen,
        setCommandPaletteOpen,
        isMobileNavOpen,
        setMobileNavOpen,
      }}
    >
      {children}
    </StudyContext.Provider>
  );
};

export function useStudy(): StudyContextType {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudy must be used within a StudyProvider');
  }
  return ctx;
}
