import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Point, Rect } from '@/core/mask/draw';
import { drawRgbaToCanvas } from '@/app/lib/imageio';
import { cn } from '@/app/lib/cn';
import { useDepthStore } from './depthStore';

/** Shows the source photo; drag a crop rectangle or click out a lasso around the subject. */
export function RoiEditor() {
  const image = useDepthStore((s) => s.image);
  const crop = useDepthStore((s) => s.crop);
  const lasso = useDepthStore((s) => s.lasso);
  const tool = useDepthStore((s) => s.roiTool);
  const set = useDepthStore((s) => s.set);
  const imgRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x0: number; y0: number } | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [hover, setHover] = useState<Point | null>(null);

  useEffect(() => {
    if (image && imgRef.current) drawRgbaToCanvas(imgRef.current, image);
  }, [image]);

  const toImage = (e: { clientX: number; clientY: number }): Point => {
    const r = imgRef.current!.getBoundingClientRect();
    return {
      x: Math.min(image!.width, Math.max(0, ((e.clientX - r.left) / r.width) * image!.width)),
      y: Math.min(image!.height, Math.max(0, ((e.clientY - r.top) / r.height) * image!.height)),
    };
  };

  const drawOverlay = useCallback(() => {
    const o = overlayRef.current;
    if (!o || !image) return;
    if (o.width !== image.width) o.width = image.width;
    if (o.height !== image.height) o.height = image.height;
    const ctx = o.getContext('2d')!;
    ctx.clearRect(0, 0, o.width, o.height);
    const lw = Math.max(1, image.width / 400);
    const rect = draft ?? crop;
    if (rect) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, o.width, o.height);
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = lw;
      ctx.setLineDash([6 * lw, 4 * lw]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.setLineDash([]);
    }
    if (lasso.length) {
      ctx.beginPath();
      ctx.moveTo(lasso[0].x, lasso[0].y);
      for (const p of lasso.slice(1)) ctx.lineTo(p.x, p.y);
      if (tool === 'lasso' && hover) ctx.lineTo(hover.x, hover.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(235, 90, 170, 0.25)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = lw;
      ctx.stroke();
      for (const p of lasso) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5 * lw, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
    }
  }, [image, crop, draft, lasso, tool, hover]);

  useEffect(() => {
    drawOverlay();
  }, [drawOverlay]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && tool === 'lasso') set({ lasso: [] });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tool, set]);

  if (!image) return null;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const p = toImage(e);
    if (tool === 'crop') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      drag.current = { x0: p.x, y0: p.y };
      setDraft({ x: p.x, y: p.y, w: 0, h: 0 });
    } else if (tool === 'lasso') {
      set({ lasso: [...lasso, p] });
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toImage(e);
    setHover(p);
    if (drag.current) {
      const { x0, y0 } = drag.current;
      setDraft({ x: Math.min(x0, p.x), y: Math.min(y0, p.y), w: Math.abs(p.x - x0), h: Math.abs(p.y - y0) });
    }
  };

  const onPointerUp = () => {
    if (drag.current && draft) {
      drag.current = null;
      if (draft.w >= 8 && draft.h >= 8) set({ crop: { x: Math.round(draft.x), y: Math.round(draft.y), w: Math.round(draft.w), h: Math.round(draft.h) } });
      setDraft(null);
    }
  };

  return (
    <div
      className={cn('relative flex min-w-0 flex-1 items-center justify-center', tool === 'none' ? 'cursor-default' : 'cursor-crosshair')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={() => tool === 'lasso' && lasso.length >= 3 && set({ roiTool: 'none' })}
    >
      <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
        <canvas ref={imgRef} className="block max-h-full max-w-full rounded-sm shadow-2xl" style={{ aspectRatio: `${image.width} / ${image.height}` }} />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 size-full" />
      </div>
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">
        {tool === 'crop' ? 'Drag to crop' : tool === 'lasso' ? 'Click around the subject, double-click to finish, Esc clears' : 'Pick Crop or Lasso in the panel to mark a region'}
      </div>
    </div>
  );
}
