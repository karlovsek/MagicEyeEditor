import { lazy, Suspense, type ComponentType } from 'react';
import type { Tool } from '@/app/store';
import { ScrollArea } from '@/app/components/ui';
import { LibraryPanel } from '@/app/features/library/LibraryPanel';
import { TextMaskPanel } from '@/app/features/mask-text/TextMaskPanel';
import { DrawPanel } from '@/app/features/mask-draw/DrawPanel';
import { FinishingPanel } from '@/app/features/finishing/FinishingPanel';
import { DepthPanel } from '@/app/features/mask-depth/DepthPanel';

// three.js is large; load it only when the 3D tool opens (see also Workspace).
const ObjPanel = lazy(() => import('@/app/features/mask-obj/ObjPanel').then((m) => ({ default: m.ObjPanel })));

const TITLES: Record<Tool, { title: string; blurb: string }> = {
  library: { title: 'Library', blurb: 'Patterns and masks you can reuse.' },
  text: { title: 'Text', blurb: 'Turn words into a raised mask.' },
  draw: { title: 'Draw', blurb: 'Paint depth directly with brushes and shapes.' },
  obj: { title: '3D model', blurb: 'Import a Wavefront OBJ and bake its depth.' },
  depth: { title: 'Photo depth', blurb: 'Estimate depth from a photo, entirely in your browser.' },
  finishing: { title: 'Finishing', blurb: 'Levels, edges and layers, then save or export.' },
};

const BODIES: Record<Tool, ComponentType> = {
  library: LibraryPanel,
  text: TextMaskPanel,
  draw: DrawPanel,
  obj: ObjPanel,
  depth: DepthPanel,
  finishing: FinishingPanel,
};

export function ToolPanel({ tool }: { tool: Tool }) {
  const { title, blurb } = TITLES[tool];
  const Body = BODIES[tool];
  return (
    <>
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-xs text-muted">{blurb}</p>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <Suspense fallback={null}>
          <Body />
        </Suspense>
      </ScrollArea>
    </>
  );
}
