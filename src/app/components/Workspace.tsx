import { useState, type DragEvent } from 'react';
import { useStore } from '@/app/store';
import { StereogramView } from '@/app/features/render/StereogramView';
import { DrawCanvas } from '@/app/features/mask-draw/DrawCanvas';
import { ObjViewport } from '@/app/features/mask-obj/ObjViewport';
import { RoiEditor } from '@/app/features/mask-depth/RoiEditor';
import { useDepthStore } from '@/app/features/mask-depth/depthStore';
import { fileToRgba } from '@/app/lib/imageio';
import { maskFromRgba } from '@/core/mask/convert';
import { isPng } from '@/core/png';
import { readStereogramMetadata } from '@/core/stereogram';
import { cn } from '@/app/lib/cn';
import { MaskPreview } from './MaskPreview';

function MaskArea({ tool }: { tool: string | null }) {
  const hasPhoto = useDepthStore((s) => s.image !== null);
  if (tool === 'draw') return <DrawCanvas />;
  if (tool === 'obj') return <ObjViewport />;
  if (tool === 'depth' && hasPhoto) return <RoiEditor />;
  return <MaskPreview />;
}

export function Workspace() {
  const view = useStore((s) => s.view);
  const tool = useStore((s) => s.activeTool);
  const setMask = useStore((s) => s.setMask);
  const restoreFromMetadata = useStore((s) => s.restoreFromMetadata);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isPng(bytes)) {
      const meta = readStereogramMetadata(bytes);
      if (meta) {
        await restoreFromMetadata(meta);
        setNotice(`Restored settings from ${file.name}${meta.maskName ? ` (${meta.maskName})` : ''}.`);
        setTimeout(() => setNotice(null), 4000);
        return;
      }
    }
    const rgba = await fileToRgba(new Blob([bytes as BlobPart], { type: file.type }));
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
      {view !== 'stereogram' && <MaskArea tool={tool} />}
      {dragging && (
        <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-md bg-ink/70 text-sm backdrop-blur-sm">
          Drop an image to use it as the mask, or a MagicEyeEditor PNG to restore its settings
        </div>
      )}
      {notice && <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 rounded-full bg-panel/90 px-3 py-1 text-xs shadow-lg backdrop-blur">{notice}</div>}
    </div>
  );
}
