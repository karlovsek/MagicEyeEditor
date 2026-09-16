import { Layers } from 'lucide-react';
import { DropdownMenuItem } from '@/app/components/ui';
import { useStore } from '@/app/store';
import { dbWorker } from '@/app/lib/workers';
import { fileToRgba } from '@/app/lib/imageio';
import { maskFromRgba } from '@/core/mask/convert';
import { AssetGrid } from './AssetGrid';
import { SampleMasks } from './SampleMasks';

export function MaskGallery() {
  const masks = useStore((s) => s.libraryMasks);
  const maskId = useStore((s) => s.maskId);
  const applyLibraryMask = useStore((s) => s.applyLibraryMask);
  const addLayer = useStore((s) => s.addLayer);
  const setTool = useStore((s) => s.setTool);
  const filter = useStore((s) => s.libraryFilter);
  const query = useStore((s) => s.libraryQuery);

  const addAsLayer = async (id: string) => {
    const row = await dbWorker().assetsGet('masks', id);
    if (!row) return;
    const rgba = await fileToRgba(new Blob([row.bytes as BlobPart], { type: row.mime }));
    addLayer(maskFromRgba(rgba), row.name);
    setTool('finishing');
  };

  return (
    <AssetGrid
      kind="masks"
      assets={masks}
      selectedId={maskId}
      onUse={(id) => void applyLibraryMask(id)}
      addLabel="Add mask image"
      emptyText="No masks match. Make one with the Text, Draw, 3D model or Photo depth tools, or drop a grayscale image here."
      extraActions={(asset) => (
        <DropdownMenuItem onSelect={() => void addAsLayer(asset.id)}>
          <Layers />
          Add as layer
        </DropdownMenuItem>
      )}
    >
      {filter === 'all' && !query.trim() && <SampleMasks />}
    </AssetGrid>
  );
}
