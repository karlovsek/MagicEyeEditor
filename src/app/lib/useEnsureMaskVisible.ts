import { useEffect } from 'react';
import { useStore } from '@/app/store';

/** For tools that work on the mask itself: leaves the stereogram-only view while they are open. */
export function useEnsureMaskVisible(): void {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  useEffect(() => {
    if (view === 'stereogram') setView('split');
  }, [view, setView]);
}
