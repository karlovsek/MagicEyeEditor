import { create } from 'zustand';
import type { AppState } from './types';
import { createMaskSlice } from './maskSlice';
import { createRenderSlice } from './renderSlice';
import { createUiSlice } from './uiSlice';
import { createSettingsSlice } from './settingsSlice';
import { createLibrarySlice } from './librarySlice';
import { createProjectsSlice } from './projectsSlice';

export const useStore = create<AppState>()((...a) => ({
  ...createMaskSlice(...a),
  ...createRenderSlice(...a),
  ...createUiSlice(...a),
  ...createSettingsSlice(...a),
  ...createLibrarySlice(...a),
  ...createProjectsSlice(...a),
}));

export type { AppState } from './types';
export type { Tool, WorkspaceView, PreviewZoom } from './uiSlice';
export type { MaskSource, MaskLayer, Finishing } from './maskSlice';
export type { AppSettings, Theme } from './settingsSlice';
export type { LibraryFilter } from './librarySlice';
