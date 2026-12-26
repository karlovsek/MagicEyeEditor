import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Point, Rect } from '@/core/mask/draw';
import type { MaskBitmap } from '@/core/mask/types';
import { drawRgbaToCanvas } from '@/app/lib/imageio';
import { cn } from '@/app/lib/cn';
import { useDepthStore } from './depthStore';

const HINTS = {
  none: 'Pick Crop, Lasso or Select subject in the panel to mark a region',
  crop: 'Drag to crop',
  lasso: 'Click around the subject, double-click to finish, Esc clears',
  segment: 'Click the subject to include it, right-click (or Alt-click) to exclude, Esc clears',
} as const;

/** Translucent pink overlay covering the non-zero pixels of a mask. */
function tintMask(m: MaskBitmap): OffscreenCanvas {
  const canvas = new OffscreenCanvas(m.width, m.height);
  const ctx = canvas.getContext('2d')!;
  const tint = ctx.createImageData(m.width, m.height);
  for (let i = 0; i < m.data.length; i++) if (m.data[i]) tint.data.set([235, 90, 170, 110], i * 4);
  ctx.putImageData(tint, 0, 0);
  return canvas;
}

/** Shows the source photo; drag a crop, click out a lasso or place segmentation points. */
export function RoiEditor() {
  const image = useDepthStore((s) => s.image);
  const crop = useDepthStore((s) => s.crop);
  const lasso = useDepthStore((s) => s.lasso);
  const samPoints = useDepthStore((s) => s.samPoints);
  const samMask = useDepthStore((s) => s.samMask);
  const tool = useDepthStore((s) => s.roiTool);
  const set = useDepthStore((s) => s.set);
  const clearLasso = useDepthStore((s) => s.clearLasso);
  const clearSubject = useDepthStore((s) => s.clearSubject);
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

  const samTint = useMemo(() => samMask && tintMask(samMask), [samMask]);

  useEffect(() => {
    const o = overlayRef.current;
    if (!o || !image) return;
    if (o.width !== image.width) o.width = image.width;
    if (o.height !== image.height) o.height = image.height;
    const ctx = o.getContext('2d')!;
    ctx.clearRect(0, 0, o.width, o.height);
    const lw = Math.max(1, image.width / 400);

    // Segmentation result, tinted, positioned at the crop origin.
    if (samTint) ctx.drawImage(samTint, crop?.x ?? 0, crop?.y ?? 0);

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
    for (const p of samPoints) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 * lw, 0, Math.PI * 2);
      ctx.fillStyle = p.label === 1 ? '#3ddc97' : '#ff5d5d';
      ctx.fill();
      ctx.lineWidth = lw * 1.5;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }, [image, crop, draft, lasso, tool, hover, samPoints, samTint]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (tool === 'lasso') clearLasso();
      if (tool === 'segment') clearSubject();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tool, clearLasso, clearSubject]);

  if (!image) return null;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toImage(e);
    if (tool === 'crop' && e.button === 0) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      drag.current = { x0: p.x, y0: p.y };
      setDraft({ x: p.x, y: p.y, w: 0, h: 0 });
    } else if (tool === 'lasso' && e.button === 0) {
      set({ lasso: [...lasso, p] });
    } else if (tool === 'segment' && (e.button === 0 || e.button === 2)) {
      const label: 0 | 1 = e.button === 2 || e.altKey ? 0 : 1;
      set({ samPoints: [...samPoints, { x: Math.round(p.x), y: Math.round(p.y), label }] });
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toImage(e);
    if (tool === 'lasso') setHover(p); // only the lasso preview follows the pointer
    if (drag.current) {
      const { x0, y0 } = drag.current;
      setDraft({ x: Math.min(x0, p.x), y: Math.min(y0, p.y), w: Math.abs(p.x - x0), h: Math.abs(p.y - y0) });
    }
  };

  const onPointerUp = () => {
    if (drag.current && draft) {
      drag.current = null;
      if (draft.w >= 8 && draft.h >= 8) {
        set({ crop: { x: Math.round(draft.x), y: Math.round(draft.y), w: Math.round(draft.w), h: Math.round(draft.h) }, samMask: null, depth: null });
      }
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
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={() => tool === 'lasso' && lasso.length >= 3 && set({ roiTool: 'none' })}
    >
      <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
        <canvas ref={imgRef} className="block max-h-full max-w-full rounded-sm shadow-2xl" style={{ aspectRatio: `${image.width} / ${image.height}` }} />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 size-full" />
      </div>
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">{HINTS[tool]}</div>
    </div>
  );
}
