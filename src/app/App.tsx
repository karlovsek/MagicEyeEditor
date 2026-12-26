import { useEffect } from 'react';
import { TooltipProvider } from '@/app/components/ui';
import { useStore } from '@/app/store';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { Workspace } from './components/Workspace';
import { StatusBar } from './components/StatusBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RenderPanel } from './features/render/RenderPanel';

export default function App() {
  const requestPreview = useStore((s) => s.requestPreview);
  const initDb = useStore((s) => s.initDb);
  const importBundled = useStore((s) => s.importBundled);
  const loadDefaultMask = useStore((s) => s.loadDefaultMask);
  const ensureDefaultPattern = useStore((s) => s.ensureDefaultPattern);
  useEffect(() => {
    requestPreview();
    void loadDefaultMask();
    void ensureDefaultPattern();
    let cancelled = false;
    void initDb().then(() => {
      if (!cancelled && useStore.getState().dbStatus === 'ready') return importBundled();
    });
    return () => {
      cancelled = true;
    };
  }, [requestPreview, loadDefaultMask, ensureDefaultPattern, initDb, importBundled]);

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col overflow-hidden bg-ink text-text">
        <ErrorBoundary area="toolbar">
          <TopBar />
        </ErrorBoundary>
        <div className="flex min-h-0 flex-1">
          <ErrorBoundary area="tool panel">
            <Sidebar />
          </ErrorBoundary>
          <ErrorBoundary area="workspace">
            <Workspace />
          </ErrorBoundary>
          <ErrorBoundary area="render panel">
            <RenderPanel />
          </ErrorBoundary>
        </div>
        <StatusBar />
      </div>
    </TooltipProvider>
  );
}
