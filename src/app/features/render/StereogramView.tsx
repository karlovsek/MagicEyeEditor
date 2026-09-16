import { useEffect, useRef } from 'react';
import { useStore } from '@/app/store';
import type { PreviewZoom } from '@/app/store';
import { Segmented } from '@/app/components/ui';
import { drawRgbaToCanvas } from '@/app/lib/imageio';
import { cn } from '@/app/lib/cn';

function isEditableTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

const ZOOM_OPTIONS: { value: PreviewZoom; label: string; title: string }[] = [
  { value: 'actual', label: '100 %', title: 'One output pixel per screen pixel: the size the image is meant to be viewed at (1)' },
  { value: 'fit', label: 'Fit', title: 'Shrink to fit the workspace (0)' },
];

/**
 * Live stereogram preview. At `actual` zoom one output pixel maps to one CSS pixel (even when the
 * render itself was downscaled), so the repeat on screen matches the exported image at 100 %.
 */
export function StereogramView() {
  const preview = useStore((s) => s.preview);
  const previewScale = useStore((s) => s.previewScale);
  const rendering = useStore((s) => s.rendering);
  const params = useStore((s) => s.params);
  const zoom = useStore((s) => s.previewZoom);
  const setPreviewZoom = useStore((s) => s.setPreviewZoom);
  const drawActive = useStore((s) => s.activeTool === 'draw' && s.view !== 'stereogram');
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current && preview) drawRgbaToCanvas(ref.current, preview);
  }, [preview]);

  // `1` = actual size, `0` = fit. The draw tool owns `0` while its canvas is visible.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '1') setPreviewZoom('actual');
      else if (e.key === '0' && !drawActive) setPreviewZoom('fit');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawActive, setPreviewZoom]);

  const actual = zoom === 'actual';
  // CSS size of the canvas at 100 %: the full output size, whatever resolution the preview was rendered at.
  const cssWidth = preview ? Math.round(preview.width / previewScale) : params.width;
  const cssHeight = preview ? Math.round(preview.height / previewScale) : params.height;

  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div className={cn('flex min-h-0 flex-1', actual ? 'overflow-auto' : 'items-center justify-center overflow-hidden')}>
        {/* Auto margins centre the canvas when it fits and collapse to zero when it overflows, so every edge stays scrollable. */}
        <div className={cn(actual && 'm-auto p-1')}>
          <canvas
            ref={ref}
            className={cn('block rounded-sm bg-white shadow-2xl transition-opacity', !actual && 'max-h-full max-w-full', rendering && 'opacity-80')}
            style={actual ? { width: cssWidth, height: cssHeight } : { aspectRatio: `${params.width} / ${params.height}`, objectFit: 'contain' }}
          />
        </div>
      </div>
      <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-2">
        {rendering && <span className="rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">Rendering…</span>}
        <Segmented<PreviewZoom>
          value={zoom}
          onValueChange={setPreviewZoom}
          options={ZOOM_OPTIONS}
          size="sm"
          aria-label="Preview zoom"
          className="pointer-events-auto bg-panel/80 backdrop-blur"
        />
      </div>
    </div>
  );
}
