import React, { useEffect, useRef } from 'react';
import { useStudy } from './context/StudyContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { CommandPalette } from './components/layout/CommandPalette';
import { DashboardView } from './components/views/DashboardView';
import { PatternsCatalogView } from './components/views/PatternsCatalogView';
import { TradeoffsExplorerView } from './components/views/TradeoffsExplorerView';
import { MatrixComparisonView } from './components/views/MatrixComparisonView';
import { CaseStudiesView } from './components/views/CaseStudiesView';
import { ActiveRecallView } from './components/views/ActiveRecallView';
import { ContentStudioView } from './components/views/ContentStudioView';

export const App: React.FC = () => {
  const { activeView } = useStudy();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof mainRef.current?.scrollTo === 'function') {
      mainRef.current.scrollTo({ top: 0 });
    } else if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0 });
      } catch {
        // Ignore jsdom unimplemented scrollTo
      }
    }
  }, [activeView]);

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'patterns':
        return <PatternsCatalogView />;
      case 'tradeoffs':
        return <TradeoffsExplorerView />;
      case 'matrices':
        return <MatrixComparisonView />;
      case 'cases':
        return <CaseStudiesView />;
      case 'practice':
        return <ActiveRecallView />;
      case 'studio':
        return <ContentStudioView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-app-shell flex flex-col bg-slate-950 text-slate-100 bg-grid-pattern">
      <Navbar />
      <div className="flex-1 flex overflow-x-clip relative">
        <Sidebar />
        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8 min-w-0"
        >
          {renderActiveView()}
        </main>
      </div>
      <MobileBottomNav />
      <CommandPalette />
    </div>
  );
};

export default App;
