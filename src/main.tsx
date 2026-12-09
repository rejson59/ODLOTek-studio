import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { StudioGate } from './components/StudioGate';

const LazyPortfolioPage = lazy(() => import('./components/PortfolioPage').then((module) => ({ default: module.PortfolioPage })));
const LazyLegalPage = lazy(() => import('./components/LegalPage').then((module) => ({ default: module.LegalPage })));
const LazyStudioApp = lazy(() => import('./App'));
const LazyPanelPage = lazy(() => import('./components/PanelPage'));

function RouteLoading() {
  return (
    <div className="min-h-screen bg-[#0d0f13] flex items-center justify-center text-sm font-bold text-[#00d8ff]">
      Ładowanie ODLOTek...
    </div>
  );
}

function isStudioPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/studio' || clean.startsWith('/studio/');
}

function isPanelPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/panel' || clean.startsWith('/panel/');
}

function isLegalPath(pathname: string, path: '/privacy' | '/terms'): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === path;
}

function RootRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (isLegalPath(pathname, '/privacy')) {
    return (
      <Suspense fallback={<RouteLoading />}>
        <LazyLegalPage kind="privacy" />
      </Suspense>
    );
  }

  if (isLegalPath(pathname, '/terms')) {
    return (
      <Suspense fallback={<RouteLoading />}>
        <LazyLegalPage kind="terms" />
      </Suspense>
    );
  }

  if (isPanelPath(pathname)) {
    return (
      <StudioGate>
        {({ onLogout, localDev }) => (
          <Suspense fallback={<RouteLoading />}>
            <LazyPanelPage onLogout={onLogout} localDev={localDev} />
          </Suspense>
        )}
      </StudioGate>
    );
  }

  if (isStudioPath(pathname)) {
    return (
      <StudioGate>
        {({ onLogout, localDev }) => (
          <Suspense fallback={<RouteLoading />}>
            <LazyStudioApp onLogout={onLogout} localDev={localDev} />
          </Suspense>
        )}
      </StudioGate>
    );
  }

  return (
    <Suspense fallback={<RouteLoading />}>
      <LazyPortfolioPage />
    </Suspense>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);
