import { useCallback, useEffect } from 'react';
import { Box, FolderOpen, RotateCcw, RotateCw } from 'lucide-react';
import { Button, Field, FileDrop, Section, Segmented, Slider, SwitchRow } from '@/app/components/ui';
import { depthBufferToMask, normalizeMesh, parseObj } from '@/core/obj';
import { useStore } from '@/app/store';
import { errorMessage } from '@/app/lib/errors';
import { useEnsureMaskVisible } from '@/app/lib/useEnsureMaskVisible';
import { stereogramWorker } from '@/app/lib/workers';
import { bakeMatrix, defaultCamera } from './bakeFromCamera';
import { useObjStore, type CameraKind, type ZBuffer } from './objStore';

export function ObjPanel() {
  const o = useObjStore();
  const setMask = useStore((s) => s.setMask);
  const width = useStore((s) => s.params.width);
  const height = useStore((s) => s.params.height);
  useEnsureMaskVisible();

  const openFile = async (file: File) => {
    try {
      const text = await file.text();
      const mesh = normalizeMesh(parseObj(text));
      o.set({ mesh, fileName: file.name.replace(/\.obj$/i, ''), error: null, zbuf: null });
    } catch (e) {
      o.set({ error: errorMessage(e) });
    }
  };

  /** Maps the z-buffer to a mask with the current range settings. */
  const applyRange = useCallback(
    (zb: ZBuffer) => {
      const { invert, autoRange, nearT, farT, fileName } = useObjStore.getState();
      const range = autoRange ? undefined : { nearT, farT };
      const { mask } = depthBufferToMask(zb.data, zb.width, zb.height, { perspective: zb.perspective, range, invert });
      setMask(mask, { name: fileName ? `3D: ${fileName}` : '3D model', source: 'obj', params: null, id: null });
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
      applyRange(zb);
    } catch (e) {
      useObjStore.getState().set({ error: errorMessage(e) });
    } finally {
      useObjStore.getState().set({ baking: false });
    }
  }, [width, height, applyRange]);

  // Re-bake when the camera settles, the mesh/rotation/kind changes or the output size changes.
  useEffect(() => {
    if (!o.mesh) return;
    const timer = setTimeout(() => void bake(), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.mesh, o.camera, o.cameraVersion, o.rotation, o.cameraKind, width, height]);

  // Range-only changes reuse the cached z-buffer.
  useEffect(() => {
    if (o.zbuf) applyRange(o.zbuf);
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
        <FileDrop
          icon={<Box className="size-6" />}
          buttonLabel={
            <>
              <FolderOpen /> {o.mesh ? 'Open another' : 'Open .obj'}
            </>
          }
          accept=".obj,model/obj,text/plain"
          onFile={(f) => void openFile(f)}
        >
          {o.mesh ? (
            <span className="text-text">
              {o.fileName}: {(o.mesh.positions.length / 3).toLocaleString()} vertices, {triangles.toLocaleString()} triangles
            </span>
          ) : (
            <span>Drop a Wavefront .obj here. Materials and textures are ignored, only the shape matters.</span>
          )}
        </FileDrop>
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
