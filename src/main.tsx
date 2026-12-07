import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { PortfolioPage } from './components/PortfolioPage';
import { StudioGate } from './components/StudioGate';

const LazyStudioApp = lazy(() => import('./App'));

function isStudioPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean === '/studio' || clean.startsWith('/studio/');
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

  if (isStudioPath(pathname)) {
    return (
      <StudioGate>
        {({ onLogout, localDev }) => (
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#0d0f13] flex items-center justify-center text-sm font-bold text-[#ffe600]">
                Ładowanie ODLOTek Studio...
              </div>
            }
          >
            <LazyStudioApp onLogout={onLogout} localDev={localDev} />
          </Suspense>
        )}
      </StudioGate>
    );
  }

  return <PortfolioPage />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootRouter />
  </StrictMode>
);
