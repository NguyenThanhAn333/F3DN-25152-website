import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AppProvider, useAppStore } from './store/appStore';
import { useLenis } from './hooks/useLenis';
import { initGlobalLiquidGlassPointer } from './utils/liquidGlassPointer';
import { AppNavbar } from './components/AppNavbar';
import { AppFooter } from './components/AppFooter';
import { AuthModal } from './components/AuthModal';
import { BackToTopButton } from './components/BackToTopButton';
import { CommandPalette } from './components/CommandPalette';
import { DarkNebulaBackground } from './components/DarkNebulaBackground';
import { LightDotWaveBackground } from './components/LightDotWaveBackground';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingSidebar } from './components/FloatingSidebar';
import { GlobalRouteLoader } from './components/GlobalRouteLoader';
import { ToastStack } from './components/ToastStack';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { MinimalIllust } from './components/MinimalIllustrations';
import { TurtleCursorFollower } from './ui/TurtleCursorFollower';
import { HomePage } from './pages/HomePage';
import { FaqPage } from './pages/FaqPage';
import { CommunityPage } from './pages/CommunityPage';
import { GamesPage } from './pages/GamesPage';
import { LearningHubPage } from './pages/LearningHubPage';
import { LegalPage } from './pages/LegalPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';

const TeamHonorGallery = lazy(() =>
  import('./features/honor/TeamHonorGallery').then((m) => ({ default: m.TeamHonorGallery }))
);
const MiniNekoBot = lazy(() =>
  import('./components/mascot/MiniNekoBot').then((m) => ({ default: m.MiniNekoBot }))
);
const FtcAiAssistant = lazy(() =>
  import('./features/ai/FtcAiAssistant').then((m) => ({ default: m.FtcAiAssistant }))
);
const AttendancePage = lazy(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const TeamManagementPage = lazy(() =>
  import('./pages/TeamManagementPage').then((m) => ({ default: m.TeamManagementPage }))
);

const AppShell: React.FC = () => {
  const { route, content, theme, navigate, pushToast, lang, mascotsVisible, toggleMascots } = useAppStore();
  const [transitioning, setTransitioning] = useState(false);
  const [copyOtpBanner, setCopyOtpBanner] = useState<string | null>(null);
  const firstRender = useRef(true);

  useLenis(route !== 'honor');

  useEffect(() => {
    initGlobalLiquidGlassPointer();
    const params = new URLSearchParams(window.location.search);
    const otp = (params.get('copyOtp') || '').replace(/\D/g, '').slice(0, 6);
    if (otp.length === 6) {
      params.delete('copyOtp');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(otp)
          .then(() => {
            pushToast({
              title: lang === 'Vietnamese' ? `Đã sao chép mã OTP: ${otp}` : `Copied OTP code: ${otp}`,
              message:
                lang === 'Vietnamese'
                  ? 'Bạn có thể dán (Ctrl+V) ngay vào ô xác thực.'
                  : 'Paste it directly into the verification input.',
              type: 'success',
            });
          })
          .catch(() => {
            setCopyOtpBanner(otp);
          });
      } else {
        setCopyOtpBanner(otp);
      }
    }
  }, [lang, pushToast]);

  useEffect(() => {
    const titleMap: Record<typeof route, string> = {
      home: 'FPT 3 Da Nang · FTC #25152',
      honor: '3D Honor Gallery — FPT 3 Da Nang',
      faq: `${content.nav.faq} — FPT 3 Da Nang`,
      community: `${content.nav.community} — FPT 3 Đà Nẵng`,
      games: `${content.nav.games} — FPT 3 Đà Nẵng`,
      learn: `${lang === 'Vietnamese' ? 'Góc học tập STEM' : 'STEM Learning Hub'} — FPT 3 Đà Nẵng`,
      attendance: `${content.nav.attendance} — FPT 3 Đà Nẵng`,
      team: `${content.nav.team} — FPT 3 Da Nang`,
      terms: `Điều khoản sử dụng — FPT 3 Da Nang`,
      privacy: `Chính sách bảo mật — FPT 3 Da Nang`,
      owner: `Quản trị Web (Owner) — FPT 3 Da Nang`,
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
      {theme === 'dark' ? <DarkNebulaBackground /> : <LightDotWaveBackground />}
      <div className="relative z-10 min-h-screen flex flex-col">
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>

        <GlobalRouteLoader visible={transitioning} label={content.ui.loading} />
        <BrandIntroOverlay isVi={lang === 'Vietnamese'} />
        {copyOtpBanner && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-full border shadow-xl flex items-center gap-3"
            style={{ background: 'var(--bg-raised)', borderColor: 'var(--accent)', color: 'var(--fg)' }}
          >
            <span className="font-mono text-sm font-bold tracking-[0.2em]">{copyOtpBanner}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(copyOtpBanner).catch(() => {});
                pushToast({
                  title: lang === 'Vietnamese' ? `Đã sao chép mã OTP: ${copyOtpBanner}` : `Copied OTP: ${copyOtpBanner}`,
                  type: 'success',
                });
                setCopyOtpBanner(null);
              }}
              className="px-3 py-1 rounded-full border-0 text-xs font-bold cursor-pointer"
              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
            >
              {lang === 'Vietnamese' ? 'Sao chép' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => setCopyOtpBanner(null)}
              className="border-0 bg-transparent text-sm cursor-pointer"
              style={{ color: 'var(--fg-faint)' }}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        )}
        <AppNavbar />
        <FloatingSidebar />

        <main id="main-content" className="flex-1">
          <ErrorBoundary key={route}>
            <Suspense fallback={<GlobalRouteLoader visible label={content.ui.loading} />}>
              {route === 'home' && <HomePage />}
              {route === 'honor' && <TeamHonorGallery onBack={() => navigate('home', 'about')} />}
              {route === 'faq' && <FaqPage />}
              {route === 'community' && <CommunityPage />}
              {route === 'games' && <GamesPage />}
              {route === 'learn' && <LearningHubPage />}
              {route === 'attendance' && <AttendancePage />}
              {route === 'team' && <TeamManagementPage />}
              {route === 'terms' && <LegalPage doc="terms" />}
              {route === 'privacy' && <LegalPage doc="privacy" />}
              {route === 'owner' && <OwnerDashboardPage />}
              {route === 'not-found' && <NotFoundPage />}
            </Suspense>
          </ErrorBoundary>
        </main>

        {route !== 'honor' && <AppFooter />}
        {route !== 'honor' && <BackToTopButton />}
        {route !== 'honor' && (
          <Suspense fallback={null}>
            {mascotsVisible && (
              <div className="fixed left-4 bottom-14 z-40 hidden md:block">
                <MiniNekoBot theme={theme} />
              </div>
            )}
            <button
              type="button"
              onClick={toggleMascots}
              title={
                lang === 'Vietnamese'
                  ? mascotsVisible
                    ? 'Ẩn mèo & rùa linh vật'
                    : 'Hiện mèo & rùa linh vật'
                  : mascotsVisible
                    ? 'Hide cat & turtle mascots'
                    : 'Show cat & turtle mascots'
              }
              className="fixed left-4 bottom-4 z-40 hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono font-semibold border cursor-pointer transition hover:scale-105"
              style={{
                background: 'var(--bg-glass)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                borderColor: 'var(--line-strong)',
                color: 'var(--fg-muted)',
                boxShadow: 'var(--shadow-1)',
              }}
            >
              <MinimalIllust name={mascotsVisible ? 'cat' : 'eye'} size={14} />
              <span>
                {lang === 'Vietnamese'
                  ? mascotsVisible
                    ? 'Ẩn linh vật'
                    : 'Hiện linh vật'
                  : mascotsVisible
                    ? 'Hide mascots'
                    : 'Show mascots'}
              </span>
            </button>
            <FtcAiAssistant />
          </Suspense>
        )}

        <AuthModal />
        <CommandPalette />
        <ToastStack />
        {mascotsVisible && <TurtleCursorFollower />}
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
