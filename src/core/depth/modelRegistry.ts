import registry from './models.json';

export interface ModelSpec {
  id: string;
  kind: 'depth' | 'sam';
  label: string;
  repo: string;
  files: string[];
  dtypes: string[];
  /** Dtypes that scripts/fetch-models.mjs only downloads on request. */
  optionalDtypes?: string[];
  /** One-line description for model pickers. */
  summary?: string;
  /** Size of what the browser loads for each dtype. */
  dtypeMb?: Record<string, number>;
  /** Size of all files together. */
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

/** The preferred dtype when it is on offer, otherwise the first one that is. */
export function pickDtype<T extends string>(dtypes: string[], preferred: T): T {
  return dtypes.includes(preferred) ? preferred : ((dtypes[0] as T | undefined) ?? preferred);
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

/** Dtypes to list in pickers: the downloaded ones, or what a default download brings when none are known. */
export function offeredDtypes(spec: ModelSpec, manifest: ModelsManifest | null): string[] {
  const available = availableDtypes(spec, manifest);
  return available.length > 0 ? available : spec.dtypes.filter((d) => !spec.optionalDtypes?.includes(d));
}

/** Depth model picker entries, with the download size for the preferred dtype. */
export function depthModelOptions(
  preferredDtype: string,
  manifest: ModelsManifest | null,
): { value: string; label: string; description: string }[] {
  return depthModels().map((m) => {
    const mb = m.dtypeMb?.[pickDtype(offeredDtypes(m, manifest), preferredDtype)] ?? m.sizeMb;
    return { value: m.repo, label: m.label, description: m.summary ? `${m.summary}, ~${mb} MB` : `~${mb} MB` };
  });
}
