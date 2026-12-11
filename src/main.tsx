import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary';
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
      <ErrorBoundary label="Prywatność">
        <Suspense fallback={<RouteLoading />}>
          <LazyLegalPage kind="privacy" />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (isLegalPath(pathname, '/terms')) {
    return (
      <ErrorBoundary label="Regulamin">
        <Suspense fallback={<RouteLoading />}>
          <LazyLegalPage kind="terms" />
        </Suspense>
      </ErrorBoundary>
    );
  }

  if (isPanelPath(pathname)) {
    return (
      <ErrorBoundary label="Panel">
        <StudioGate>
          {({ onLogout, localDev }) => (
            <Suspense fallback={<RouteLoading />}>
              <LazyPanelPage onLogout={onLogout} localDev={localDev} />
            </Suspense>
          )}
        </StudioGate>
      </ErrorBoundary>
    );
  }

  if (isStudioPath(pathname)) {
    return (
      <ErrorBoundary label="Studio">
        <StudioGate>
          {({ onLogout, localDev }) => (
            <Suspense fallback={<RouteLoading />}>
              <LazyStudioApp onLogout={onLogout} localDev={localDev} />
            </Suspense>
          )}
        </StudioGate>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary label="Strona główna">
      <Suspense fallback={<RouteLoading />}>
        <LazyPortfolioPage />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * PWA offline (#27): service worker cache'uje app shell, żeby studio otwierało się
 * bez internetu. Rejestrujemy tylko w buildzie produkcyjnym — w `vite dev` cache
 * przeszkadzałby w hot reloadzie. Błąd rejestracji nigdy nie blokuje aplikacji.
 */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* brak SW (np. http, tryb prywatny) nie jest błędem aplikacji */
    });
  });
}

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Ostatnia linia obrony: nawet awaria routera nie może dać białego ekranu. */}
    <ErrorBoundary>
      <RootRouter />
    </ErrorBoundary>
  </StrictMode>
);
