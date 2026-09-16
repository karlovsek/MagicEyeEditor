import { useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, Blend, Brush, Circle, Droplets, Eraser, Hand, PaintBucket, Pentagon, Pipette, Redo2, Square, Undo2 } from 'lucide-react';
import { Button, Field, Section, Segmented, Slider, SwitchRow, Tip } from '@/app/components/ui';
import { createMask } from '@/core/mask/create';
import { useStore } from '@/app/store';
import { cn } from '@/app/lib/cn';
import { drawHistory, useDrawStore, type DrawTool } from './tools';

const TOOLS: { id: DrawTool; label: string; key: string; icon: LucideIcon }[] = [
  { id: 'brush', label: 'Brush', key: 'B', icon: Brush },
  { id: 'eraser', label: 'Eraser', key: 'E', icon: Eraser },
  { id: 'blur', label: 'Soften', key: 'U', icon: Droplets },
  { id: 'fill', label: 'Fill', key: 'F', icon: PaintBucket },
  { id: 'picker', label: 'Pick value', key: 'I', icon: Pipette },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse', key: 'O', icon: Circle },
  { id: 'polygon', label: 'Polygon', key: 'P', icon: Pentagon },
  { id: 'gradient', label: 'Gradient', key: 'G', icon: Blend },
  { id: 'pan', label: 'Pan', key: 'H', icon: Hand },
];

function ValueSwatch({ value, label, onChange }: { value: number; label: string; onChange: (v: number) => void }) {
  return (
    <Field label={label} value={String(value)}>
      <div className="flex items-center gap-2">
        <span className="size-8 shrink-0 rounded-md border border-line" style={{ background: `rgb(${value},${value},${value})` }} aria-hidden />
        <Slider min={0} max={255} step={1} value={[value]} onValueChange={([v]) => onChange(v)} />
      </div>
    </Field>
  );
}

export function DrawPanel() {
  const d = useDrawStore();
  const mask = useStore((s) => s.mask);
  const setMask = useStore((s) => s.setMask);
  const width = useStore((s) => s.params.width);
  const height = useStore((s) => s.params.height);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);

  // Drawing needs the mask on screen.
  useEffect(() => {
    if (view === 'stereogram') setView('split');
  }, [view, setView]);

  const brushLike = d.tool === 'brush' || d.tool === 'eraser' || d.tool === 'blur';

  const newBlank = () => {
    drawHistory.clear();
    d.bumpHistory();
    setMask(createMask(width, height, 0), { name: 'Drawing', source: 'draw', params: null, id: null });
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section
        title="Tools"
        action={
          <div className="flex gap-1">
            <Tip content="Undo (Ctrl+Z)" side="bottom">
              <Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!drawHistory.canUndo} onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))}>
                <Undo2 />
              </Button>
            </Tip>
            <Tip content="Redo (Ctrl+Y)" side="bottom">
              <Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!drawHistory.canRedo} onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }))}>
                <Redo2 />
              </Button>
            </Tip>
          </div>
        }
      >
        <div className="grid grid-cols-5 gap-1">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const on = d.tool === t.id;
            return (
              <Tip key={t.id} content={`${t.label} (${t.key})`} side="bottom">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={t.label}
                  onClick={() => d.set({ tool: t.id })}
                  className={cn(
                    'flex h-9 items-center justify-center rounded-md border border-transparent text-muted transition-colors hover:bg-raised hover:text-text',
                    on && 'border-accent bg-raised text-text',
                  )}
                >
                  <Icon className="size-4" />
                </button>
              </Tip>
            );
          })}
        </div>
      </Section>

      <Section title="Value">
        <ValueSwatch label={d.tool === 'gradient' ? 'Start' : 'Paint value'} value={d.value} onChange={(value) => d.set({ value })} />
        {d.tool === 'gradient' && <ValueSwatch label="End" value={d.secondary} onChange={(secondary) => d.set({ secondary })} />}
        <Button size="sm" variant="ghost" onClick={d.swapValues} className="self-start">
          <ArrowLeftRight /> Swap with {d.tool === 'gradient' ? 'end' : 'secondary'} ({d.secondary})
        </Button>
        <p className="text-[11px] text-muted">White is nearest to the viewer, black is the background.</p>
      </Section>

      {brushLike && (
        <Section title="Brush">
          <Field label="Size" value={`${d.size} px`}>
            <Slider min={1} max={400} step={1} value={[d.size]} onValueChange={([size]) => d.set({ size })} />
          </Field>
          <Field label="Hardness" value={`${Math.round(d.hardness * 100)}%`}>
            <Slider min={0} max={1} step={0.01} value={[d.hardness]} onValueChange={([hardness]) => d.set({ hardness })} />
          </Field>
          {d.tool !== 'blur' && (
            <Field label="Opacity" value={`${Math.round(d.opacity * 100)}%`}>
              <Slider min={0.05} max={1} step={0.01} value={[d.opacity]} onValueChange={([opacity]) => d.set({ opacity })} />
            </Field>
          )}
          <SwitchRow label="Pen pressure controls size" checked={d.pressureSize} onCheckedChange={(pressureSize) => d.set({ pressureSize })} />
        </Section>
      )}

      {d.tool === 'fill' && (
        <Section title="Fill">
          <Field label="Tolerance" value={String(d.tolerance)} hint="How different neighbouring values may be and still be filled.">
            <Slider min={0} max={255} step={1} value={[d.tolerance]} onValueChange={([tolerance]) => d.set({ tolerance })} />
          </Field>
        </Section>
      )}

      {d.tool === 'gradient' && (
        <Section title="Gradient">
          <Segmented
            value={d.gradientType}
            onValueChange={(gradientType) => d.set({ gradientType })}
            options={[
              { value: 'linear', label: 'Linear' },
              { value: 'radial', label: 'Radial' },
            ]}
            size="sm"
          />
          <p className="text-[11px] text-muted">Drag from the start value to the end value. The whole mask is replaced.</p>
        </Section>
      )}

      {d.tool === 'polygon' && <p className="text-[11px] text-muted">Click to add corners, double-click or press Enter to fill, Escape to cancel.</p>}

      <Section title="Canvas">
        <p className="text-xs text-muted">
          Editing {mask.width}×{mask.height}. Output is {width}×{height}.
        </p>
        <Button size="sm" variant="outline" onClick={newBlank} className="self-start">
          New blank mask at output size
        </Button>
      </Section>
    </div>
  );
}
