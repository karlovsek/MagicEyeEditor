import type { Tool } from '@/app/store';
import { ScrollArea } from '@/app/components/ui';
import { LibraryPanel } from '@/app/features/library/LibraryPanel';
import { TextMaskPanel } from '@/app/features/mask-text/TextMaskPanel';
import { DrawPanel } from '@/app/features/mask-draw/DrawPanel';
import { FinishingPanel } from '@/app/features/finishing/FinishingPanel';

const TITLES: Record<Tool, { title: string; blurb: string }> = {
  library: { title: 'Library', blurb: 'Patterns and masks you can reuse.' },
  text: { title: 'Text', blurb: 'Turn words into a raised mask.' },
  draw: { title: 'Draw', blurb: 'Paint depth directly with brushes and shapes.' },
  obj: { title: '3D model', blurb: 'Import a Wavefront OBJ and bake its depth.' },
  depth: { title: 'Photo depth', blurb: 'Estimate depth from a photo, entirely in your browser.' },
  finishing: { title: 'Finishing', blurb: 'Levels, edges and layers, then save or export.' },
};

function ComingSoon({ what }: { what: string }) {
  return (
    <div className="m-4 rounded-md border border-dashed border-line p-4 text-sm text-muted">
      {what} is not wired up yet. The render panel on the right already works with the current mask.
    </div>
  );
}

function Body({ tool }: { tool: Tool }) {
  switch (tool) {
    case 'library':
      return <LibraryPanel />;
    case 'text':
      return <TextMaskPanel />;
    case 'draw':
      return <DrawPanel />;
    case 'finishing':
      return <FinishingPanel />;
    default:
      return <ComingSoon what={TITLES[tool].title} />;
  }
}

export function ToolPanel({ tool }: { tool: Tool }) {
  const { title, blurb } = TITLES[tool];
  return (
    <>
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-xs text-muted">{blurb}</p>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <Body tool={tool} />
      </ScrollArea>
    </>
  );
}
