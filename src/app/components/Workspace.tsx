import { useStore } from '@/app/store';
import { StereogramView } from '@/app/features/render/StereogramView';
import { MaskPreview } from './MaskPreview';

export function Workspace() {
  const view = useStore((s) => s.view);
  return (
    <div className="noise-mat flex min-w-0 flex-1 gap-3 overflow-hidden p-4">
      {view !== 'mask' && <StereogramView />}
      {view !== 'stereogram' && <MaskPreview />}
    </div>
  );
}
