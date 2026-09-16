import { create } from 'zustand';
import type { AppState } from './types';
import { createMaskSlice } from './maskSlice';
import { createRenderSlice } from './renderSlice';
import { createUiSlice } from './uiSlice';

export const useStore = create<AppState>()((...a) => ({
  ...createMaskSlice(...a),
  ...createRenderSlice(...a),
  ...createUiSlice(...a),
}));

export type { AppState } from './types';
export type { Tool, WorkspaceView } from './uiSlice';
export type { MaskSource } from './maskSlice';
