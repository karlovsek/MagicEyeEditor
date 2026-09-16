import type { LucideIcon } from 'lucide-react';
import { Box, Brush, Image, Library, SlidersHorizontal, Type } from 'lucide-react';
import { cn } from '@/app/lib/cn';
import { Tip } from '@/app/components/ui';
import { useStore, type Tool } from '@/app/store';
import { ToolPanel } from './ToolPanel';

const TOOLS: { id: Tool; label: string; icon: LucideIcon }[] = [
  { id: 'library', label: 'Library', icon: Library },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'draw', label: 'Draw', icon: Brush },
  { id: 'obj', label: '3D model', icon: Box },
  { id: 'depth', label: 'Photo depth', icon: Image },
  { id: 'finishing', label: 'Finishing', icon: SlidersHorizontal },
];

export function Sidebar() {
  const active = useStore((s) => s.activeTool);
  const toggleTool = useStore((s) => s.toggleTool);
  return (
    <div className="flex h-full shrink-0">
      <nav className="flex w-14 flex-col items-center gap-1 border-r border-line bg-panel py-2" aria-label="Mask tools">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const on = active === t.id;
          return (
            <Tip key={t.id} content={t.label}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={t.label}
                onClick={() => toggleTool(t.id)}
                className={cn(
                  'relative flex size-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-text',
                  on && 'bg-raised text-text',
                )}
              >
                {on && <span className="absolute top-2 bottom-2 -left-2 w-0.5 rounded-full bg-accent" />}
                <Icon className="size-5" />
              </button>
            </Tip>
          );
        })}
      </nav>
      {active && (
        <aside className="flex w-80 flex-col border-r border-line bg-panel">
          <ToolPanel tool={active} />
        </aside>
      )}
    </div>
  );
}
