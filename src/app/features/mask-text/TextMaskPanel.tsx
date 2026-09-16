import { useEffect, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Type as TypeIcon } from 'lucide-react';
import { Button, Field, Section, Segmented, SimpleSelect, Slider, SwitchRow, Textarea } from '@/app/components/ui';
import { applyDepthStyle, type DepthStyle, type TextAlign } from '@/core/text';
import { useStore } from '@/app/store';
import { CURATED_FONTS, canQueryLocalFonts, loadLocalFonts, type FontOption } from './fonts';
import { rasterizeText } from './canvasRasterizer';

interface TextState {
  text: string;
  family: string;
  weight: number;
  italic: boolean;
  fontSize: number;
  fit: boolean;
  lineHeight: number;
  letterSpacing: number;
  align: TextAlign;
  padding: number;
  style: DepthStyle;
}

const DEFAULT_TEXT: TextState = {
  text: 'MAGIC\nEYE',
  family: 'Inter Variable',
  weight: 800,
  italic: false,
  fontSize: 160,
  fit: true,
  lineHeight: 1.05,
  letterSpacing: 0,
  align: 'center',
  padding: 40,
  style: { kind: 'bevel', radius: 18, profile: 'round', plateau: 255 },
};

const STYLE_KINDS = [
  { value: 'flat', label: 'Flat' },
  { value: 'gradient', label: 'Gradient' },
  { value: 'bevel', label: 'Bevel' },
] as const;

/** Keeps the panel's settings across tool switches within a session. */
let remembered: TextState = DEFAULT_TEXT;

