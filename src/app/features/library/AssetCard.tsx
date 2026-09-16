import { useEffect, useState } from 'react';
import { Download, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react';
import type { AssetKind, AssetSummary } from '@/core/db';
import { cn } from '@/app/lib/cn';
import { bytesToObjectUrl } from '@/app/lib/imageio';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
} from '@/app/components/ui';
import { useStore } from '@/app/store';

interface AssetCardProps {
  kind: AssetKind;
  asset: AssetSummary;
  selected: boolean;
  onUse: () => void;
  /** Extra menu entries rendered above the standard ones. */
  extraActions?: React.ReactNode;
  /** Pattern tiles are shown repeated so their tiling is visible. */
  tiled?: boolean;
}

export function AssetCard({ kind, asset, selected, onUse, extraActions, tiled }: AssetCardProps) {
  const toggleFavourite = useStore((s) => s.toggleFavourite);
  const renameAsset = useStore((s) => s.renameAsset);
  const removeAsset = useStore((s) => s.removeAsset);
  const exportAsset = useStore((s) => s.exportAsset);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(asset.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Object URL lifecycle lives entirely inside the effect so StrictMode's mount/unmount/mount
  // cycle cannot leave a revoked URL behind.
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!asset.thumb) return;
    const url = bytesToObjectUrl(asset.thumb, 'image/png');
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [asset.thumb]);

  const commitRename = () => {
    setRenaming(false);
    const name = draft.trim();
    if (name && name !== asset.name) void renameAsset(kind, asset.id, name);
    else setDraft(asset.name);
  };

  return (
    <div
      className={cn(
        'group relative flex flex-col gap-1 rounded-md border border-line bg-ink p-1.5 text-xs transition-colors hover:border-muted',
        selected && 'border-accent hover:border-accent',
      )}
    >
      <button
        type="button"
        onClick={onUse}
        title={asset.attribution ?? asset.name}
        className="relative block aspect-[4/3] w-full overflow-hidden rounded-sm bg-raised focus-visible:outline-2 focus-visible:outline-accent"
        aria-label={`Use ${asset.name}`}
      >
        {thumbUrl &&
          (tiled ? (
            <span
              className="absolute inset-0"
              style={{ backgroundImage: `url(${thumbUrl})`, backgroundSize: `${Math.min(64, asset.width)}px auto`, backgroundRepeat: 'repeat' }}
            />
          ) : (
            <img src={thumbUrl} alt="" className="absolute inset-0 size-full object-contain" draggable={false} />
          ))}
        {asset.favourite === 1 && <Star className="absolute top-1 left-1 size-3.5 fill-accent text-accent" />}
      </button>

      <div className="flex items-center gap-1">
        {renaming ? (
          <Input
            autoFocus
            className="h-6 px-1.5 text-xs"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraft(asset.name);
                setRenaming(false);
              }
            }}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate px-0.5" title={asset.name}>
            {asset.name}
          </span>
        )}
        <DropdownMenu onOpenChange={(o) => !o && setConfirmDelete(false)}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="size-6 shrink-0 text-muted" aria-label={`Actions for ${asset.name}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {extraActions}
            <DropdownMenuItem onSelect={() => toggleFavourite(kind, asset.id)}>
              <Star className={cn(asset.favourite && 'fill-accent text-accent')} />
              {asset.favourite ? 'Remove from favourites' : 'Add to favourites'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setRenaming(true)}>
              <Pencil />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAsset(kind, asset.id)}>
              <Download />
              Export PNG
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              destructive
              onSelect={(e) => {
                if (!confirmDelete) {
                  e.preventDefault();
                  setConfirmDelete(true);
                  return;
                }
                void removeAsset(kind, asset.id);
              }}
            >
              <Trash2 />
              {confirmDelete ? 'Click again to delete' : 'Delete'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
