import { useEffect } from 'react';
import { TooltipProvider } from '@/app/components/ui';
import { useStore } from '@/app/store';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { Workspace } from './components/Workspace';
import { StatusBar } from './components/StatusBar';
import { RenderPanel } from './features/render/RenderPanel';

export default function App() {
  const requestPreview = useStore((s) => s.requestPreview);
  const initDb = useStore((s) => s.initDb);
  const importBundled = useStore((s) => s.importBundled);
  useEffect(() => {
    requestPreview();
    let cancelled = false;
    void initDb().then(() => {
      if (!cancelled && useStore.getState().dbStatus === 'ready') return importBundled();
    });
    return () => {
      cancelled = true;
    };
  }, [requestPreview, initDb, importBundled]);

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col overflow-hidden bg-ink text-text">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <Workspace />
          <RenderPanel />
        </div>
        <StatusBar />
      </div>
    </TooltipProvider>
  );
}
