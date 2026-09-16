import { useEffect, useRef } from 'react';
import { PROCEDURAL_KINDS, proceduralMask, type ProceduralKind } from '@/core/mask/procedural';
import { drawMaskToCanvas } from '@/app/lib/imageio';
import { useStore } from '@/app/store';
import { cn } from '@/app/lib/cn';

const LABELS: Record<ProceduralKind, string> = {
  sphere: 'Sphere',
  cone: 'Cone',
  ripples: 'Ripples',
  steps: 'Steps',
  saddle: 'Saddle',
  donut: 'Donut',
};

function Thumb({ kind }: { kind: ProceduralKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawMaskToCanvas(ref.current, proceduralMask(kind, 96, 72));
  }, [kind]);
  return <canvas ref={ref} className="block h-auto w-full rounded-sm" width={96} height={72} />;
}

/** Built-in procedural masks; a quick way to try the renderer. */
export function SampleMasks() {
  const setMask = useStore((s) => s.setMask);
  const current = useStore((s) => (s.maskSource === 'sample' ? (s.maskSourceParams?.kind as string) : null));
  const w = useStore((s) => s.params.width);
  const h = useStore((s) => s.params.height);
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-xs text-muted">Sample shapes. Click one to load it as the current mask.</p>
      <div className="grid grid-cols-2 gap-2">
        {PROCEDURAL_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => setMask(proceduralMask(kind, w, h), { name: LABELS[kind], source: 'sample', params: { kind } })}
            className={cn(
              'flex flex-col gap-1 rounded-md border border-line p-1.5 text-left text-xs transition-colors hover:border-muted',
              current === kind && 'border-accent',
            )}
          >
            <Thumb kind={kind} />
            <span className="px-0.5">{LABELS[kind]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
