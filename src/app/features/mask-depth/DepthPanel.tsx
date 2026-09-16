import { useEffect, useMemo, useRef } from 'react';
import { Crop, ImagePlus, Lasso, Sparkles, X } from 'lucide-react';
import { Button, Field, Section, Segmented, SimpleSelect } from '@/app/components/ui';
import { availableDtypes, depthModels, depthToMask, normalizeDepth, type ModelsManifest } from '@/core/depth';
import { createMask } from '@/core/mask/create';
import { cropRgba } from '@/core/mask/crop';
import { fillPolygon } from '@/core/mask/draw';
import type { MaskBitmap } from '@/core/mask/types';
import { fileToRgba } from '@/app/lib/imageio';
import { quickHash } from '@/app/lib/hash';
import { isMockMl } from '@/app/lib/workers';
import { useStore } from '@/app/store';
import { useDepthStore, type RoiTool } from './depthStore';
import { ModelStatus } from './ModelStatus';
import { DepthClip } from './DepthClip';

const MAX_SIDE = 1024;

export function DepthPanel() {
  const d = useDepthStore();
  const settings = useStore((s) => s.settings);
  const setSetting = useStore((s) => s.setSetting);
  const setMask = useStore((s) => s.setMask);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (view === 'stereogram') setView('split');
  }, [view, setView]);

  useEffect(() => {
    if (d.manifest === 'unknown') void d.checkModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paste an image from the clipboard while this panel is open.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) void openImage(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openImage = async (file: File) => {
    const rgba = await fileToRgba(file, MAX_SIDE);
    d.set({
      image: rgba,
      imageName: file.name.replace(/\.[^.]+$/, '') || 'Photo',
      imageKey: quickHash(rgba.data, `${rgba.width}x${rgba.height}`),
      crop: null,
      lasso: [],
      depth: null,
      status: 'idle',
      error: null,
      roiTool: 'none',
    });
  };

  const models = depthModels();
  const manifest = typeof d.manifest === 'object' && d.manifest ? (d.manifest as ModelsManifest) : null;
  const repo = settings.depthModel;
  const spec = models.find((m) => m.repo === repo) ?? models[0];
  const dtypes = isMockMl() ? spec.dtypes : availableDtypes(spec, manifest);
  const dtype = dtypes.includes(settings.depthDtype) ? settings.depthDtype : (dtypes[0] ?? settings.depthDtype);

  const region = useMemo(() => (d.image ? cropRgba(d.image, d.crop) : null), [d.image, d.crop]);
  const regionKey = d.imageKey + JSON.stringify(d.crop);

  const runEstimate = () => {
    if (!region) return;
    void d.estimate(spec.repo, dtype, region, regionKey);
  };

  // Resulting mask: depth → clip → background handling. Recomputed live and pushed to the store.
  const result: MaskBitmap | null = useMemo(() => {
    if (!d.depth || !d.image) return null;
    let background: MaskBitmap | null = null;
    if (d.bgMode === 'lasso' && d.lasso.length >= 3) {
      const bg = createMask(d.depth.width, d.depth.height, 0);
      const ox = d.crop?.x ?? 0;
      const oy = d.crop?.y ?? 0;
      fillPolygon(bg, d.lasso.map((p) => ({ x: p.x - ox, y: p.y - oy })), 255);
      background = bg;
    } else if (d.bgMode === 'threshold') {
      const n = normalizeDepth(d.depth);
      const bg = createMask(d.depth.width, d.depth.height, 0);
      const cut = d.invert ? 1 - d.bgThreshold : d.bgThreshold;
      for (let i = 0; i < n.data.length; i++) bg.data[i] = (d.invert ? n.data[i] <= cut : n.data[i] >= cut) ? 255 : 0;
      background = bg;
    }
    return depthToMask(d.depth, { near: d.near, far: d.far, invert: d.invert, background });
  }, [d.depth, d.image, d.near, d.far, d.invert, d.bgMode, d.bgThreshold, d.lasso, d.crop]);

  useEffect(() => {
    if (result) setMask(result, { name: `Photo: ${d.imageName ?? 'depth'}`, source: 'depth', params: null, id: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section title="Photo">
        <div
          className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line p-4 text-center text-xs text-muted"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith('image/'));
            if (f) void openImage(f);
          }}
        >
          <ImagePlus className="size-6" />
          {d.image ? (
            <span className="text-text">
              {d.imageName}, {d.image.width}×{d.image.height}
            </span>
          ) : (
            <span>Drop a photo here, paste one from the clipboard, or open a file. Large photos are scaled to {MAX_SIDE} px.</span>
          )}
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            {d.image ? 'Open another' : 'Open photo'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void openImage(f);
              e.target.value = '';
            }}
          />
        </div>
      </Section>

      {d.image && (
        <Section title="Region">
          <Segmented<RoiTool>
            value={d.roiTool}
            onValueChange={(roiTool) => d.set({ roiTool })}
            options={[
              { value: 'none', label: 'Whole photo' },
              { value: 'crop', label: <><Crop /> Crop</>, title: 'Drag a rectangle' },
              { value: 'lasso', label: <><Lasso /> Lasso</>, title: 'Outline the subject' },
            ]}
            size="sm"
            className="w-full"
            aria-label="Region tool"
          />
          <div className="flex flex-wrap gap-2 text-[11px] text-muted">
            {d.crop ? (
              <Button size="sm" variant="ghost" onClick={() => d.set({ crop: null, depth: null })}>
                <X /> Crop {d.crop.w}×{d.crop.h}
              </Button>
            ) : (
              <span className="self-center">No crop.</span>
            )}
            {d.lasso.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => d.set({ lasso: [], bgMode: d.bgMode === 'lasso' ? 'none' : d.bgMode })}>
                <X /> Lasso ({d.lasso.length} points)
              </Button>
            ) : (
              <span className="self-center">No lasso.</span>
            )}
          </div>
          <p className="text-[11px] text-muted">Cropping runs the model on just that part. The lasso becomes a background cut-out after estimation.</p>
        </Section>
      )}

      <Section title="Model">
        <Field label="Depth model">
          <SimpleSelect
            value={spec.repo}
            options={models.map((m) => ({ value: m.repo, label: m.label, description: `${m.sizeMb} MB` }))}
            onValueChange={(v) => setSetting('depthModel', v)}
            aria-label="Depth model"
          />
        </Field>
        {dtypes.length > 1 && (
          <Field label="Precision">
            <SimpleSelect value={dtype} options={dtypes.map((t) => ({ value: t, label: t }))} onValueChange={(v) => setSetting('depthDtype', v as typeof settings.depthDtype)} aria-label="Model precision" />
          </Field>
        )}
        <ModelStatus repo={spec.repo} dtype={dtype} />
        <Button
          variant="primary"
          size="sm"
          className="self-start"
          disabled={!region || d.status === 'loading-model' || d.status === 'estimating' || (!isMockMl() && dtypes.length === 0)}
          onClick={runEstimate}
        >
          <Sparkles /> {d.status === 'estimating' ? 'Estimating…' : d.status === 'loading-model' ? 'Loading model…' : 'Estimate depth'}
        </Button>
      </Section>

      {d.depth && (
        <Section title="Result">
          <DepthClip result={result} />
          <p className="text-[11px] text-muted">The mask follows these controls live. Fine-tune it further in Finishing.</p>
        </Section>
      )}
    </div>
  );
}
