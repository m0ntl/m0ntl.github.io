import { lazy, Suspense, useEffect, useRef } from 'react';
import { HashRouter, Route, Routes, useLocation, useNavigationType } from 'react-router';
import * as RTooltip from '@radix-ui/react-tooltip';
import { DataProvider, useData } from './data/DataContext';
import { MarkdownContext } from './lib/markdown';
import { Footer, Header } from './components/Layout';
import { ToastProvider } from './components/Toasts';
import { DashboardRoute } from './pages/Dashboard';
import NotFoundPage from './pages/NotFound';
import { recallEntry, rememberEntry } from './lib/returnContext';
import type { Dataset } from './data/types';

const MethodologyPage = lazy(() => import('./pages/Methodology'));
const GlossaryPage = lazy(() => import('./pages/Glossary'));
const AboutPage = lazy(() => import('./pages/About'));
const StatisticsPage = lazy(() => import('./pages/Statistics'));

const isDashboardPath = (p: string) => p === '/' || p.startsWith('/services/');

/** Restores scroll on Back/Forward and scrolls to the top when entering a different page. */
function ScrollManager() {
  const location = useLocation();
  const navType = useNavigationType();
  const prevPath = useRef(location.pathname);
  const keyRef = useRef(location.key);

  useEffect(() => {
    keyRef.current = location.key;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => rememberEntry(keyRef.current, { scrollY: window.scrollY }));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.key]);

  useEffect(() => {
    const prev = prevPath.current;
    prevPath.current = location.pathname;
    if (navType === 'POP') {
      const y = recallEntry(location.key)?.scrollY;
      if (y !== undefined) {
        // Wait for lazy pages and the data to render before restoring.
        let tries = 0;
        const restore = () => {
          window.scrollTo(0, y);
          if (Math.abs(window.scrollY - y) > 2 && tries++ < 20) setTimeout(restore, 50);
        };
        requestAnimationFrame(restore);
      }
      return;
    }
    if (prev !== location.pathname && !(isDashboardPath(prev) && isDashboardPath(location.pathname))) {
      window.scrollTo(0, 0);
    }
  }, [location, navType]);
  return null;
}

function Shell() {
  const { state } = useData();
  const refs = state.status === 'ready' ? state.data.meta.sharedReferences : {};
  return (
    <MarkdownContext.Provider value={{ refs }}>
      <a href="#main" className="sr-only-focusable btn fixed left-2 top-2 z-[90] bg-surface" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to main content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="min-h-[60vh] outline-none">
        <Suspense fallback={<p className="mx-auto max-w-[1600px] px-4 py-6 text-sm text-muted" role="status">Loading page…</p>}>
          <Routes>
            <Route path="/" element={<DashboardRoute />} />
            <Route path="/services/:id" element={<DashboardRoute />} />
            <Route path="/statistics" element={<StatisticsPage />} />
            <Route path="/methodology" element={<MethodologyPage />} />
            <Route path="/glossary" element={<GlossaryPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ScrollManager />
    </MarkdownContext.Provider>
  );
}

export function App({ loader }: { loader?: () => Promise<Dataset> }) {
  return (
    <HashRouter>
      <DataProvider loader={loader}>
        <RTooltip.Provider delayDuration={300} skipDelayDuration={200}>
          <ToastProvider>
            <Shell />
          </ToastProvider>
        </RTooltip.Provider>
      </DataProvider>
    </HashRouter>
  );
}
