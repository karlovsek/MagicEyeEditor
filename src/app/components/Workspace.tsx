import { useState, type DragEvent } from 'react';
import { useStore } from '@/app/store';
import { StereogramView } from '@/app/features/render/StereogramView';
import { DrawCanvas } from '@/app/features/mask-draw/DrawCanvas';
import { fileToRgba } from '@/app/lib/imageio';
import { maskFromRgba } from '@/core/mask/convert';
import { cn } from '@/app/lib/cn';
import { MaskPreview } from './MaskPreview';

export function Workspace() {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.activeTool);
  const setMask = useStore((s) => s.setMask);
  const [dragging, setDragging] = useState(false);
  const editing = tool === 'draw';

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    const rgba = await fileToRgba(file);
    setMask(maskFromRgba(rgba), { name: file.name.replace(/\.[^.]+$/, ''), source: 'import', params: null, id: null });
  };

  return (
    <div
      className={cn('noise-mat relative flex min-w-0 flex-1 gap-3 overflow-hidden p-4', dragging && 'outline-2 -outline-offset-4 outline-accent')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {view !== 'mask' && <StereogramView />}
      {view !== 'stereogram' && (editing ? <DrawCanvas /> : <MaskPreview />)}
      {dragging && (
        <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-md bg-ink/70 text-sm backdrop-blur-sm">
          Drop an image to use it as the mask
        </div>
      )}
    </div>
  );
}
