import React from 'react';
import {
  LayoutDashboard,
  Layers,
  Scale,
  BrainCircuit,
  Menu,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { ViewId } from '../../types';

interface BottomNavTab {
  id: ViewId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const PRIMARY_TABS: BottomNavTab[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'patterns', label: 'Patterns', icon: Layers },
  { id: 'tradeoffs', label: 'Trade-Offs', icon: Scale },
  { id: 'practice', label: 'Practice', icon: BrainCircuit },
];

const DRAWER_VIEWS: ViewId[] = ['matrices', 'cases', 'studio'];

export const MobileBottomNav: React.FC = () => {
  const {
    activeView,
    setActiveView,
    isMobileNavOpen,
    setMobileNavOpen,
  } = useStudy();

  const isDrawerViewActive = DRAWER_VIEWS.includes(activeView);

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md safe-bottom"
    >
      <div className="grid grid-cols-5 items-stretch px-1 pt-1">
        {PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isCurrentRoute = activeView === tab.id;
          const isActive = isCurrentRoute && !isMobileNavOpen;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isCurrentRoute ? 'page' : undefined}
              onClick={() => {
                setActiveView(tab.id);
                setMobileNavOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[11px] font-medium transition-colors cursor-pointer min-h-[48px] ${
                isActive
                  ? 'text-indigo-300 bg-indigo-500/15'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-300' : 'text-slate-400'}`} aria-hidden="true" />
              <span className="truncate max-w-full leading-tight">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileNavOpen(!isMobileNavOpen)}
          aria-expanded={isMobileNavOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={isMobileNavOpen ? 'Close all modules menu' : 'Open all modules menu'}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-[11px] font-medium transition-colors cursor-pointer min-h-[48px] ${
            isMobileNavOpen || isDrawerViewActive
              ? 'text-indigo-300 bg-indigo-500/15'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Menu
            className={`w-4 h-4 shrink-0 ${
              isMobileNavOpen || isDrawerViewActive ? 'text-indigo-300' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <span className="truncate max-w-full leading-tight">More</span>
        </button>
      </div>
    </nav>
  );
};
