import { Eye, Layers2, SquareSplitHorizontal } from 'lucide-react';
import { Segmented } from '@/app/components/ui';
import { useStore, type WorkspaceView } from '@/app/store';
import { SettingsDialog } from '@/app/features/settings/SettingsDialog';
import { ExportMenu } from '@/app/features/render/ExportMenu';
import { ShortcutsDialog } from './ShortcutsDialog';

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 pl-1">
      <span className="relative inline-block size-5" aria-hidden>
        <span className="absolute inset-0 rounded-full border-2 border-text" />
        <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
      </span>
      <span className="font-display text-[19px] leading-none font-medium tracking-tight">Magic Eye</span>
    </div>
  );
}

const VIEWS: { value: WorkspaceView; label: React.ReactNode; title: string }[] = [
  { value: 'stereogram', label: <Eye />, title: 'Stereogram' },
  { value: 'mask', label: <Layers2 />, title: 'Mask' },
  { value: 'split', label: <SquareSplitHorizontal />, title: 'Side by side' },
];

export function TopBar() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const maskName = useStore((s) => s.maskName);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-panel px-3">
      <div className="flex min-w-0 items-center gap-4">
        <Wordmark />
        <span className="truncate text-sm text-muted">{maskName}</span>
      </div>
      <Segmented value={view} onValueChange={setView} options={VIEWS} size="sm" aria-label="Workspace view" />
      <div className="flex items-center gap-1">
        <ExportMenu />
        <ShortcutsDialog />
        <SettingsDialog />
      </div>
    </header>
  );
}
