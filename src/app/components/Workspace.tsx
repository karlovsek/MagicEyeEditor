import { useStore } from '@/app/store';
import { StereogramView } from '@/app/features/render/StereogramView';
import { DrawCanvas } from '@/app/features/mask-draw/DrawCanvas';
import { MaskPreview } from './MaskPreview';

export function Workspace() {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.activeTool);
  const editing = tool === 'draw';
  return (
    <div className="noise-mat flex min-w-0 flex-1 gap-3 overflow-hidden p-4">
      {view !== 'mask' && <StereogramView />}
      {view !== 'stereogram' && (editing ? <DrawCanvas /> : <MaskPreview />)}
    </div>
  );
}
