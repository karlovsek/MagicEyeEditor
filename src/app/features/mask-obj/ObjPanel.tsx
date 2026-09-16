import { useCallback, useEffect, useRef } from 'react';
import { Box, FolderOpen, RotateCcw, RotateCw } from 'lucide-react';
import { Button, Field, Section, Segmented, Slider, SwitchRow } from '@/app/components/ui';
import { depthBufferToMask, normalizeMesh, parseObj } from '@/core/obj';
import { useStore } from '@/app/store';
import { stereogramWorker } from '@/app/lib/workers';
import { bakeMatrix, defaultCamera } from './bakeFromCamera';
import { useObjStore, type CameraKind } from './objStore';

export function ObjPanel() {
  const o = useObjStore();
  const setMask = useStore((s) => s.setMask);
  const width = useStore((s) => s.params.width);
  const height = useStore((s) => s.params.height);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const fileRef = useRef<HTMLInputElement>(null);
  const bakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (view === 'stereogram') setView('split');
  }, [view, setView]);

  const openFile = async (file: File) => {
    try {
      const text = await file.text();
      const mesh = normalizeMesh(parseObj(text));
      o.set({ mesh, fileName: file.name.replace(/\.obj$/i, ''), error: null, zbuf: null, lastRange: null });
    } catch (e) {
      o.set({ error: e instanceof Error ? e.message : String(e) });
    }
  };

  /** Maps the cached z-buffer to a mask with the current range settings. */
  const applyRange = useCallback(
    (zb: NonNullable<typeof o.zbuf>, invert: boolean, autoRange: boolean, nearT: number, farT: number, name: string | null) => {
      const auto = depthBufferToMask(zb.data, zb.width, zb.height, { perspective: zb.perspective ?? undefined });
      let result = auto;
      if (!autoRange) {
        const span = auto.autoFar - auto.autoNear;
        const near = auto.autoNear + span * Math.min(nearT, farT - 0.01);
        const far = auto.autoNear + span * Math.max(farT, nearT + 0.01);
        result = depthBufferToMask(zb.data, zb.width, zb.height, { perspective: zb.perspective ?? undefined, near, far, invert });
      } else if (invert) {
        result = depthBufferToMask(zb.data, zb.width, zb.height, { perspective: zb.perspective ?? undefined, invert });
      }
      useObjStore.getState().set({ lastRange: { near: auto.autoNear, far: auto.autoFar } });
      setMask(result.mask, { name: name ? `3D: ${name}` : '3D model', source: 'obj', params: null, id: null });
    },
    [setMask],
  );

  const bake = useCallback(async () => {
    const s = useObjStore.getState();
    if (!s.mesh) return;
    s.set({ baking: true, error: null });
    try {
      const camera = s.camera ?? defaultCamera(s.cameraKind);
      const { viewProj, perspective } = bakeMatrix(camera, s.rotation, width, height);
      const data = await stereogramWorker().rasterizeObj(s.mesh, viewProj, width, height);
      const zb = { data, width, height, perspective };
      useObjStore.getState().set({ zbuf: zb });
      const cur = useObjStore.getState();
      applyRange(zb, cur.invert, cur.autoRange, cur.nearT, cur.farT, cur.fileName);
    } catch (e) {
      useObjStore.getState().set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      useObjStore.getState().set({ baking: false });
    }
  }, [width, height, applyRange]);

  // Re-bake when the camera settles, the mesh/rotation/kind changes or the output size changes.
  useEffect(() => {
    if (!o.mesh) return;
    if (bakeTimer.current) clearTimeout(bakeTimer.current);
    bakeTimer.current = setTimeout(() => void bake(), 250);
    return () => {
      if (bakeTimer.current) clearTimeout(bakeTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.mesh, o.camera, o.cameraVersion, o.rotation, o.cameraKind, width, height]);

  // Range-only changes reuse the cached z-buffer.
  useEffect(() => {
    if (o.zbuf) applyRange(o.zbuf, o.invert, o.autoRange, o.nearT, o.farT, o.fileName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.invert, o.autoRange, o.nearT, o.farT]);

  const rotate = (axis: 0 | 1 | 2, dir: 1 | -1) => {
    const r: [number, number, number] = [...o.rotation];
    r[axis] = (r[axis] + dir + 4) % 4;
    o.set({ rotation: r });
  };

  const triangles = o.mesh ? o.mesh.indices.length / 3 : 0;

  return (
    <div className="flex flex-col gap-5 p-4">
      <Section title="Model">
        <div
          className="flex flex-col items-center gap-2 rounded-md border border-dashed border-line p-4 text-center text-xs text-muted"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) void openFile(f);
          }}
        >
          <Box className="size-6" />
          {o.mesh ? (
            <span className="text-text">
              {o.fileName}: {(o.mesh.positions.length / 3).toLocaleString()} vertices, {triangles.toLocaleString()} triangles
            </span>
          ) : (
            <span>Drop a Wavefront .obj here. Materials and textures are ignored, only the shape matters.</span>
          )}
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            <FolderOpen /> {o.mesh ? 'Open another' : 'Open .obj'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".obj,model/obj,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void openFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {o.error && <p className="text-[11px] text-danger">{o.error}</p>}
      </Section>

      <Section title="View">
        <Segmented<CameraKind>
          value={o.cameraKind}
          onValueChange={(cameraKind) => o.set({ cameraKind })}
          options={[
            { value: 'orthographic', label: 'Orthographic' },
            { value: 'perspective', label: 'Perspective' },
          ]}
          size="sm"
          aria-label="Camera type"
        />
        <Field label="Turn the model" hint="Quarter turns; orbit in the viewport for anything finer.">
          <div className="grid grid-cols-3 gap-1">
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <div key={axis} className="flex items-center gap-1 rounded-md border border-line px-1">
                <Button size="icon-sm" variant="ghost" aria-label={`Rotate -90° around ${axis}`} onClick={() => rotate(i as 0 | 1 | 2, -1)}>
                  <RotateCcw />
                </Button>
                <span className="flex-1 text-center text-xs text-muted">{axis}</span>
                <Button size="icon-sm" variant="ghost" aria-label={`Rotate +90° around ${axis}`} onClick={() => rotate(i as 0 | 1 | 2, 1)}>
                  <RotateCw />
                </Button>
              </div>
            ))}
          </div>
        </Field>
      </Section>

      <Section title="Depth range">
        <SwitchRow label="Automatic" hint="Nearest point → white, farthest → almost black" checked={o.autoRange} onCheckedChange={(autoRange) => o.set({ autoRange })} />
        {!o.autoRange && (
          <Field label="Clip" value={`${Math.round(o.nearT * 100)}% – ${Math.round(o.farT * 100)}%`} hint="Fractions of the model’s depth extent that map to white and black.">
            <Slider
              min={0}
              max={1}
              step={0.01}
              minStepsBetweenThumbs={1}
              value={[o.nearT, o.farT]}
              onValueChange={([nearT, farT]) => o.set({ nearT, farT })}
            />
          </Field>
        )}
        <SwitchRow label="Invert" checked={o.invert} onCheckedChange={(invert) => o.set({ invert })} />
      </Section>

      <Section title="Bake">
        <p className="text-xs text-muted">
          The mask is re-baked at {width}×{height} whenever you stop orbiting. Background is 0, covered pixels never drop below 1.
        </p>
        <Button size="sm" variant="primary" onClick={() => void bake()} disabled={!o.mesh || o.baking} className="self-start">
          {o.baking ? 'Baking…' : 'Bake now'}
        </Button>
      </Section>
    </div>
  );
}
