import registry from './models.json';

export interface ModelSpec {
  id: string;
  kind: 'depth' | 'sam';
  label: string;
  repo: string;
  files: string[];
  dtypes: string[];
  sizeMb: number;
  optional: boolean;
}

export const MODELS: ModelSpec[] = registry.models as ModelSpec[];

export function modelByRepo(repo: string): ModelSpec | undefined {
  return MODELS.find((m) => m.repo === repo);
}

export function depthModels(): ModelSpec[] {
  return MODELS.filter((m) => m.kind === 'depth');
}

/** Shape of `public/models/manifest.json` written by scripts/fetch-models.mjs. */
export interface ModelsManifest {
  fetchedAt: string;
  ort: boolean;
  models: { id: string; repo: string; files: { path: string; size: number }[] }[];
}

/** Which dtypes of a model are present according to the manifest. */
export function availableDtypes(spec: ModelSpec, manifest: ModelsManifest | null): string[] {
  if (!manifest) return [];
  const entry = manifest.models.find((m) => m.repo === spec.repo);
  if (!entry) return [];
  const present = new Set(entry.files.map((f) => f.path));
  return spec.dtypes.filter((d) => {
    const suffix = d === 'q8' ? 'quantized' : d;
    return spec.files.some((f) => f.includes(`_${suffix}.onnx`) && present.has(f)) ||
      (d === 'fp32' && spec.files.some((f) => f.endsWith('/model.onnx') && present.has(f)));
  });
}
