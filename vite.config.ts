import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Vite 8 (Rolldown) only accepts manualChunks as a function; the object
// form was removed. This preserves the previous object-form grouping:
// npm packages are matched by node_modules directory, source files by path.
const chunkEntries: Record<string, string[]> = {
  vendor: ['react', 'react-dom', 'react-dom/client'],
  icons: ['lucide-react'],
  'data-patterns': ['src/data/softwarePatterns.ts', 'src/data/distributedPatterns.ts'],
  'data-systems': ['src/data/systemTradeoffs.ts', 'src/data/frameworkMatrices.ts'],
  'data-cases-quiz': ['src/data/caseStudies.ts', 'src/data/flashcardsQuizzes.ts'],
  simulators: [
    'src/components/diagrams/PatternSimulators.tsx',
    'src/components/diagrams/TradeoffSimulators.tsx',
    'src/components/diagrams/ArchitectureVisualizer.tsx',
    'src/components/diagrams/TradeoffRadar.tsx',
  ],
  'views-study': [
    'src/components/views/ActiveRecallView.tsx',
    'src/components/views/ContentStudioView.tsx',
    'src/components/views/CaseStudiesView.tsx',
  ],
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Match npm packages by their node_modules directory, not by
          // bare substring: 'react' would otherwise also match
          // 'lucide-react' and swallow the icons chunk.
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) return 'vendor';
          if (id.includes('node_modules/lucide-react/')) return 'icons';
          if (
            id.includes('node_modules/firebase/firestore/') ||
            id.includes('node_modules/@firebase/firestore/') ||
            id.includes('node_modules/@firebase/webchannel-wrapper/')
          ) {
            return 'firebase-firestore';
          }
          if (id.includes('node_modules/@firebase/') || id.includes('node_modules/firebase/')) return 'firebase-core';
          for (const [name, entries] of Object.entries(chunkEntries)) {
            if (name === 'vendor' || name === 'icons') continue;
            if (entries.some((entry) => id.includes(entry))) return name;
          }
          return undefined;
        },
      },
    },
  },
});
