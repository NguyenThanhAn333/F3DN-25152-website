import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AppProvider, useAppStore } from './store/appStore';
import { useLenis } from './hooks/useLenis';
import { AppNavbar } from './components/AppNavbar';
import { AppFooter } from './components/AppFooter';
import { BackToTopButton } from './components/BackToTopButton';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalRouteLoader } from './components/GlobalRouteLoader';
import { ToastStack } from './components/ToastStack';
import { HomePage } from './pages/HomePage';
import { FaqPage } from './pages/FaqPage';
import { CommunityPage } from './pages/CommunityPage';
import { GamesPage } from './pages/GamesPage';
import { NotFoundPage } from './pages/NotFoundPage';

const AppShell: React.FC = () => {
  const { route, content } = useAppStore();
  const [transitioning, setTransitioning] = useState(false);
  const firstRender = useRef(true);

  useLenis(true);

  useEffect(() => {
    const titleMap: Record<typeof route, string> = {
      home: 'FPT 3 Da Nang · FTC #25152',
      faq: `${content.nav.faq} — FPT 3 Da Nang`,
      community: `${content.nav.community} — FPT 3 Da Nang`,
      games: `${content.nav.games} — FPT 3 Da Nang`,
      'not-found': `404 — FPT 3 Da Nang`,
    };
    document.title = titleMap[route];

    if (firstRender.current) {
      firstRender.current = false;
      return undefined;
    }
    setTransitioning(true);
    const timer = window.setTimeout(() => setTransitioning(false), 240);
    return () => window.clearTimeout(timer);
  }, [route, content.nav]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>

        <GlobalRouteLoader visible={transitioning} label={content.ui.loading} />
        <AppNavbar />

        <main id="main-content" className="flex-1">
          <ErrorBoundary key={route}>
            {route === 'home' && <HomePage />}
            {route === 'faq' && <FaqPage />}
            {route === 'community' && <CommunityPage />}
            {route === 'games' && <GamesPage />}
            {route === 'not-found' && <NotFoundPage />}
          </ErrorBoundary>
        </main>

        <AppFooter />
        <BackToTopButton />
        <CommandPalette />
        <ToastStack />
      </div>
    </MotionConfig>
  );
};

export const App: React.FC = () => (
  <ErrorBoundary>
    <AppProvider>
      <AppShell />
    </AppProvider>
  </ErrorBoundary>
);

export default App;
