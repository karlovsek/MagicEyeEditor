import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { drawGradient, fillEllipse, fillPolygon, fillRect, floodFill, type Point, type Rect } from '@/core/mask/draw';
import type { MaskBitmap } from '@/core/mask/types';
import { drawMaskToCanvas } from '@/app/lib/imageio';
import { useStore } from '@/app/store';
import { cn } from '@/app/lib/cn';
import { StrokeRenderer, type StrokePoint } from './brush';
import { drawHistory, TOOL_SHORTCUTS, useDrawStore } from './tools';

interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

function isEditableTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

/** Interactive editor for the current mask. Zoom with the wheel, pan with space/middle drag. */
export function DrawCanvas() {
  const mask = useStore((s) => s.mask);
  const maskSource = useStore((s) => s.maskSource);
  const setMask = useStore((s) => s.setMask);
  const draw = useDrawStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<ViewState>({ zoom: 1, panX: 0, panY: 0 });
  const [spaceDown, setSpaceDown] = useState(false);

  const stroke = useRef<{ renderer: StrokeRenderer; points: StrokePoint[] } | null>(null);
  const drag = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const polygon = useRef<Point[]>([]);
  const pan = useRef<{ sx: number; sy: number; panX: number; panY: number } | null>(null);
  const cursor = useRef<Point | null>(null);
  const publishPending = useRef(false);

  // Mask → visible canvas.
  useEffect(() => {
    if (canvasRef.current) drawMaskToCanvas(canvasRef.current, mask);
  }, [mask]);

  const fitView = useCallback(() => {
    const c = containerRef.current;
    if (!c) return;
    const zoom = Math.max(0.05, Math.min((c.clientWidth - 32) / mask.width, (c.clientHeight - 32) / mask.height));
    setView({ zoom, panX: (c.clientWidth - mask.width * zoom) / 2, panY: (c.clientHeight - mask.height * zoom) / 2 });
  }, [mask.width, mask.height]);

  useEffect(() => {
    fitView();
  }, [fitView]);

  // Non-passive wheel listener for zoom.
  useEffect(() => {
    const c = containerRef.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = c.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setView((v) => {
        const zoom = Math.min(32, Math.max(0.05, v.zoom * Math.pow(1.0015, -e.deltaY)));
        const k = zoom / v.zoom;
        return { zoom, panX: cx - (cx - v.panX) * k, panY: cy - (cy - v.panY) * k };
      });
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, []);

  /** Push the in-place edited pixels to the store (new object, same buffer) so previews update. */
  const publish = useCallback(
    (final: boolean) => {
      const m: MaskBitmap = { width: mask.width, height: mask.height, data: mask.data };
      setMask(m, maskSource === 'draw' ? { id: null } : { name: 'Drawing', source: 'draw', params: null, id: null });
      if (final) publishPending.current = false;
    },
    [mask, maskSource, setMask],
  );

  const publishThrottled = useCallback(() => {
    if (publishPending.current) return;
    publishPending.current = true;
    requestAnimationFrame(() => {
      if (!publishPending.current) return;
      publishPending.current = false;
      if (canvasRef.current) drawMaskToCanvas(canvasRef.current, mask);
      publish(false);
    });
  }, [mask, publish]);

  const commit = useCallback(
    (dirty: Rect | null) => {
      drawHistory.commit(mask, dirty);
      draw.bumpHistory();
      publish(true);
    },
    [mask, draw, publish],
  );

  const undo = useCallback(() => {
    if (drawHistory.undo(mask)) {
      draw.bumpHistory();
      publish(true);
    }
  }, [mask, draw, publish]);

  const redo = useCallback(() => {
    if (drawHistory.redo(mask)) {
      draw.bumpHistory();
      publish(true);
    }
  }, [mask, draw, publish]);

  const closePolygon = useCallback(() => {
    const pts = polygon.current;
    polygon.current = [];
    if (pts.length >= 3) {
      drawHistory.begin(mask);
      commit(fillPolygon(mask, pts, draw.value));
    }
    drawOverlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mask, draw.value, commit]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.code === 'Space') {
        setSpaceDown(true);
        e.preventDefault();
        return;
      }
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k in TOOL_SHORTCUTS) draw.set({ tool: TOOL_SHORTCUTS[k] });
      else if (k === '[') draw.set({ size: Math.max(1, Math.round(draw.size / 1.2)) });
      else if (k === ']') draw.set({ size: Math.min(600, Math.round(draw.size * 1.2)) });
      else if (k === 'x') draw.swapValues();
      else if (k === 'escape') {
        polygon.current = [];
        drawOverlay();
      } else if (k === 'enter' && draw.tool === 'polygon') closePolygon();
      else if (k === '0') fitView();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw, undo, redo, closePolygon, fitView]);

  const toMask = (e: { clientX: number; clientY: number }): Point => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * mask.width, y: ((e.clientY - r.top) / r.height) * mask.height };
  };

  function drawOverlay() {
    const o = overlayRef.current;
    if (!o) return;
    if (o.width !== mask.width) o.width = mask.width;
    if (o.height !== mask.height) o.height = mask.height;
    const ctx = o.getContext('2d')!;
    ctx.clearRect(0, 0, o.width, o.height);
    const lw = Math.max(0.75, 1.5 / view.zoom);
    ctx.lineWidth = lw;
    ctx.setLineDash([]);

    const d = drag.current;
    if (d && (draw.tool === 'rect' || draw.tool === 'ellipse' || draw.tool === 'gradient')) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.setLineDash([4 * lw, 3 * lw]);
      ctx.beginPath();
      if (draw.tool === 'rect') ctx.rect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
      else if (draw.tool === 'ellipse') ctx.ellipse((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, Math.abs(d.x1 - d.x0) / 2, Math.abs(d.y1 - d.y0) / 2, 0, 0, Math.PI * 2);
      else {
        ctx.moveTo(d.x0, d.y0);
        ctx.lineTo(d.x1, d.y1);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const pts = polygon.current;
    if (pts.length) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
      if (cursor.current) ctx.lineTo(cursor.current.x, cursor.current.y);
      ctx.stroke();
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3 * lw, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
    }
    const c = cursor.current;
    if (c && (draw.tool === 'brush' || draw.tool === 'eraser' || draw.tool === 'blur')) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, draw.size / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(c.x, c.y, draw.size / 2 + lw, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const panning = () => spaceDown || draw.tool === 'pan';

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (e.button === 1 || (e.button === 0 && panning())) {
      pan.current = { sx: e.clientX, sy: e.clientY, panX: view.panX, panY: view.panY };
      return;
    }
    if (e.button !== 0) return;
    const p = toMask(e);
    switch (draw.tool) {
      case 'brush':
      case 'eraser':
      case 'blur': {
        drawHistory.begin(mask);
        const renderer = new StrokeRenderer(mask, {
          size: draw.size,
          hardness: draw.hardness,
          opacity: draw.opacity,
          pressureSize: draw.pressureSize && e.pointerType === 'pen',
          value: draw.tool === 'eraser' ? 0 : draw.value,
          mode: draw.tool === 'blur' ? 'blur' : 'paint',
        });
        const points = [{ x: p.x, y: p.y, pressure: e.pressure || 0.5 }];
        stroke.current = { renderer, points };
        renderer.update(points);
        publishThrottled();
        break;
      }
      case 'fill': {
        drawHistory.begin(mask);
        commit(floodFill(mask, p.x, p.y, draw.value, draw.tolerance));
        break;
      }
      case 'picker': {
        const v = mask.data[Math.floor(p.y) * mask.width + Math.floor(p.x)];
        if (v !== undefined) draw.set({ value: v });
        break;
      }
      case 'rect':
      case 'ellipse':
      case 'gradient':
        drag.current = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        drawOverlay();
        break;
      case 'polygon':
        polygon.current = [...polygon.current, p];
        drawOverlay();
        break;
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current) {
      const { sx, sy, panX, panY } = pan.current;
      setView((v) => ({ ...v, panX: panX + (e.clientX - sx), panY: panY + (e.clientY - sy) }));
      return;
    }
    const p = toMask(e);
    cursor.current = p;
    if (stroke.current) {
      // Coalesce high-frequency pointer events when available.
      const native = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
      const events = native.getCoalescedEvents?.() ?? [native];
      for (const ev of events) {
        const q = toMask(ev);
        stroke.current.points.push({ x: q.x, y: q.y, pressure: ev.pressure || 0.5 });
      }
      stroke.current.renderer.update(stroke.current.points);
      publishThrottled();
    } else if (drag.current) {
      drag.current.x1 = p.x;
      drag.current.y1 = p.y;
    }
    drawOverlay();
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pan.current) {
      pan.current = null;
      return;
    }
    if (stroke.current) {
      const dirty = stroke.current.renderer.update(stroke.current.points);
      stroke.current = null;
      commit(dirty);
      return;
    }
    const d = drag.current;
    if (d) {
      drag.current = null;
      const p = toMask(e);
      d.x1 = p.x;
      d.y1 = p.y;
      drawHistory.begin(mask);
      if (draw.tool === 'rect') commit(fillRect(mask, d.x0, d.y0, d.x1, d.y1, draw.value));
      else if (draw.tool === 'ellipse') commit(fillEllipse(mask, (d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, Math.abs(d.x1 - d.x0) / 2, Math.abs(d.y1 - d.y0) / 2, draw.value));
      else commit(drawGradient(mask, { type: draw.gradientType, x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, from: draw.value, to: draw.secondary }));
      drawOverlay();
    }
  };

  const cursorClass = panning() ? 'cursor-grab' : draw.tool === 'picker' ? 'cursor-crosshair' : draw.tool === 'fill' ? 'cursor-cell' : 'cursor-none';

  return (
    <div
      ref={containerRef}
      className={cn('relative min-w-0 flex-1 overflow-hidden rounded-sm touch-none select-none', cursorClass)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        cursor.current = null;
        drawOverlay();
      }}
      onDoubleClick={() => draw.tool === 'polygon' && closePolygon()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="absolute top-0 left-0 shadow-2xl"
        style={{
          width: mask.width,
          height: mask.height,
          transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
          transformOrigin: '0 0',
          imageRendering: view.zoom > 1.5 ? 'pixelated' : 'auto',
        }}
      >
        <canvas ref={canvasRef} className="checker absolute inset-0 block" width={mask.width} height={mask.height} />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 block" width={mask.width} height={mask.height} />
      </div>
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">
        {Math.round(view.zoom * 100)}% · wheel zooms, space + drag pans, 0 fits
      </div>
    </div>
  );
}
