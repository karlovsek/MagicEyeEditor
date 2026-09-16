import { useEffect, useRef } from 'react';
import { useStore } from '@/app/store';
import { drawRgbaToCanvas } from '@/app/lib/imageio';
import { cn } from '@/app/lib/cn';

export function StereogramView() {
  const preview = useStore((s) => s.preview);
  const rendering = useStore((s) => s.rendering);
  const params = useStore((s) => s.params);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current && preview) drawRgbaToCanvas(ref.current, preview);
  }, [preview]);

  return (
    <div className="relative flex min-w-0 flex-1 items-center justify-center">
      <canvas
        ref={ref}
        className={cn('max-h-full max-w-full rounded-sm bg-white shadow-2xl transition-opacity', rendering && 'opacity-80')}
        style={{ aspectRatio: `${params.width} / ${params.height}`, objectFit: 'contain' }}
      />
      {rendering && (
        <span className="absolute top-2 right-2 rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">
          Rendering…
        </span>
      )}
    </div>
  );
}
