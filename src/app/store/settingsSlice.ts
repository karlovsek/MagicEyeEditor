import type { PresetRow } from '@/core/db';
import { DEFAULT_PARAMS, type StereogramParams } from '@/core/stereogram';
import { dbWorker } from '@/app/lib/workers';
import type { Persistence } from '@/workers/sqlite.worker';
import type { SliceCreator } from './types';

export type Theme = 'dark' | 'light';

export interface AppSettings {
  theme: Theme;
  depthModel: string;
  depthDtype: 'q4f16' | 'fp16' | 'fp32';
  samModel: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  depthModel: 'onnx-community/depth-anything-v2-small',
  depthDtype: 'q4f16',
  samModel: 'Xenova/slimsam-77-uniform',
};

export interface SettingsSlice {
  dbStatus: 'pending' | 'ready' | 'error';
  persistence: Persistence | null;
  dbError: string | null;
  settings: AppSettings;
  presets: PresetRow[];
  initDb(): Promise<void>;
  setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void;
  refreshPresets(): Promise<void>;
  savePreset(name: string, id?: string): Promise<void>;
  deletePreset(id: string): Promise<void>;
  applyPreset(params: Partial<StereogramParams>): void;
  resetLibrary(): Promise<void>;
}

/** Bumped when the defaults change so existing users see the new ones once; older keys are ignored. */
const PARAMS_KEY = 'render.params.v2';
const SETTINGS_KEY = 'app.settings';

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

let paramsSaveTimer: ReturnType<typeof setTimeout> | null = null;

export const createSettingsSlice: SliceCreator<SettingsSlice> = (set, get, api) => ({
  dbStatus: 'pending',
  persistence: null,
  dbError: null,
  settings: DEFAULT_SETTINGS,
  presets: [],

  async initDb() {
    const db = dbWorker();
    try {
      const { persistence } = await db.init();
      const [savedParams, savedSettings, presets] = await Promise.all([
        db.settingsGet(PARAMS_KEY) as Promise<Partial<StereogramParams> | undefined>,
        db.settingsGet(SETTINGS_KEY) as Promise<Partial<AppSettings> | undefined>,
        db.presetsList(),
      ]);
      const settings = { ...DEFAULT_SETTINGS, ...(savedSettings ?? {}) };
      applyTheme(settings.theme);
      set({ dbStatus: 'ready', persistence, settings, presets });
      if (savedParams) {
        set({ params: { ...DEFAULT_PARAMS, ...savedParams, randomDot: { ...DEFAULT_PARAMS.randomDot, ...savedParams.randomDot } } });
        get().requestPreview();
      }
      // Persist parameter changes from now on (debounced).
      api.subscribe((state, prev) => {
        if (state.params === prev.params) return;
        if (paramsSaveTimer) clearTimeout(paramsSaveTimer);
        paramsSaveTimer = setTimeout(() => {
          paramsSaveTimer = null;
          db.settingsSet(PARAMS_KEY, state.params).catch((e) => console.warn('[settings] save failed', e));
        }, 500);
      });
    } catch (e) {
      console.error('[settings] database init failed', e);
      set({ dbStatus: 'error', dbError: e instanceof Error ? e.message : String(e) });
    }
  },

  setSetting(key, value) {
    const settings = { ...get().settings, [key]: value };
    set({ settings });
    if (key === 'theme') applyTheme(value as Theme);
    if (get().dbStatus === 'ready') {
      dbWorker()
        .settingsSet(SETTINGS_KEY, settings)
        .catch((e) => console.warn('[settings] save failed', e));
    }
  },

  async refreshPresets() {
    set({ presets: await dbWorker().presetsList() });
  },

  async savePreset(name, id) {
    // Presets store viewing/depth/texture choices, not the output size.
    const rest: Partial<StereogramParams> = { ...get().params };
    delete rest.width;
    delete rest.height;
    await dbWorker().presetsSave(name, rest, id);
    await get().refreshPresets();
  },

  async deletePreset(id) {
    await dbWorker().presetsRemove(id);
    await get().refreshPresets();
  },

  applyPreset(params) {
    get().setParams(params);
  },

  async resetLibrary() {
    await dbWorker().resetDatabase();
    set({ presets: [], settings: DEFAULT_SETTINGS, params: DEFAULT_PARAMS });
    get().setPattern(null, null, null);
    applyTheme(DEFAULT_SETTINGS.theme);
    await get().importBundled();
  },
});
