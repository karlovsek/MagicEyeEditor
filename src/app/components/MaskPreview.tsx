import { useEffect, useRef } from 'react';
import { useStore } from '@/app/store';
import { drawMaskToCanvas } from '@/app/lib/imageio';

export function MaskPreview() {
  const mask = useStore((s) => s.effectiveMask);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawMaskToCanvas(ref.current, mask);
  }, [mask]);
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2">
      <canvas
        ref={ref}
        className="checker max-h-full max-w-full rounded-sm shadow-2xl"
        style={{ aspectRatio: `${mask.width} / ${mask.height}`, objectFit: 'contain' }}
      />
      <span className="text-xs text-muted">
        Mask {mask.width}×{mask.height}. White is nearest, black is background.
      </span>
    </div>
  );
}
