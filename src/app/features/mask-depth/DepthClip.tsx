import { useEffect, useMemo, useRef } from 'react';
import { Field, Segmented, Slider, SwitchRow } from '@/app/components/ui';
import { depthHistogram, normalizeDepth } from '@/core/depth';
import type { MaskBitmap } from '@/core/mask/types';
import { drawMaskToCanvas } from '@/app/lib/imageio';
import { useDepthStore, type BackgroundMode } from './depthStore';

interface Props {
  result: MaskBitmap | null;
}

export function DepthClip({ result }: Props) {
  const depth = useDepthStore((s) => s.depth);
  const near = useDepthStore((s) => s.near);
  const far = useDepthStore((s) => s.far);
  const invert = useDepthStore((s) => s.invert);
  const bgMode = useDepthStore((s) => s.bgMode);
  const bgThreshold = useDepthStore((s) => s.bgThreshold);
  const hasLasso = useDepthStore((s) => s.lasso.length >= 3);
  const hasSegment = useDepthStore((s) => s.samMask !== null);
  const set = useDepthStore((s) => s.set);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const histPath = useMemo(() => {
    if (!depth) return '';
    const h = depthHistogram(normalizeDepth(depth), 128);
    const max = Math.log1p(Math.max(1, ...Array.from(h)));
    const pts: string[] = [];
    for (let i = 0; i < h.length; i++) pts.push(`${(i / (h.length - 1)) * 100},${100 - (Math.log1p(h[i]) / max) * 100}`);
    return `M0,100 L${pts.join(' L')} L100,100 Z`;
  }, [depth]);

  useEffect(() => {
    if (result && canvasRef.current) drawMaskToCanvas(canvasRef.current, result);
  }, [result]);

  if (!depth) return null;
  const lo = Math.min(near, far);
  const hi = Math.max(near, far);

  const bgOptions: { value: BackgroundMode; label: string }[] = [
    { value: 'none', label: 'Keep all' },
    { value: 'threshold', label: 'Far cut-off' },
    ...(hasLasso ? [{ value: 'lasso' as const, label: 'Lasso' }] : []),
    ...(hasSegment ? [{ value: 'segment' as const, label: 'Subject' }] : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <Field label="Depth range" value={`${Math.round(lo * 100)}% – ${Math.round(hi * 100)}%`} hint="Left = far, right = near. Everything beyond the handles is clamped.">
        <div className="relative">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-12 w-full rounded-t-sm border border-b-0 border-line bg-ink" aria-hidden>
            <path d={histPath} className="fill-accent/50" />
            <rect x={lo * 100} y={0} width={(hi - lo) * 100} height={100} className="fill-accent/10" />
          </svg>
          <Slider min={0} max={1} step={0.005} minStepsBetweenThumbs={1} value={[lo, hi]} onValueChange={([a, b]) => set({ far: a, near: b })} className="-mt-1" />
        </div>
      </Field>
      <SwitchRow label="Flip near and far" checked={invert} onCheckedChange={(v) => set({ invert: v })} />
      <Field label="Background" hint="What becomes 0 (the far plane) regardless of estimated depth.">
        <Segmented<BackgroundMode> value={bgMode} onValueChange={(v) => set({ bgMode: v })} options={bgOptions} size="sm" className="w-full" />
      </Field>
      {bgMode === 'threshold' && (
        <Field label="Cut-off" value={`${Math.round(bgThreshold * 100)}%`} hint="Anything farther than this becomes background (0).">
          <Slider min={0} max={1} step={0.005} value={[bgThreshold]} onValueChange={([v]) => set({ bgThreshold: v })} />
        </Field>
      )}
      {result && (
        <canvas
          ref={canvasRef}
          className="checker w-full rounded-sm border border-line"
          style={{ aspectRatio: `${result.width} / ${result.height}` }}
          aria-label="Resulting depth mask"
        />
      )}
    </div>
  );
}
