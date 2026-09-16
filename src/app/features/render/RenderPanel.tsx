import { ScrollArea } from '@/app/components/ui';
import { PresetsMenu } from '@/app/features/settings/PresetsMenu';
import { ParamsForm } from './ParamsForm';

export function RenderPanel() {
  return (
    <aside className="flex w-[19rem] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex items-start justify-between gap-2 border-b border-line py-2 pr-2 pl-4">
        <div className="py-1">
          <h2 className="text-sm font-semibold">Render</h2>
          <p className="text-xs text-muted">Changes preview live. Export renders at full size.</p>
        </div>
        <PresetsMenu />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ParamsForm />
      </ScrollArea>
    </aside>
  );
}
