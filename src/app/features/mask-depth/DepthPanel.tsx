import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Crop, ImagePlus, Lasso, MousePointerClick, Sparkles, X } from 'lucide-react';
import { Button, Field, Section, Segmented, SimpleSelect } from '@/app/components/ui';
import { availableDtypes, depthModels, depthToMask, MODELS, normalizeDepth, type ModelsManifest } from '@/core/depth';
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
  const segTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setDepth = d.set;
  const checkModels = d.checkModels;
  const manifestState = d.manifest;

  useEffect(() => {
    if (view === 'stereogram') setView('split');
  }, [view, setView]);

  useEffect(() => {
    if (manifestState === 'unknown') void checkModels();
  }, [manifestState, checkModels]);

  const openImage = useCallback(
    async (file: File) => {
      const rgba = await fileToRgba(file, MAX_SIDE);
      setDepth({
      image: rgba,
      imageName: file.name.replace(/\.[^.]+$/, '') || 'Photo',
      imageKey: quickHash(rgba.data, `${rgba.width}x${rgba.height}`),
      crop: null,
      lasso: [],
      samPoints: [],
      samMask: null,
      depth: null,
      status: 'idle',
      error: null,
        roiTool: 'none',
        bgMode: 'none',
      });
    },
    [setDepth],
  );

  // Paste an image from the clipboard while this panel is open.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) void openImage(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [openImage]);

  const models = depthModels();
  const manifest = typeof d.manifest === 'object' && d.manifest ? (d.manifest as ModelsManifest) : null;
  const spec = models.find((m) => m.repo === settings.depthModel) ?? models[0];
  const dtypes = isMockMl() ? spec.dtypes : availableDtypes(spec, manifest);
  const dtype = dtypes.includes(settings.depthDtype) ? settings.depthDtype : (dtypes[0] ?? settings.depthDtype);
  const samSpec = MODELS.find((m) => m.kind === 'sam' && m.repo === settings.samModel) ?? MODELS.find((m) => m.kind === 'sam')!;
  const samDtypes = isMockMl() ? samSpec.dtypes : availableDtypes(samSpec, manifest);
  const samAvailable = samDtypes.length > 0;

  const region = useMemo(() => (d.image ? cropRgba(d.image, d.crop) : null), [d.image, d.crop]);
  const regionKey = d.imageKey + JSON.stringify(d.crop);

  const runEstimate = () => {
    if (!region) return;
    void d.estimate(spec.repo, dtype, region, regionKey);
  };

  // Segmentation follows the prompt points (debounced so rapid clicks coalesce).
  const samPoints = d.samPoints;
  const segment = d.segment;
  const samRepo = samSpec.repo;
  const samDtype = samDtypes[0] ?? 'q8';
  useEffect(() => {
    if (!region) return;
    if (import.meta.env.DEV) console.debug('[depth] segmentation effect', samPoints.length, 'points');
    if (segTimer.current) clearTimeout(segTimer.current);
    segTimer.current = setTimeout(() => {
      segTimer.current = null;
      void segment(samRepo, samDtype, region, regionKey, samPoints);
    }, 200);
    return () => {
      if (segTimer.current) clearTimeout(segTimer.current);
    };
  }, [samPoints, region, regionKey, segment, samRepo, samDtype]);

  // Once a segment exists, default the background mode to it.
  useEffect(() => {
    if (d.samMask && d.bgMode === 'none') d.set({ bgMode: 'segment' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.samMask]);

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
    } else if (d.bgMode === 'segment' && d.samMask) {
      background = d.samMask;
    }
    return depthToMask(d.depth, { near: d.near, far: d.far, invert: d.invert, background });
  }, [d.depth, d.image, d.near, d.far, d.invert, d.bgMode, d.bgThreshold, d.lasso, d.crop, d.samMask]);

  useEffect(() => {
    if (result) setMask(result, { name: `Photo: ${d.imageName ?? 'depth'}`, source: 'depth', params: null, id: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const roiOptions: { value: RoiTool; label: React.ReactNode; title?: string }[] = [
    { value: 'none', label: 'Whole' },
    { value: 'crop', label: <><Crop /> Crop</>, title: 'Drag a rectangle' },
    { value: 'lasso', label: <><Lasso /> Lasso</>, title: 'Outline the subject' },
    ...(samAvailable ? [{ value: 'segment' as const, label: <><MousePointerClick /> Subject</>, title: 'Click the subject; the model finds its outline' }] : []),
  ];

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
          <Segmented<RoiTool> value={d.roiTool} onValueChange={(roiTool) => d.set({ roiTool })} options={roiOptions} size="sm" className="w-full" aria-label="Region tool" />
          <div className="flex flex-wrap gap-2 text-[11px] text-muted">
            {d.crop && (
              <Button size="sm" variant="ghost" onClick={() => d.set({ crop: null, depth: null, samMask: null })}>
                <X /> Crop {d.crop.w}×{d.crop.h}
              </Button>
            )}
            {d.lasso.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => d.set({ lasso: [], bgMode: d.bgMode === 'lasso' ? 'none' : d.bgMode })}>
                <X /> Lasso ({d.lasso.length} points)
              </Button>
            )}
            {d.samPoints.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => d.set({ samPoints: [], samMask: null, bgMode: d.bgMode === 'segment' ? 'none' : d.bgMode })}>
                <X /> Subject ({d.samPoints.length} points)
              </Button>
            )}
            {!d.crop && d.lasso.length === 0 && d.samPoints.length === 0 && <span className="self-center">Whole photo is used.</span>}
          </div>
          {d.samStatus === 'loading-model' && (
            <p className="text-[11px] text-muted">
              Loading the segmentation model{d.samProgress ? ` (${d.samProgress.file}, ${Math.round((d.samProgress.loaded / Math.max(1, d.samProgress.total)) * 100)}%)` : ''}…
            </p>
          )}
          {d.samStatus === 'segmenting' && <p className="text-[11px] text-muted">Finding the subject…</p>}
          {d.samError && <p className="text-[11px] text-danger">{d.samError}</p>}
          <p className="text-[11px] text-muted">Cropping runs the model on just that part. A lasso or a selected subject becomes the background cut-out after estimation.</p>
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
