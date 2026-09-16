import { ScrollArea } from '@/app/components/ui';
import { ParamsForm } from './ParamsForm';

export function RenderPanel() {
  return (
    <aside className="flex w-[19rem] shrink-0 flex-col border-l border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">Render</h2>
        <p className="text-xs text-muted">Changes preview live. Export renders at full size.</p>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ParamsForm />
      </ScrollArea>
    </aside>
  );
}
