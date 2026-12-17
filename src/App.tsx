import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SlidingPuzzleLoader } from './components/ui/Loaders';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { GradingPage } from './pages/GradingPage';
import { RaporPage } from './pages/RaporPage';
import { PeoplePage } from './pages/PeoplePage';
import { RubricPage } from './pages/RubricPage';
import { SettingsPage } from './pages/SettingsPage';

const AppRoutes: React.FC = () => {
  const { currentUser, isBooting } = useApp();

  if (isBooting) {
    return (
      <div className="prism-backdrop min-h-screen flex items-center justify-center p-6">
        <div className="prism-glass rounded-3xl px-8 py-6 max-w-sm w-full">
          <SlidingPuzzleLoader
            title="Menyiapkan BTHQ Smart Grade"
            subtitle="Memuat konfigurasi sekolah, rubrik penilaian, dan sesi pengguna…"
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

  const isSuperadmin = currentUser.role === 'superadmin';

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/grading" element={<GradingPage />} />
        <Route path="/rapor" element={<RaporPage />} />
        <Route path="/people" element={<PeoplePage />} />
        <Route
          path="/rubric"
          element={isSuperadmin ? <RubricPage /> : <Navigate to="/" replace />}
        />
        <Route
          path="/settings"
          element={isSuperadmin ? <SettingsPage /> : <Navigate to="/" replace />}
        />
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
