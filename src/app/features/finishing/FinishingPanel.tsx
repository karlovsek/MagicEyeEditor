import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Save, Trash2 } from 'lucide-react';
import { Button, Field, Input, Section, SimpleSelect, Slider, SwitchRow } from '@/app/components/ui';
import { COMPOSE_MODES, histogram, IDENTITY_LEVELS } from '@/core/mask';
import { encodeMaskPng } from '@/core/png';
import { useStore } from '@/app/store';
import { isDefaultFinishing } from '@/app/store/maskSlice';
import { downloadBytes } from '@/app/lib/download';

function Histogram({ data }: { data: Uint32Array }) {
  const path = useMemo(() => {
    const max = Math.log1p(Math.max(1, ...Array.from(data)));
    const pts: string[] = [];
    for (let i = 0; i < 256; i++) pts.push(`${(i / 255) * 100},${100 - (Math.log1p(data[i]) / max) * 100}`);
    return `M0,100 L${pts.join(' L')} L100,100 Z`;
  }, [data]);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-14 w-full rounded-sm border border-line bg-ink" aria-label="Mask value histogram">
      <path d={path} className="fill-accent/60" />
    </svg>
  );
}

export function FinishingPanel() {
  const f = useStore((s) => s.finishing);
  const setFinishing = useStore((s) => s.setFinishing);
  const resetFinishing = useStore((s) => s.resetFinishing);
  const bakeFinishing = useStore((s) => s.bakeFinishing);
  const layers = useStore((s) => s.layers);
  const updateLayer = useStore((s) => s.updateLayer);
  const removeLayer = useStore((s) => s.removeLayer);
  const moveLayer = useStore((s) => s.moveLayer);
  const effective = useStore((s) => s.effectiveMask);
  const maskName = useStore((s) => s.maskName);
  const maskSource = useStore((s) => s.maskSource);
  const maskSourceParams = useStore((s) => s.maskSourceParams);
  const saveMaskToLibrary = useStore((s) => s.saveMaskToLibrary);
  const dbReady = useStore((s) => s.dbStatus === 'ready');
  const [saveName, setSaveName] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  const hist = useMemo(() => histogram(effective), [effective]);
  const dirty = !isDefaultFinishing(f) || layers.length > 0;

  const exportPng = () => {
    const safe = (maskName || 'mask').replace(/[^\w.-]+/g, '_');
    downloadBytes(encodeMaskPng(effective), `${safe}.png`, 'image/png');
  };

  const save = async () => {
    const name = saveName.trim() || maskName;
    const id = await saveMaskToLibrary(effective, name, maskSource, maskSourceParams, encodeMaskPng(effective));
    setSaved(id ? name : null);
    setSaveName('');
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section
        title="Levels"
        action={
          <Button size="sm" variant="ghost" onClick={resetFinishing} disabled={isDefaultFinishing(f)}>
            Reset
          </Button>
        }
      >
        <Histogram data={hist} />
        <Field label="Input range" value={`${f.levels.inBlack} – ${f.levels.inWhite}`}>
          <Slider
            min={0}
            max={255}
            step={1}
            minStepsBetweenThumbs={1}
            value={[f.levels.inBlack, f.levels.inWhite]}
            onValueChange={([inBlack, inWhite]) => setFinishing({ levels: { ...f.levels, inBlack, inWhite } })}
          />
        </Field>
        <Field label="Output range" value={`${f.levels.outBlack} – ${f.levels.outWhite}`} hint="Lift the black point to keep the background off the far plane.">
          <Slider
            min={0}
            max={255}
            step={1}
            value={[f.levels.outBlack, f.levels.outWhite]}
            onValueChange={([outBlack, outWhite]) => setFinishing({ levels: { ...f.levels, outBlack, outWhite } })}
          />
        </Field>
        <Field label="Gamma" value={f.levels.gamma.toFixed(2)}>
          <Slider min={0.2} max={4} step={0.02} value={[f.levels.gamma]} onValueChange={([gamma]) => setFinishing({ levels: { ...f.levels, gamma } })} />
        </Field>
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setFinishing({ levels: { ...IDENTITY_LEVELS, gamma: f.levels.gamma } })}>
          Reset range
        </Button>
      </Section>

      <Section title="Edges">
        <Field label="Blur" value={f.blur ? `${f.blur.toFixed(1)} px` : 'off'} hint="Softens everything, including the interior.">
          <Slider min={0} max={40} step={0.5} value={[f.blur]} onValueChange={([blur]) => setFinishing({ blur })} />
        </Field>
        <Field label="Feather" value={f.feather ? `${f.feather.toFixed(1)} px` : 'off'} hint="Softens only the silhouette against the background.">
          <Slider min={0} max={40} step={0.5} value={[f.feather]} onValueChange={([feather]) => setFinishing({ feather })} />
        </Field>
        <SwitchRow label="Threshold" hint="Snap to pure black and white" checked={f.thresholdOn} onCheckedChange={(thresholdOn) => setFinishing({ thresholdOn })} />
        {f.thresholdOn && (
          <Field label="Cut-off" value={String(f.threshold)}>
            <Slider min={1} max={254} step={1} value={[f.threshold]} onValueChange={([threshold]) => setFinishing({ threshold })} />
          </Field>
        )}
      </Section>

      <Section title="Orientation">
        <SwitchRow label="Invert" hint="Swap near and far" checked={f.invert} onCheckedChange={(invert) => setFinishing({ invert })} />
        <SwitchRow label="Flip horizontally" checked={f.flipX} onCheckedChange={(flipX) => setFinishing({ flipX })} />
        <SwitchRow label="Flip vertically" checked={f.flipY} onCheckedChange={(flipY) => setFinishing({ flipY })} />
      </Section>

      <Section title={`Layers${layers.length ? ` (${layers.length})` : ''}`}>
        {layers.length === 0 ? (
          <p className="text-xs text-muted">Add a library mask as a layer to combine shapes. Layers stack on top of the base mask in order.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {layers.map((l, i) => (
              <li key={l.id} className="flex flex-col gap-2 rounded-md border border-line p-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={l.visible ? 'Hide layer' : 'Show layer'}
                    className="rounded p-1 text-muted hover:text-text"
                    onClick={() => updateLayer(l.id, { visible: !l.visible })}
                  >
                    {l.visible ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                  </button>
                  <span className="min-w-0 flex-1 truncate text-xs">{l.name}</span>
                  <Button size="icon-sm" variant="ghost" aria-label="Move layer down" disabled={i === 0} onClick={() => moveLayer(l.id, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Move layer up" disabled={i === layers.length - 1} onClick={() => moveLayer(l.id, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label="Remove layer" onClick={() => removeLayer(l.id)}>
                    <Trash2 />
                  </Button>
                </div>
                <SimpleSelect value={l.mode} options={COMPOSE_MODES} onValueChange={(mode) => updateLayer(l.id, { mode })} aria-label="Blend mode" />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Offset x" value={`${l.dx}`}>
                    <Slider min={-effective.width} max={effective.width} step={1} value={[l.dx]} onValueChange={([dx]) => updateLayer(l.id, { dx })} />
                  </Field>
                  <Field label="Offset y" value={`${l.dy}`}>
                    <Slider min={-effective.height} max={effective.height} step={1} value={[l.dy]} onValueChange={([dy]) => updateLayer(l.id, { dy })} />
                  </Field>
                </div>
                <Field label="Opacity" value={`${Math.round(l.opacity * 100)}%`}>
                  <Slider min={0} max={1} step={0.01} value={[l.opacity]} onValueChange={([opacity]) => updateLayer(l.id, { opacity })} />
                </Field>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Result">
        <p className="text-xs text-muted">
          {dirty ? 'Adjustments are applied on top of the mask. Bake them in to keep editing from here.' : 'No adjustments applied.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={bakeFinishing} disabled={!dirty}>
            Bake into mask
          </Button>
          <Button size="sm" variant="outline" onClick={exportPng}>
            <Download /> Export PNG
          </Button>
        </div>
        <div className="flex gap-2">
          <Input placeholder={`Save as “${maskName}”`} value={saveName} onChange={(e) => setSaveName(e.target.value)} />
          <Button size="sm" variant="primary" onClick={save} disabled={!dbReady}>
            <Save /> Save
          </Button>
        </div>
        {saved && <p className="text-[11px] text-ok">Saved “{saved}” to the library.</p>}
      </Section>
    </div>
  );
}
