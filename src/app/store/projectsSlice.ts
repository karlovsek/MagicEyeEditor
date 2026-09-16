import type { ProjectRow } from '@/core/db';
import { DEFAULT_PARAMS, type StereogramParams } from '@/core/stereogram';
import { encodeMaskPng } from '@/core/png';
import { dbWorker } from '@/app/lib/workers';
import { downloadBytes, timestampSlug } from '@/app/lib/download';
import type { ImportSummary } from '@/workers/sqlite.worker';
import type { SliceCreator } from './types';

export interface ProjectsSlice {
  projects: ProjectRow[];
  refreshProjects(): Promise<void>;
  /** Saves the current mask (if not yet in the library), pattern reference and parameters. */
  saveProject(name: string, id?: string): Promise<ProjectRow | null>;
  loadProject(id: string): Promise<void>;
  deleteProject(id: string): Promise<void>;
  exportLibrary(): Promise<void>;
  importLibrary(file: File): Promise<ImportSummary>;
  /** Restores parameters (and library mask/pattern when still present) from a stereogram's metadata. */
  restoreFromMetadata(meta: { params: StereogramParams; maskId: string | null; patternId: string | null }): Promise<void>;
}

export const createProjectsSlice: SliceCreator<ProjectsSlice> = (set, get) => ({
  projects: [],

  async refreshProjects() {
    set({ projects: await dbWorker().projectsList() });
  },

  async saveProject(name, id) {
    const s = get();
    let maskId = s.maskId;
    if (!maskId) {
      maskId = await s.saveMaskToLibrary(s.effectiveMask, s.maskName, s.maskSource, s.maskSourceParams, encodeMaskPng(s.effectiveMask));
      if (maskId) set({ maskId });
    }
    const row = await dbWorker().projectsSave({
      id,
      name,
      mask_id: maskId,
      pattern_id: s.patternId,
      params: JSON.stringify(s.params),
    });
    await get().refreshProjects();
    return row;
  },

  async loadProject(id) {
    const row = await dbWorker().projectsGet(id);
    if (!row) return;
    const s = get();
    if (row.mask_id) await s.applyLibraryMask(row.mask_id);
    if (row.pattern_id) await s.applyPattern(row.pattern_id);
    else s.setPattern(null, null, null);
    try {
      const params = JSON.parse(row.params) as Partial<StereogramParams>;
      s.setParams({ ...DEFAULT_PARAMS, ...params, randomDot: { ...DEFAULT_PARAMS.randomDot, ...params.randomDot } });
    } catch {
      // keep current params if the stored JSON is unreadable
    }
  },

  async deleteProject(id) {
    await dbWorker().projectsRemove(id);
    await get().refreshProjects();
  },

  async exportLibrary() {
    const bytes = await dbWorker().exportDatabase();
    downloadBytes(bytes, `magiceye-library-${timestampSlug()}.sqlite`, 'application/vnd.sqlite3');
  },

  async importLibrary(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const summary = await dbWorker().importDatabase(bytes);
    await Promise.all([get().refreshLibrary(), get().refreshProjects(), get().refreshPresets()]);
    return summary;
  },

  async restoreFromMetadata(meta) {
    const s = get();
    s.setParams({ ...DEFAULT_PARAMS, ...meta.params, randomDot: { ...DEFAULT_PARAMS.randomDot, ...meta.params.randomDot } });
    const db = dbWorker();
    if (meta.maskId && (await db.assetsGet('masks', meta.maskId))) await s.applyLibraryMask(meta.maskId);
    if (meta.patternId && (await db.assetsGet('patterns', meta.patternId))) await s.applyPattern(meta.patternId);
  },
});
