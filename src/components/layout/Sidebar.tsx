import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Layers,
  Scale,
  Table2,
  Server,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Terminal,
  Sparkles,
  PackagePlus,
  X,
  Bookmark,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { useAuth } from '../../context/AuthContext';
import { resetConfirmMessage } from '../../lib/confirmMessages';
import { ViewId } from '../../types';
import { SOFTWARE_PATTERNS } from '../../data/softwarePatterns';
import { DISTRIBUTED_PATTERNS } from '../../data/distributedPatterns';
import { SYSTEM_TRADEOFFS } from '../../data/systemTradeoffs';
import { FRAMEWORK_MATRICES } from '../../data/frameworkMatrices';
import { CASE_STUDIES } from '../../data/caseStudies';
import { FLASHCARDS, QUIZ_QUESTIONS } from '../../data/flashcardsQuizzes';

interface NavModule {
  id: ViewId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
  itemIds: string[];
  badgeText?: string;
  accentColor: string;
}

export const Sidebar: React.FC = () => {
  const {
    activeView,
    setActiveView,
    mastery,
    bookmarks,
    customTopics,
    customFlashcards,
    installedPacks,
    isMobileNavOpen,
    setMobileNavOpen,
    resetProgress,
  } = useStudy();
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const closeDrawerBtnRef = useRef<HTMLButtonElement>(null);

  // Manage Escape dismissal, body scroll lock, focus move/restore, and desktop resize auto-close
  useEffect(() => {
    if (!isMobileNavOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeDrawerBtnRef.current?.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileNavOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [isMobileNavOpen, setMobileNavOpen]);

  const { modules, overallMastered, overallTotal, overallPct } = useMemo(() => {
    const patternIds = [
      ...SOFTWARE_PATTERNS.map((p) => p.id),
      ...DISTRIBUTED_PATTERNS.map((p) => p.id),
    ];
    const tradeoffIds = SYSTEM_TRADEOFFS.map((t) => t.id);
    const matrixIds = FRAMEWORK_MATRICES.map((m) => m.id);
    const caseIds = CASE_STUDIES.map((c) => c.id);
    const customIds = customTopics.map((t) => t.id);
    const allIds = [...patternIds, ...tradeoffIds, ...matrixIds, ...caseIds, ...customIds];
    const masteredCount = allIds.filter((id) => mastery[id] === 'mastered').length;
    const pct = Math.round((masteredCount / allIds.length) * 100);

    const list: NavModule[] = [
      {
        id: 'dashboard',
        label: 'Study Dashboard',
        shortLabel: 'Dashboard',
        subtitle: 'Roadmap, stats & backups',
        icon: LayoutDashboard,
        itemIds: allIds,
        accentColor: 'text-indigo-400',
      },
      {
        id: 'patterns',
        label: 'Design & Cloud Patterns',
        shortLabel: 'Patterns',
        subtitle: 'GoF + Distributed Catalog',
        icon: Layers,
        itemIds: patternIds,
        accentColor: 'text-cyan-400',
      },
      {
        id: 'tradeoffs',
        label: 'Core System Trade-Offs',
        shortLabel: 'Trade-Offs',
        subtitle: 'CAP, PACELC & Simulators',
        icon: Scale,
        itemIds: tradeoffIds,
        accentColor: 'text-amber-400',
      },
      {
        id: 'matrices',
        label: 'Framework Matrices',
        shortLabel: 'Matrices',
        subtitle: 'DBs, Brokers, RPC & Macro',
        icon: Table2,
        itemIds: matrixIds,
        accentColor: 'text-emerald-400',
      },
      {
        id: 'cases',
        label: 'Real-World Case Studies',
        shortLabel: 'Case Studies',
        subtitle: 'Topologies & Scale Math',
        icon: Server,
        itemIds: caseIds,
        accentColor: 'text-violet-400',
      },
      {
        id: 'practice',
        label: 'Active Recall & Quizzes',
        shortLabel: 'Practice',
        subtitle: 'Leitner Deck & Scenarios',
        icon: BrainCircuit,
        itemIds: [],
        badgeText: `${FLASHCARDS.length + customFlashcards.length}F · ${QUIZ_QUESTIONS.length}Q`,
        accentColor: 'text-rose-400',
      },
      {
        id: 'studio',
        label: 'Content Studio & Updates',
        shortLabel: 'Studio',
        subtitle: '2026 Packs & Custom Builder',
        icon: PackagePlus,
        itemIds: customIds,
        badgeText: `${installedPacks.length}P · ${customTopics.length}T`,
        accentColor: 'text-teal-400',
      },
    ];

    return {
      modules: list,
      overallMastered: masteredCount,
      overallTotal: allIds.length,
      overallPct: pct,
    };
  }, [customTopics, customFlashcards, installedPacks, mastery]);

  return (
    <>
      {isMobileNavOpen && (
        <div
          data-testid="mobile-nav-backdrop"
          className="fixed inset-0 top-[calc(4rem+env(safe-area-inset-top,0px))] z-30 bg-slate-950/75 backdrop-blur-xs lg:hidden overscroll-contain"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        id="mobile-nav-drawer"
        aria-label="Curriculum Navigation"
        className={`${
          collapsed ? 'lg:w-18 mobile-drawer-width' : 'mobile-drawer-width lg:w-68'
        } fixed lg:static top-[calc(4rem+env(safe-area-inset-top,0px))] lg:top-0 bottom-0 left-0 mobile-drawer-height lg:h-auto z-40 lg:z-auto shrink-0 border-r border-slate-800/80 bg-slate-950/95 lg:bg-slate-950/75 flex flex-col justify-between transition-transform lg:transition-all duration-200 select-none overflow-y-auto overscroll-contain safe-bottom ${
          isMobileNavOpen
            ? 'translate-x-0 visible shadow-2xl shadow-black/70'
            : '-translate-x-full invisible lg:visible lg:translate-x-0'
        }`}
      >
        {/* Navigation items */}
        <div className="p-3 space-y-1.5">
          <div className="flex items-center justify-between px-2 py-1.5 mb-1">
            <span
              className={`text-[11px] font-mono uppercase tracking-wider text-slate-500 ${
                collapsed ? 'lg:hidden' : ''
              }`}
            >
              Curriculum Modules
            </span>
            <button
              ref={closeDrawerBtnRef}
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer ml-auto"
              title="Close navigation drawer"
              aria-label="Close navigation drawer"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer ml-auto"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          {modules.map((mod) => {
            const Icon = mod.icon;
            const isActive = activeView === mod.id;
            const masteredCount = mod.itemIds.filter((id) => mastery[id] === 'mastered').length;
            const totalCount = mod.itemIds.length;

            return (
              <button
                key={mod.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  setActiveView(mod.id);
                  setMobileNavOpen(false);
                }}
                title={collapsed ? `${mod.label} — ${mod.subtitle}` : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-indigo-500/15 text-white border border-indigo-500/40 shadow-sm shadow-indigo-500/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/70 border border-transparent'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 transition-colors ${
                    isActive
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-slate-900/90 text-slate-400 group-hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-300' : mod.accentColor}`} />
                </div>

                <div className={`flex-1 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-medium truncate">{mod.label}</span>
                    {mod.badgeText ? (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800 shrink-0">
                        {mod.badgeText}
                      </span>
                    ) : totalCount > 0 && mod.id !== 'dashboard' ? (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                          masteredCount === totalCount
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-900 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {masteredCount}/{totalCount}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{mod.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Panel: Mobile Progress & Reset on < lg, Keyboard Shortcuts on >= lg */}
        <div className={`p-3 space-y-2 ${collapsed ? 'lg:hidden' : ''}`}>
          {/* Mobile-only Mastery Summary & Reset */}
          <div className="lg:hidden p-3 rounded-xl bg-slate-900/70 border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                {overallMastered}/{overallTotal} Mastered
              </span>
              <span className="font-mono text-emerald-400">{overallPct}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setActiveView('dashboard');
                  setMobileNavOpen(false);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 hover:border-amber-500/40 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                <span>{bookmarks.length} Pinned</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(resetConfirmMessage(user !== null))) {
                    resetProgress();
                    setMobileNavOpen(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-rose-500/40 text-xs text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Desktop Keyboard Shortcuts / Local-First Status Card */}
          <div className="hidden lg:block p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              <span>Keyboard-First Controls</span>
            </div>
            <div className="space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center justify-between">
                <span>Command Palette</span>
                <kbd className="px-1.5 py-0.5 font-mono text-[10px] bg-slate-950 border border-slate-800 rounded text-slate-300">
                  Ctrl+K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Flip Flashcard</span>
                <kbd className="px-1.5 py-0.5 font-mono text-[10px] bg-slate-950 border border-slate-800 rounded text-slate-300">
                  Space
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Grade Recall</span>
                <kbd className="px-1.5 py-0.5 font-mono text-[10px] bg-slate-950 border border-slate-800 rounded text-slate-300">
                  1 - 4
                </kbd>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-800/80 flex items-center gap-1.5 text-[10px] text-emerald-400/90 font-mono">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Local-First Persistence Active</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
