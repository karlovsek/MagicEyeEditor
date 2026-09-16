import type { SliceCreator } from './types';

export type Tool = 'text' | 'draw' | 'obj' | 'depth' | 'library' | 'finishing';
export type WorkspaceView = 'stereogram' | 'mask' | 'split';
/** `actual` shows one output pixel per CSS pixel (the size the image must be viewed at); `fit` shrinks to the workspace. */
export type PreviewZoom = 'actual' | 'fit';

export interface UiSlice {
  activeTool: Tool | null;
  view: WorkspaceView;
  previewZoom: PreviewZoom;
  setTool(tool: Tool | null): void;
  toggleTool(tool: Tool): void;
  setView(view: WorkspaceView): void;
  setPreviewZoom(zoom: PreviewZoom): void;
}

export const createUiSlice: SliceCreator<UiSlice> = (set, get) => ({
  activeTool: 'library',
  view: 'stereogram',
  previewZoom: 'actual',
  setTool: (tool) => set({ activeTool: tool }),
  toggleTool: (tool) => set({ activeTool: get().activeTool === tool ? null : tool }),
  setView: (view) => set({ view }),
  setPreviewZoom: (previewZoom) => set({ previewZoom }),
});
