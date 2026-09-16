import { Cpu, Download, TriangleAlert, Zap } from 'lucide-react';
import { availableDtypes, modelByRepo, type ModelsManifest } from '@/core/depth';
import { isMockMl } from '@/app/lib/workers';
import { useDepthStore } from './depthStore';

interface Props {
  repo: string;
  dtype: string;
}

function Missing({ what }: { what: string }) {
  return (
    <div className="flex gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-xs">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
      <div className="flex flex-col gap-1.5">
        <span>{what}</span>
        <span className="text-muted">
          Model weights are not shipped with the app. In the project folder run
          <code className="mx-1 rounded bg-raised px-1 py-0.5">npm run fetch-models</code>
          then rebuild or restart the dev server. Add <code className="rounded bg-raised px-1 py-0.5">--base</code> for the larger model.
        </span>
      </div>
    </div>
  );
}

export function ModelStatus({ repo, dtype }: Props) {
  const manifest = useDepthStore((s) => s.manifest);
  const status = useDepthStore((s) => s.status);
  const progress = useDepthStore((s) => s.progress);
  const message = useDepthStore((s) => s.statusMessage);
  const device = useDepthStore((s) => s.device);
  const error = useDepthStore((s) => s.error);
  const loaded = useDepthStore((s) => s.loadedModel);

  if (isMockMl()) {
    return <p className="text-[11px] text-muted">Mock mode: a fake estimator is used, no model files are needed.</p>;
  }
  if (manifest === 'unknown') return <p className="text-[11px] text-muted">Checking for model files…</p>;
  if (manifest === 'missing') return <Missing what="No models found in models/." />;

  const spec = modelByRepo(repo);
  const dtypes = spec ? availableDtypes(spec, manifest as ModelsManifest) : [];
  if (!spec || dtypes.length === 0) return <Missing what={`${spec?.label ?? repo} has not been downloaded.`} />;
  if (!dtypes.includes(dtype)) {
    return <Missing what={`The ${dtype} variant of ${spec.label} is not present (available: ${dtypes.join(', ')}).`} />;
  }
  if (!(manifest as ModelsManifest).ort) return <Missing what="The ONNX runtime files are missing from models/ort." />;

  return (
    <div className="flex flex-col gap-1.5 text-[11px] text-muted">
      {status === 'loading-model' && (
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1 text-text">
            <Download className="size-3.5" /> Loading {progress?.file ?? spec.label}…{message ? ` ${message}` : ''}
          </span>
          {progress && progress.total > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round((progress.loaded / progress.total) * 100)}%` }} />
            </div>
          )}
        </div>
      )}
      {status === 'estimating' && <span className="text-text">Estimating depth…</span>}
      {error && <span className="text-danger">{error}</span>}
      {loaded && (
        <span className="flex items-center gap-1">
          {device === 'webgpu' ? <Zap className="size-3.5 text-ok" /> : <Cpu className="size-3.5" />}
          {device === 'webgpu' ? 'Running on the GPU (WebGPU)' : 'Running on the CPU (WASM)'} · {loaded}
        </span>
      )}
    </div>
  );
}
