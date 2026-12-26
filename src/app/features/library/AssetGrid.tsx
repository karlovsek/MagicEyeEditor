import { useRef, useState, type DragEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import type { AssetKind, AssetSummary } from '@/core/db';
import { Button, Input, Segmented } from '@/app/components/ui';
import { useStore, type LibraryFilter } from '@/app/store';
import { cn } from '@/app/lib/cn';
import { AssetCard } from './AssetCard';

interface AssetGridProps {
  kind: AssetKind;
  assets: AssetSummary[];
  selectedId: string | null;
  onUse: (id: string) => void;
  addLabel: string;
  emptyText: string;
  tiled?: boolean;
  /** Rendered above the grid (e.g. sample shapes). */
  children?: React.ReactNode;
  /** Extra per-asset menu items. */
  extraActions?: (asset: AssetSummary) => React.ReactNode;
}

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'favourites', label: 'Favourites' },
  { value: 'mine', label: 'Mine' },
];

/** Subscribes on its own because the count changes for every imported file. */
function ImportProgress() {
  const progress = useStore((s) => s.bundledProgress);
  if (!progress) return null;
  return (
    <p className="text-[11px] text-muted">
      Adding bundled images to your library, {progress.done} of {progress.total}…
    </p>
  );
}

export function AssetGrid({ kind, assets, selectedId, onUse, addLabel, emptyText, tiled, children, extraActions }: AssetGridProps) {
  const query = useStore((s) => s.libraryQuery);
  const setQuery = useStore((s) => s.setLibraryQuery);
  const filter = useStore((s) => s.libraryFilter);
  const setFilter = useStore((s) => s.setLibraryFilter);
  const addAssetFile = useStore((s) => s.addAssetFile);
  const loaded = useStore((s) => s.libraryLoaded);
  const importing = useStore((s) => s.bundledProgress !== null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const addFiles = async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/')) continue;
      await addAssetFile(kind, f);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void addFiles(e.dataTransfer.files);
  };

  return (
    <div
      className={cn('flex flex-col gap-3 p-4', dragging && 'bg-raised/40')}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted" />
          <Input placeholder="Search by name or tag" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-7" />
        </div>
        <Button size="icon" variant="primary" aria-label={addLabel} title={addLabel} onClick={() => fileRef.current?.click()}>
          <Plus />
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      <Segmented value={filter} onValueChange={setFilter} options={FILTERS} size="sm" className="w-full" />

      {children}

      <ImportProgress />

      {loaded && assets.length === 0 && !importing ? (
        <p className="rounded-md border border-dashed border-line p-4 text-center text-xs text-muted">{emptyText}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {assets.map((a) => (
            <AssetCard
              key={a.id}
              kind={kind}
              asset={a}
              selected={a.id === selectedId}
              onUse={() => onUse(a.id)}
              tiled={tiled}
              extraActions={extraActions?.(a)}
            />
          ))}
        </div>
      )}
      <p className="text-[11px] text-muted">Drop image files here to add them.</p>
    </div>
  );
}
