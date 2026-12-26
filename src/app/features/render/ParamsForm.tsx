import { Dices } from 'lucide-react';
import { Button, Field, NumberInput, Section, Segmented, SimpleSelect, Slider, SwitchRow } from '@/app/components/ui';
import { useStore } from '@/app/store';
import type { FitMode } from '@/core/mask/resize';
import { viewingInfo, type RenderMode, type Viewing } from '@/core/stereogram';

const SIZE_PRESETS = [
  { value: '800x600', label: '800 × 600' },
  { value: '1024x768', label: '1024 × 768' },
  { value: '1280x960', label: '1280 × 960' },
  { value: '1440x1080', label: '1440 × 1080' },
  { value: '1600x1200', label: '1600 × 1200' },
  { value: '1920x1080', label: '1920 × 1080' },
  { value: 'custom', label: 'Custom' },
] as const;

const FIT_OPTIONS: { value: FitMode; label: string; description: string }[] = [
  { value: 'contain', label: 'Fit inside', description: 'Whole mask visible, padded with background' },
  { value: 'cover', label: 'Fill', description: 'Crops the mask to fill the image' },
  { value: 'stretch', label: 'Stretch', description: 'Ignores aspect ratio' },
];

export function ParamsForm() {
  const params = useStore((s) => s.params);
  const setParams = useStore((s) => s.setParams);
  const patternName = useStore((s) => s.patternName);
  const setTool = useStore((s) => s.setTool);

  const sizeKey = `${params.width}x${params.height}`;
  const sizePreset = SIZE_PRESETS.some((p) => p.value === sizeKey) ? sizeKey : 'custom';
  const rd = params.randomDot;
  const info = viewingInfo(params);

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section title="Output">
        <Field label="Size">
          <SimpleSelect
            value={sizePreset}
            options={SIZE_PRESETS}
            aria-label="Image size"
            onValueChange={(v) => {
              if (v === 'custom') return;
              const [w, h] = v.split('x').map(Number);
              setParams({ width: w, height: h });
            }}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Width">
            <NumberInput value={params.width} min={64} max={8192} onChange={(w) => setParams({ width: Math.round(w) })} />
          </Field>
          <Field label="Height">
            <NumberInput value={params.height} min={64} max={8192} onChange={(h) => setParams({ height: Math.round(h) })} />
          </Field>
        </div>
        <Field label="Mask placement">
          <SimpleSelect value={params.fit} options={FIT_OPTIONS} onValueChange={(fit) => setParams({ fit })} aria-label="Mask placement" />
        </Field>
      </Section>

      <Section title="Viewing">
        <Field label="Resolution" value={`${Math.round(params.dpi)} dpi`} hint="90–96 matches a screen at 100 % zoom; use 150–300 for prints.">
          <Slider min={40} max={300} step={1} value={[params.dpi]} onValueChange={([dpi]) => setParams({ dpi })} />
        </Field>
        <Field label="Eye separation" value={`${params.eyeSepInches.toFixed(2)} in`}>
          <Slider min={2} max={3} step={0.05} value={[params.eyeSepInches]} onValueChange={([v]) => setParams({ eyeSepInches: v })} />
        </Field>
        <Field
          label="Technique"
          hint="Wall-eyed: relax your gaze as if looking through the screen; the two alignment dots drift into three. This is how Magic Eye books work. Cross-eyed: focus on a point in front of the screen. Depth is mirrored between the two, so an image made for one looks inside-out with the other."
        >
          <Segmented<Viewing>
            value={params.viewing}
            onValueChange={(viewing) => setParams({ viewing })}
            options={[
              { value: 'parallel', label: 'Wall-eyed' },
              { value: 'cross-eyed', label: 'Cross-eyed' },
            ]}
            size="sm"
          />
        </Field>
        <SwitchRow label="Alignment dots" hint="Two dots to help fuse the image" checked={params.helperDots} onCheckedChange={(helperDots) => setParams({ helperDots })} />
      </Section>

      <Section title="Depth">
        <Field
          label="Depth range"
          value={`${params.depthMin.toFixed(2)} – ${params.depthMax.toFixed(2)}`}
          hint={`Where the darkest and brightest mask values sit between the far plane and the viewer. Repeat ${info.repeatPx} px (≈${info.repeatCm.toFixed(1)} cm at 100 %), disparity ${info.disparityPx} px (${Math.round(info.disparityRatio * 100)} %). Under ~15 % is easiest to see.`}
        >
          <Slider
            min={0}
            max={1}
            step={0.01}
            minStepsBetweenThumbs={1}
            value={[params.depthMin, params.depthMax]}
            onValueChange={([a, b]) => setParams({ depthMin: a, depthMax: b })}
          />
        </Field>
        <Field label="Strength" value={params.mu.toFixed(2)} hint="Higher values pop more but are harder to fuse.">
          <Slider min={0.1} max={0.6} step={0.01} value={[params.mu]} onValueChange={([mu]) => setParams({ mu })} />
        </Field>
        <SwitchRow label="Invert mask" checked={params.invertDepth} onCheckedChange={(invertDepth) => setParams({ invertDepth })} />
      </Section>

      <Section title="Texture">
        <Segmented<RenderMode>
          value={params.mode}
          onValueChange={(mode) => setParams({ mode })}
          options={[
            { value: 'random-dot', label: 'Random dots' },
            { value: 'pattern', label: 'Pattern' },
          ]}
          size="sm"
          aria-label="Texture type"
        />
        {params.mode === 'random-dot' ? (
          <>
            <Field label="Density" value={`${Math.round(rd.density * 100)}%`}>
              <Slider min={0.05} max={0.95} step={0.01} value={[rd.density]} onValueChange={([density]) => setParams({ randomDot: { ...rd, density } })} />
            </Field>
            <Field label="Seed">
              <div className="flex gap-2">
                <NumberInput value={rd.seed} min={0} max={2 ** 31} onChange={(seed) => setParams({ randomDot: { ...rd, seed: Math.round(seed) } })} />
                <Button size="icon" aria-label="Random seed" onClick={() => setParams({ randomDot: { ...rd, seed: Math.floor(Math.random() * 1e9) } })}>
                  <Dices />
                </Button>
              </div>
            </Field>
            <SwitchRow label="Coloured dots" checked={rd.colored} onCheckedChange={(colored) => setParams({ randomDot: { ...rd, colored } })} />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Dots">
                <input type="color" className="h-8 w-full" value={rd.foreground} disabled={rd.colored} onChange={(e) => setParams({ randomDot: { ...rd, foreground: e.target.value } })} aria-label="Dot colour" />
              </Field>
              <Field label="Background">
                <input type="color" className="h-8 w-full" value={rd.background} onChange={(e) => setParams({ randomDot: { ...rd, background: e.target.value } })} aria-label="Background colour" />
              </Field>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 rounded-md border border-line px-2.5 py-2 text-xs">
              <span className={patternName ? 'text-text' : 'text-muted'}>{patternName ?? 'No pattern chosen'}</span>
              <Button size="sm" variant="ghost" onClick={() => setTool('library')}>
                Choose
              </Button>
            </div>
            <Field label="Tile width" value={`${params.pattern.tileScale.toFixed(2)}×`} hint="Relative to the far-plane separation. 1× repeats exactly once per background period.">
              <Slider min={0.5} max={2} step={0.05} value={[params.pattern.tileScale]} onValueChange={([tileScale]) => setParams({ pattern: { tileScale } })} />
            </Field>
          </>
        )}
      </Section>
    </div>
  );
}
