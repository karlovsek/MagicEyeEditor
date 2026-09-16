import { useState } from 'react';
import { Download, Eye, Layers2, SquareSplitHorizontal } from 'lucide-react';
import { Button, Segmented } from '@/app/components/ui';
import { useStore, type WorkspaceView } from '@/app/store';
import { rgbaToBlob } from '@/app/lib/imageio';
import { downloadBytes, timestampSlug } from '@/app/lib/download';
import { SettingsDialog } from '@/app/features/settings/SettingsDialog';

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
  const renderFull = useStore((s) => s.renderFull);
  const maskName = useStore((s) => s.maskName);
  const [busy, setBusy] = useState(false);

  const exportPng = async () => {
    setBusy(true);
    try {
      const img = await renderFull();
      const blob = await rgbaToBlob(img, 'image/png');
      downloadBytes(blob, `stereogram-${timestampSlug()}.png`, 'image/png');
    } finally {
      setBusy(false);
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-panel px-3">
      <div className="flex min-w-0 items-center gap-4">
        <Wordmark />
        <span className="truncate text-sm text-muted">{maskName}</span>
      </div>
      <Segmented value={view} onValueChange={setView} options={VIEWS} size="sm" aria-label="Workspace view" />
      <div className="flex items-center gap-1">
        <Button variant="primary" size="sm" onClick={exportPng} disabled={busy}>
          <Download />
          {busy ? 'Rendering…' : 'Export PNG'}
        </Button>
        <SettingsDialog />
      </div>
    </header>
  );
}
