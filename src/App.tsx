import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SlidingPuzzleLoader } from './components/ui/Loaders';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { SemesterSelectPage } from './pages/SemesterSelectPage';
import { DashboardPage } from './pages/DashboardPage';
import { RankingPage } from './pages/RankingPage';
import { GradingPage } from './pages/GradingPage';
import { RekapPage } from './pages/RekapPage';
import { RaporPage } from './pages/RaporPage';
import { PeoplePage } from './pages/PeoplePage';
import { RubricPage } from './pages/RubricPage';
import { SettingsPage } from './pages/SettingsPage';

const AppRoutes: React.FC = () => {
  const { currentUser, selectedSemester, isBooting } = useApp();

  if (isBooting) {
    return (
      <div className="prism-backdrop min-h-screen flex items-center justify-center p-6">
        <div className="prism-glass rounded-3xl px-8 py-6 max-w-sm w-full">
          <SlidingPuzzleLoader
            title="Menyiapkan BTHQ Smart Grade"
            subtitle="Memuat data penilaian dan rapor siswa…"
          />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  if (!selectedSemester) {
    return <SemesterSelectPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/ranking" element={<RankingPage />} />
        <Route path="/grading" element={<GradingPage />} />
        <Route path="/rekap" element={<RekapPage />} />
        <Route path="/rapor" element={<RaporPage />} />
        <Route path="/people" element={<PeoplePage />} />
        <Route path="/rubric" element={<RubricPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
