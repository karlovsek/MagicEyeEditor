import type { SliceCreator } from './types';

export type Tool = 'text' | 'draw' | 'obj' | 'depth' | 'library' | 'finishing';
export type WorkspaceView = 'stereogram' | 'mask' | 'split';

export interface UiSlice {
  activeTool: Tool | null;
  view: WorkspaceView;
  setTool(tool: Tool | null): void;
  toggleTool(tool: Tool): void;
  setView(view: WorkspaceView): void;
}

export const createUiSlice: SliceCreator<UiSlice> = (set, get) => ({
  activeTool: 'library',
  view: 'stereogram',
  setTool: (tool) => set({ activeTool: tool }),
  toggleTool: (tool) => set({ activeTool: get().activeTool === tool ? null : tool }),
  setView: (view) => set({ view }),
});
