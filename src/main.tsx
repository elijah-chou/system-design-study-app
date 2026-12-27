import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StudyProvider } from './context/StudyContext';
import { AuthProvider } from './context/AuthContext';
import { CloudSyncProvider } from './context/CloudSyncContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StudyProvider>
      <AuthProvider>
        <CloudSyncProvider>
          <App />
        </CloudSyncProvider>
      </AuthProvider>
    </StudyProvider>
  </React.StrictMode>
);