export function TextMaskPanel() {
  const setMask = useStore((s) => s.setMask);
  const width = useStore((s) => s.params.width);
  const height = useStore((s) => s.params.height);
  const [st, setSt] = useState<TextState>(remembered);
  const [fonts, setFonts] = useState<FontOption[]>(CURATED_FONTS);
  const [fontError, setFontError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);

  const update = (patch: Partial<TextState>) => setSt((s) => ({ ...s, ...patch }));
  const updateStyle = (patch: Partial<DepthStyle>) => setSt((s) => ({ ...s, style: { ...s.style, ...patch } as DepthStyle }));

  // Re-rasterize (debounced) whenever anything changes.
  useEffect(() => {
    remembered = st;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const gen = ++generation.current;
      try {
        const { mask } = await rasterizeText({
          text: st.text,
          font: { family: st.family, weight: st.weight, italic: st.italic },
          layout: { fontSize: st.fontSize, lineHeight: st.lineHeight, letterSpacing: st.letterSpacing, align: st.align, padding: st.padding },
          width,
          height,
          fit: st.fit,
        });
        if (gen !== generation.current) return;
        const depth = applyDepthStyle(mask, st.style);
        const firstLine = st.text.split('\n').find((l) => l.trim()) ?? 'Text';
        setMask(depth, { name: `Text: ${firstLine.trim().slice(0, 24)}`, source: 'text', params: { ...st } });
      } catch (e) {
        console.warn('[text] rasterize failed', e);
      }
    }, 120);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [st, width, height, setMask]);

  const loadSystemFonts = async () => {
    try {
      const local = await loadLocalFonts();
      const known = new Set(CURATED_FONTS.map((f) => f.family));
      setFonts([...CURATED_FONTS, ...local.filter((f) => !known.has(f.family))]);
      setFontError(null);
    } catch (e) {
      setFontError(e instanceof Error ? e.message : 'Could not read system fonts');
    }
  };

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section title="Words">
        <Textarea value={st.text} onChange={(e) => update({ text: e.target.value })} rows={3} spellCheck={false} aria-label="Text to render" />
        <Field label="Alignment">
          <Segmented<TextAlign>
            value={st.align}
            onValueChange={(align) => update({ align })}
            options={[
              { value: 'left', label: <AlignLeft />, title: 'Left' },
              { value: 'center', label: <AlignCenter />, title: 'Centre' },
              { value: 'right', label: <AlignRight />, title: 'Right' },
            ]}
            size="sm"
            aria-label="Alignment"
          />
        </Field>
      </Section>

      <Section
        title="Font"
        action={
          canQueryLocalFonts() && fonts.length === CURATED_FONTS.length ? (
            <Button size="sm" variant="ghost" onClick={loadSystemFonts}>
              <TypeIcon /> System fonts
            </Button>
          ) : undefined
        }
      >
        <SimpleSelect
          value={st.family}
          options={fonts.map((f) => ({ value: f.family, label: f.label }))}
          onValueChange={(family) => update({ family })}
          aria-label="Font family"
        />
        {fontError && <p className="text-[11px] text-danger">{fontError}</p>}
        <Field label="Weight" value={String(st.weight)}>
          <Slider min={100} max={900} step={100} value={[st.weight]} onValueChange={([weight]) => update({ weight })} />
        </Field>
        <SwitchRow label="Italic" checked={st.italic} onCheckedChange={(italic) => update({ italic })} />
        <SwitchRow label="Fit to image" hint="Scale the text block to fill the output" checked={st.fit} onCheckedChange={(fit) => update({ fit })} />
        {!st.fit && (
          <Field label="Size" value={`${st.fontSize} px`}>
            <Slider min={12} max={600} step={2} value={[st.fontSize]} onValueChange={([fontSize]) => update({ fontSize })} />
          </Field>
        )}
        <Field label="Margin" value={`${st.padding} px`}>
          <Slider min={0} max={200} step={2} value={[st.padding]} onValueChange={([padding]) => update({ padding })} />
        </Field>
        <Field label="Line height" value={st.lineHeight.toFixed(2)}>
          <Slider min={0.7} max={2} step={0.05} value={[st.lineHeight]} onValueChange={([lineHeight]) => update({ lineHeight })} />
        </Field>
        <Field label="Letter spacing" value={`${st.letterSpacing} px`}>
          <Slider min={-10} max={60} step={1} value={[st.letterSpacing]} onValueChange={([letterSpacing]) => update({ letterSpacing })} />
        </Field>
      </Section>

      <Section title="Depth shape">
        <Segmented
          value={st.style.kind}
          onValueChange={(kind) => {
            if (kind === 'flat') update({ style: { kind, level: 255 } });
            else if (kind === 'gradient') update({ style: { kind, direction: 'vertical', from: 255, to: 90 } });
            else update({ style: { kind, radius: 18, profile: 'round', plateau: 255 } });
          }}
          options={STYLE_KINDS}
          size="sm"
          aria-label="Depth shape"
        />
        {st.style.kind === 'flat' && (
          <Field label="Height" value={String(st.style.level)} hint="How far the letters stand out from the background.">
            <Slider min={16} max={255} step={1} value={[st.style.level]} onValueChange={([level]) => updateStyle({ level })} />
          </Field>
        )}
        {st.style.kind === 'gradient' && (
          <>
            <Field label="Direction">
              <Segmented
                value={st.style.direction}
                onValueChange={(direction) => updateStyle({ direction })}
                options={[
                  { value: 'vertical', label: 'Top to bottom' },
                  { value: 'horizontal', label: 'Left to right' },
                ]}
                size="sm"
              />
            </Field>
            <Field label="Start height" value={String(st.style.from)}>
              <Slider min={0} max={255} step={1} value={[st.style.from]} onValueChange={([from]) => updateStyle({ from })} />
            </Field>
            <Field label="End height" value={String(st.style.to)}>
              <Slider min={0} max={255} step={1} value={[st.style.to]} onValueChange={([to]) => updateStyle({ to })} />
            </Field>
          </>
        )}
        {st.style.kind === 'bevel' && (
          <>
            <Field label="Bevel width" value={`${st.style.radius} px`}>
              <Slider min={1} max={80} step={1} value={[st.style.radius]} onValueChange={([radius]) => updateStyle({ radius })} />
            </Field>
            <Field label="Profile">
              <Segmented
                value={st.style.profile}
                onValueChange={(profile) => updateStyle({ profile })}
                options={[
                  { value: 'linear', label: 'Chamfer' },
                  { value: 'round', label: 'Rounded' },
                ]}
                size="sm"
              />
            </Field>
            <Field label="Height" value={String(st.style.plateau)}>
              <Slider min={16} max={255} step={1} value={[st.style.plateau]} onValueChange={([plateau]) => updateStyle({ plateau })} />
            </Field>
          </>
        )}
      </Section>

      <p className="text-[11px] text-muted">
        The mask updates as you type and follows the output size ({width}×{height}). Save it from the Library when you like it.
      </p>
    </div>
  );
}
