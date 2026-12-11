import React from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ErrorState, LoadingState } from './components/States';
import { MusicAppProvider, useMusicApp } from './context/MusicAppContext';
import { DownloadsPage } from './pages/DownloadsPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistPage } from './pages/PlaylistPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';

const ActiveView: React.FC = () => {
  const { activeNav, setActiveNav, isHydrated, loadError } = useMusicApp();

  if (!isHydrated) {
    return <LoadingState label="Opening local music library..." />;
  }

  if (loadError) {
    return (
      <ErrorState
        title="Local storage error"
        description={loadError}
        retryLabel="Reload app"
        onRetry={() => window.location.reload()}
      />
    );
  }

  const renderPage = () => {
    switch (activeNav) {
      case 'home':
        return <HomePage />;
      case 'search':
        return <SearchPage />;
      case 'library':
        return <LibraryPage />;
      case 'downloads':
        return <DownloadsPage />;
      case 'playlists':
        return <PlaylistPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <ErrorBoundary
      fallbackTitle="This page could not be displayed"
      onReset={() => setActiveNav('home')}
    >
      {renderPage()}
    </ErrorBoundary>
  );
};

export default function App() {
  return (
    <MusicAppProvider>
      <AppShell>
        <ActiveView />
      </AppShell>
    </MusicAppProvider>
  );
}
